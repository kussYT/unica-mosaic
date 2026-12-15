import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "reglages_reservation" ADD COLUMN IF NOT EXISTS "arrival_lead_minutes" numeric DEFAULT 15;
  ALTER TABLE "reglages_reservation" ADD COLUMN IF NOT EXISTS "arrival_notice" varchar;
  UPDATE "reglages_reservation"
  SET "arrival_lead_minutes" = 15
  WHERE "arrival_lead_minutes" IS NULL;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "reglages_reservation" DROP COLUMN IF EXISTS "arrival_notice";
  ALTER TABLE "reglages_reservation" DROP COLUMN IF EXISTS "arrival_lead_minutes";
  `)
}
