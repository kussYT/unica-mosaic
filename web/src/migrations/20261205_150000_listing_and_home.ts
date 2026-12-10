import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "workshops" ADD COLUMN IF NOT EXISTS "home_display" varchar DEFAULT 'image';
    ALTER TABLE "_workshops_v" ADD COLUMN IF NOT EXISTS "version_home_display" varchar DEFAULT 'image';
    ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "visible_on_site" boolean DEFAULT true;
    ALTER TABLE "_sessions_v" ADD COLUMN IF NOT EXISTS "version_visible_on_site" boolean DEFAULT true;
    UPDATE "sessions" SET "visible_on_site" = true WHERE "visible_on_site" IS NULL;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "workshops" DROP COLUMN IF EXISTS "home_display";
    ALTER TABLE "_workshops_v" DROP COLUMN IF EXISTS "version_home_display";
    ALTER TABLE "sessions" DROP COLUMN IF EXISTS "visible_on_site";
    ALTER TABLE "_sessions_v" DROP COLUMN IF EXISTS "version_visible_on_site";
  `)
}
