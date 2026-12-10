import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "workshops" ADD COLUMN IF NOT EXISTS "cover_zoom" numeric DEFAULT 1;
    ALTER TABLE "_workshops_v" ADD COLUMN IF NOT EXISTS "version_cover_zoom" numeric DEFAULT 1;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "workshops" DROP COLUMN IF EXISTS "cover_zoom";
    ALTER TABLE "_workshops_v" DROP COLUMN IF EXISTS "version_cover_zoom";
  `)
}
