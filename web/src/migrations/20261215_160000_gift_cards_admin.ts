import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  DO $$ BEGIN
    CREATE TYPE "public"."enum_gift_cards_theme" AS ENUM('kids', 'adults');
  EXCEPTION WHEN duplicate_object THEN NULL; END $$;
  DO $$ BEGIN
    CREATE TYPE "public"."enum_gift_cards_kind" AS ENUM('workshop', 'amount');
  EXCEPTION WHEN duplicate_object THEN NULL; END $$;
  DO $$ BEGIN
    CREATE TYPE "public"."enum_gift_cards_status" AS ENUM('draft', 'pending', 'active', 'redeemed', 'expired', 'refunded', 'cancelled');
  EXCEPTION WHEN duplicate_object THEN NULL; END $$;
  DO $$ BEGIN
    CREATE TYPE "public"."enum_gift_cards_origin" AS ENUM('online', 'manual');
  EXCEPTION WHEN duplicate_object THEN NULL; END $$;
  DO $$ BEGIN
    CREATE TYPE "public"."enum_gift_cards_deliveries_status" AS ENUM('pending', 'sent', 'failed');
  EXCEPTION WHEN duplicate_object THEN NULL; END $$;

  CREATE TABLE IF NOT EXISTS "gift_cards" (
    "id" serial PRIMARY KEY NOT NULL,
    "code" varchar NOT NULL,
    "theme" "enum_gift_cards_theme" NOT NULL,
    "kind" "enum_gift_cards_kind" NOT NULL,
    "workshop_id" integer,
    "initial_cents" numeric NOT NULL DEFAULT 0,
    "balance_cents" numeric NOT NULL DEFAULT 0,
    "buyer_name" varchar,
    "recipient_name" varchar,
    "from_name" varchar,
    "delivery_email" varchar,
    "message" varchar,
    "purchased_at" timestamp(3) with time zone,
    "expires_at" timestamp(3) with time zone,
    "status" "enum_gift_cards_status" DEFAULT 'draft' NOT NULL,
    "origin" "enum_gift_cards_origin" DEFAULT 'manual' NOT NULL,
    "stripe_checkout_session_id" varchar,
    "stripe_payment_intent_id" varchar,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS "gift_cards_code_idx" ON "gift_cards" USING btree ("code");
  CREATE INDEX IF NOT EXISTS "gift_cards_workshop_idx" ON "gift_cards" USING btree ("workshop_id");

  CREATE TABLE IF NOT EXISTS "gift_cards_redemptions" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "redeemed_at" timestamp(3) with time zone,
    "reservation_id" integer,
    "cents" numeric,
    "note" varchar
  );
  CREATE TABLE IF NOT EXISTS "gift_cards_deliveries" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "sent_at" timestamp(3) with time zone,
    "recipient" varchar,
    "status" "enum_gift_cards_deliveries_status",
    "provider_id" varchar
  );

  CREATE TABLE IF NOT EXISTS "gift_shop" (
    "id" serial PRIMARY KEY NOT NULL,
    "enabled" boolean DEFAULT false,
    "workshop_cards" boolean DEFAULT false,
    "amount_cards" boolean DEFAULT false,
    "validity" varchar,
    "how_to_use" varchar,
    "updated_at" timestamp(3) with time zone,
    "created_at" timestamp(3) with time zone
  );
  CREATE TABLE IF NOT EXISTS "gift_shop_amounts" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "cents" numeric
  );
  INSERT INTO "gift_shop" ("enabled", "workshop_cards", "amount_cards", "updated_at", "created_at")
  SELECT false, false, false, now(), now()
  WHERE NOT EXISTS (SELECT 1 FROM "gift_shop");

  ALTER TABLE "reservations" ADD COLUMN IF NOT EXISTS "gift_card_id" integer;
  ALTER TABLE "reservations" ADD COLUMN IF NOT EXISTS "gift_card_cents" numeric;

  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN IF NOT EXISTS "gift_cards_id" integer;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "reservations" DROP COLUMN IF EXISTS "gift_card_cents";
  ALTER TABLE "reservations" DROP COLUMN IF EXISTS "gift_card_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN IF EXISTS "gift_cards_id";
  DROP TABLE IF EXISTS "gift_shop_amounts";
  DROP TABLE IF EXISTS "gift_shop";
  DROP TABLE IF EXISTS "gift_cards_deliveries";
  DROP TABLE IF EXISTS "gift_cards_redemptions";
  DROP TABLE IF EXISTS "gift_cards";
  `)
}
