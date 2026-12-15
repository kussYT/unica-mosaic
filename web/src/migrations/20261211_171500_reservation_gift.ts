import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE "reservations" ADD COLUMN IF NOT EXISTS "gift_cents" numeric DEFAULT 0`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE "reservations" DROP COLUMN IF EXISTS "gift_cents"`)
}
