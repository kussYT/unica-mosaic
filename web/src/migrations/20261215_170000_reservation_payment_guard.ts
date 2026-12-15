import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "manual_full" boolean DEFAULT false NOT NULL;
  ALTER TABLE "_sessions_v" ADD COLUMN IF NOT EXISTS "version_manual_full" boolean DEFAULT false;
  ALTER TABLE "reservations" ADD COLUMN IF NOT EXISTS "gift_cents" numeric DEFAULT 0;
  ALTER TABLE "reservations" ADD COLUMN IF NOT EXISTS "staff_note" varchar;

  UPDATE "sessions" AS s
  SET "manual_full" = true
  WHERE EXISTS (
    SELECT 1
    FROM "_sessions_v" v
    WHERE v.parent_id = s.id
      AND v.latest = true
      AND v.version_state = 'full'
  )
  OR (
    s.state = 'full'
    AND s.capacity IS NOT NULL
    AND COALESCE((
      SELECT SUM(r.participants)
      FROM reservations r
      WHERE r.session_id = s.id
        AND (
          r.status = 'confirmed'
          OR (r.status = 'held' AND r.held_until IS NOT NULL AND r.held_until > NOW())
        )
    ), 0) < s.capacity
  );

  UPDATE "_sessions_v" AS v
  SET "version_manual_full" = true,
      "version_state" = 'full'
  WHERE v.latest = true
    AND EXISTS (
      SELECT 1 FROM "sessions" s
      WHERE s.id = v.parent_id
        AND s.manual_full = true
    );

  ALTER TABLE "stripe_webhook_events" ADD COLUMN IF NOT EXISTS "succeeded_at" timestamp(3) with time zone;

  UPDATE "stripe_webhook_events"
  SET "succeeded_at" = "processed_at"
  WHERE "succeeded_at" IS NULL AND "processed_at" IS NOT NULL;

  CREATE OR REPLACE FUNCTION reservations_enforce_capacity()
  RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  DECLARE
    session_state text;
    session_capacity numeric;
    session_manual_full boolean;
    occupied numeric;
    already_occupying boolean;
  BEGIN
    IF NEW.session_id IS NULL THEN
      IF NEW.status IN ('confirmed', 'held') THEN
        RAISE EXCEPTION 'Session introuvable.';
      END IF;
      RETURN NEW;
    END IF;

    SELECT state::text, capacity, COALESCE(manual_full, false)
    INTO session_state, session_capacity, session_manual_full
    FROM sessions
    WHERE id = NEW.session_id
    FOR UPDATE;

    IF session_state IS NULL THEN
      RAISE EXCEPTION 'Session introuvable.';
    END IF;

    UPDATE reservations
    SET status = 'expired',
        expired_at = COALESCE(expired_at, NOW()),
        updated_at = NOW()
    WHERE session_id = NEW.session_id
      AND status = 'held'
      AND held_until IS NOT NULL
      AND held_until <= NOW()
      AND id IS DISTINCT FROM NEW.id;

    IF NEW.status = 'held' AND (NEW.held_until IS NULL OR NEW.held_until <= NOW()) THEN
      NEW.status := 'expired';
      NEW.expired_at := COALESCE(NEW.expired_at, NOW());
      RETURN NEW;
    END IF;

    IF NEW.status NOT IN ('confirmed', 'held') THEN
      RETURN NEW;
    END IF;

    SELECT state::text, capacity, COALESCE(manual_full, false)
    INTO session_state, session_capacity, session_manual_full
    FROM sessions
    WHERE id = NEW.session_id;

    IF session_state = 'cancelled' THEN
      RAISE EXCEPTION 'Cette session est annulée.';
    END IF;

    already_occupying := TG_OP = 'UPDATE' AND (
      OLD.status = 'confirmed'
      OR (OLD.status = 'held' AND OLD.held_until IS NOT NULL AND OLD.held_until > NOW())
    );

    IF (session_manual_full OR session_state = 'full') AND NOT already_occupying THEN
      RAISE EXCEPTION 'Cette session est complète.';
    END IF;

    IF NEW.origin = 'online' AND NEW.email IS NOT NULL AND NOT already_occupying THEN
      IF EXISTS (
        SELECT 1
        FROM reservations
        WHERE session_id = NEW.session_id
          AND id IS DISTINCT FROM NEW.id
          AND email IS NOT NULL
          AND lower(email) = lower(NEW.email)
          AND (
            payment_status = 'exception'
            OR (status = 'held' AND held_until IS NOT NULL AND held_until > NOW())
          )
      ) THEN
        RAISE EXCEPTION 'Un paiement est déjà en cours ou à vérifier pour cette séance.';
      END IF;
    END IF;

    IF session_capacity IS NULL THEN
      RAISE EXCEPTION 'La capacité de la session n’est pas définie.';
    END IF;

    SELECT COALESCE(SUM(participants), 0) INTO occupied
    FROM reservations
    WHERE session_id = NEW.session_id
      AND id IS DISTINCT FROM NEW.id
      AND (
        status = 'confirmed'
        OR (status = 'held' AND held_until IS NOT NULL AND held_until > NOW())
      );

    IF occupied + NEW.participants > session_capacity THEN
      RAISE EXCEPTION 'Plus assez de places disponibles pour cette session.';
    END IF;

    RETURN NEW;
  END;
  $$;

  CREATE OR REPLACE FUNCTION reservations_sync_session_state()
  RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  DECLARE
    sid integer;
    session_capacity numeric;
    session_state text;
    session_manual_full boolean;
    occupied numeric;
  BEGIN
    sid := COALESCE(NEW.session_id, OLD.session_id);
    IF sid IS NULL THEN
      RETURN COALESCE(NEW, OLD);
    END IF;

    SELECT capacity, state::text, COALESCE(manual_full, false)
    INTO session_capacity, session_state, session_manual_full
    FROM sessions
    WHERE id = sid
    FOR UPDATE;

    IF session_state IS NULL OR session_state = 'cancelled' OR session_capacity IS NULL THEN
      RETURN COALESCE(NEW, OLD);
    END IF;

    IF session_manual_full THEN
      UPDATE sessions
      SET state = 'full'::enum_sessions_state,
          updated_at = NOW()
      WHERE id = sid
        AND state <> 'cancelled'
        AND state IS DISTINCT FROM 'full'::enum_sessions_state;
      RETURN COALESCE(NEW, OLD);
    END IF;

    SELECT COALESCE(SUM(participants), 0) INTO occupied
    FROM reservations
    WHERE session_id = sid
      AND (
        status = 'confirmed'
        OR (status = 'held' AND held_until IS NOT NULL AND held_until > NOW())
      );

    UPDATE sessions
    SET state = CASE
          WHEN occupied >= session_capacity THEN 'full'::enum_sessions_state
          ELSE 'scheduled'::enum_sessions_state
        END,
        updated_at = NOW()
    WHERE id = sid
      AND state <> 'cancelled'
      AND state IS DISTINCT FROM CASE
          WHEN occupied >= session_capacity THEN 'full'::enum_sessions_state
          ELSE 'scheduled'::enum_sessions_state
        END;

    RETURN COALESCE(NEW, OLD);
  END;
  $$;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  CREATE OR REPLACE FUNCTION reservations_enforce_capacity()
  RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  DECLARE
    session_state text;
    session_capacity numeric;
    occupied numeric;
  BEGIN
    UPDATE reservations
    SET status = 'expired',
        expired_at = COALESCE(expired_at, NOW()),
        updated_at = NOW()
    WHERE session_id = NEW.session_id
      AND status = 'held'
      AND held_until IS NOT NULL
      AND held_until <= NOW()
      AND id IS DISTINCT FROM NEW.id;

    IF NEW.status = 'held' AND (NEW.held_until IS NULL OR NEW.held_until <= NOW()) THEN
      NEW.status := 'expired';
      NEW.expired_at := COALESCE(NEW.expired_at, NOW());
      RETURN NEW;
    END IF;

    SELECT state::text, capacity INTO session_state, session_capacity
    FROM sessions
    WHERE id = NEW.session_id
    FOR UPDATE;

    IF session_state IS NULL THEN
      RAISE EXCEPTION 'Session introuvable.';
    END IF;

    IF session_state = 'cancelled' AND NEW.status IN ('confirmed', 'held') THEN
      RAISE EXCEPTION 'Cette session est annulée.';
    END IF;

    IF NEW.status NOT IN ('confirmed', 'held') THEN
      RETURN NEW;
    END IF;

    IF session_capacity IS NULL THEN
      RAISE EXCEPTION 'La capacité de la session n’est pas définie.';
    END IF;

    SELECT COALESCE(SUM(participants), 0) INTO occupied
    FROM reservations
    WHERE session_id = NEW.session_id
      AND id IS DISTINCT FROM NEW.id
      AND (
        status = 'confirmed'
        OR (status = 'held' AND held_until IS NOT NULL AND held_until > NOW())
      );

    IF occupied + NEW.participants > session_capacity THEN
      RAISE EXCEPTION 'Plus assez de places disponibles pour cette session.';
    END IF;

    RETURN NEW;
  END;
  $$;

  CREATE OR REPLACE FUNCTION reservations_sync_session_state()
  RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  DECLARE
    sid integer;
    session_capacity numeric;
    session_state text;
    occupied numeric;
  BEGIN
    sid := COALESCE(NEW.session_id, OLD.session_id);
    IF sid IS NULL THEN
      RETURN COALESCE(NEW, OLD);
    END IF;

    SELECT capacity, state::text INTO session_capacity, session_state
    FROM sessions
    WHERE id = sid;

    IF session_state IS NULL OR session_state = 'cancelled' OR session_capacity IS NULL THEN
      RETURN COALESCE(NEW, OLD);
    END IF;

    SELECT COALESCE(SUM(participants), 0) INTO occupied
    FROM reservations
    WHERE session_id = sid
      AND (
        status = 'confirmed'
        OR (status = 'held' AND held_until IS NOT NULL AND held_until > NOW())
      );

    UPDATE sessions
    SET state = CASE WHEN occupied >= session_capacity THEN 'full'::enum_sessions_state ELSE 'scheduled'::enum_sessions_state END,
        updated_at = NOW()
    WHERE id = sid
      AND state <> 'cancelled'
      AND state IS DISTINCT FROM CASE WHEN occupied >= session_capacity THEN 'full'::enum_sessions_state ELSE 'scheduled'::enum_sessions_state END;

    RETURN COALESCE(NEW, OLD);
  END;
  $$;

  ALTER TABLE "stripe_webhook_events" DROP COLUMN IF EXISTS "succeeded_at";
  ALTER TABLE "_sessions_v" DROP COLUMN IF EXISTS "version_manual_full";
  ALTER TABLE "sessions" DROP COLUMN IF EXISTS "manual_full";
  `)
}
