import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE "workshops" ADD COLUMN IF NOT EXISTS "price_unit" varchar DEFAULT 'person'`)
  await db.execute(sql`ALTER TABLE "_workshops_v" ADD COLUMN IF NOT EXISTS "version_price_unit" varchar DEFAULT 'person'`)
  await db.execute(sql`UPDATE "workshops" SET "price_unit" = 'duo' WHERE "slug" = 'atelier-noel-parent-enfant' AND "price_cents" = 6000`)
  await db.execute(sql`UPDATE "_workshops_v" SET "version_price_unit" = 'duo' WHERE "version_slug" = 'atelier-noel-parent-enfant' AND "version_price_cents" = 6000`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE "workshops" DROP COLUMN IF EXISTS "price_unit"`)
  await db.execute(sql`ALTER TABLE "_workshops_v" DROP COLUMN IF EXISTS "version_price_unit"`)
}
