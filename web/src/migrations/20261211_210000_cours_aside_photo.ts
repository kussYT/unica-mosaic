import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE "page_cours" ADD COLUMN IF NOT EXISTS "aside_photo_id" integer`)
  await db.execute(sql`ALTER TABLE "page_cours" ADD COLUMN IF NOT EXISTS "aside_photo_x" numeric DEFAULT 50`)
  await db.execute(sql`ALTER TABLE "page_cours" ADD COLUMN IF NOT EXISTS "aside_photo_y" numeric DEFAULT 50`)
  await db.execute(sql`ALTER TABLE "page_cours" ADD COLUMN IF NOT EXISTS "aside_photo_zoom" numeric DEFAULT 1`)
  await db.execute(sql`DO $$ BEGIN
    ALTER TABLE "page_cours" ADD CONSTRAINT "page_cours_aside_photo_id_media_id_fk"
      FOREIGN KEY ("aside_photo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END $$`)
  await db.execute(sql`CREATE INDEX IF NOT EXISTS "page_cours_aside_photo_idx" ON "page_cours" USING btree ("aside_photo_id")`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE "page_cours" DROP CONSTRAINT IF EXISTS "page_cours_aside_photo_id_media_id_fk"`)
  await db.execute(sql`DROP INDEX IF EXISTS "page_cours_aside_photo_idx"`)
  await db.execute(sql`ALTER TABLE "page_cours" DROP COLUMN IF EXISTS "aside_photo_zoom"`)
  await db.execute(sql`ALTER TABLE "page_cours" DROP COLUMN IF EXISTS "aside_photo_y"`)
  await db.execute(sql`ALTER TABLE "page_cours" DROP COLUMN IF EXISTS "aside_photo_x"`)
  await db.execute(sql`ALTER TABLE "page_cours" DROP COLUMN IF EXISTS "aside_photo_id"`)
}
