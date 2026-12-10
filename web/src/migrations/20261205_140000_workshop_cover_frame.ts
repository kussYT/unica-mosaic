import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "workshops" ADD COLUMN IF NOT EXISTS "cover_x" numeric DEFAULT 50;
    ALTER TABLE "workshops" ADD COLUMN IF NOT EXISTS "cover_y" numeric DEFAULT 50;
    ALTER TABLE "_workshops_v" ADD COLUMN IF NOT EXISTS "version_cover_x" numeric DEFAULT 50;
    ALTER TABLE "_workshops_v" ADD COLUMN IF NOT EXISTS "version_cover_y" numeric DEFAULT 50;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "workshops" DROP COLUMN IF EXISTS "cover_x";
    ALTER TABLE "workshops" DROP COLUMN IF EXISTS "cover_y";
    ALTER TABLE "_workshops_v" DROP COLUMN IF EXISTS "version_cover_x";
    ALTER TABLE "_workshops_v" DROP COLUMN IF EXISTS "version_cover_y";
  `)
}
