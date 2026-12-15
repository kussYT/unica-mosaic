import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE "navigation" ADD COLUMN IF NOT EXISTS "instagram" varchar`)
  await db.execute(sql`ALTER TABLE "navigation" ADD COLUMN IF NOT EXISTS "facebook" varchar`)
  await db.execute(sql`UPDATE "navigation" SET "instagram" = 'https://www.instagram.com/unica.mosaic/?hl=fr' WHERE "instagram" IS NULL OR "instagram" = ''`)
  await db.execute(sql`UPDATE "navigation" SET "facebook" = 'https://www.facebook.com/people/Unica-Mosaic/61579524047496/' WHERE "facebook" IS NULL OR "facebook" = ''`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE "navigation" DROP COLUMN IF EXISTS "facebook"`)
  await db.execute(sql`ALTER TABLE "navigation" DROP COLUMN IF EXISTS "instagram"`)
}
