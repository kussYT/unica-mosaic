import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "reservations" ADD COLUMN IF NOT EXISTS "customer_email_sent" boolean DEFAULT false;
  ALTER TABLE "reservations" ADD COLUMN IF NOT EXISTS "staff_email_sent" boolean DEFAULT false;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "reservations" DROP COLUMN IF EXISTS "staff_email_sent";
  ALTER TABLE "reservations" DROP COLUMN IF EXISTS "customer_email_sent";
  `)
}
