import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  CREATE TABLE IF NOT EXISTS "reglages_reservation" (
    "id" serial PRIMARY KEY NOT NULL,
    "online_full_enabled" boolean DEFAULT true,
    "deposit_enabled" boolean DEFAULT false,
    "on_site_enabled" boolean DEFAULT false,
    "updated_at" timestamp(3) with time zone,
    "created_at" timestamp(3) with time zone
  );

  INSERT INTO "reglages_reservation" ("online_full_enabled", "deposit_enabled", "on_site_enabled", "updated_at", "created_at")
  SELECT true, false, false, now(), now()
  WHERE NOT EXISTS (SELECT 1 FROM "reglages_reservation");

  ALTER TABLE "reservations" ADD COLUMN IF NOT EXISTS "pay_on_site" boolean DEFAULT false;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  DROP TABLE IF EXISTS "reglages_reservation";
  `)
}
