import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "workshops" ADD COLUMN IF NOT EXISTS "cover_id" integer;
    ALTER TABLE "workshops" DROP CONSTRAINT IF EXISTS "workshops_cover_id_media_id_fk";
    ALTER TABLE "workshops" ADD CONSTRAINT "workshops_cover_id_media_id_fk" FOREIGN KEY ("cover_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
    CREATE INDEX IF NOT EXISTS "workshops_cover_idx" ON "workshops" USING btree ("cover_id");

    ALTER TABLE "_workshops_v" ADD COLUMN IF NOT EXISTS "version_cover_id" integer;
    ALTER TABLE "_workshops_v" DROP CONSTRAINT IF EXISTS "_workshops_v_version_cover_id_media_id_fk";
    ALTER TABLE "_workshops_v" ADD CONSTRAINT "_workshops_v_version_cover_id_media_id_fk" FOREIGN KEY ("version_cover_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
    CREATE INDEX IF NOT EXISTS "_workshops_v_version_cover_idx" ON "_workshops_v" USING btree ("version_cover_id");
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "workshops" DROP CONSTRAINT IF EXISTS "workshops_cover_id_media_id_fk";
    DROP INDEX IF EXISTS "workshops_cover_idx";
    ALTER TABLE "workshops" DROP COLUMN IF EXISTS "cover_id";
    ALTER TABLE "_workshops_v" DROP CONSTRAINT IF EXISTS "_workshops_v_version_cover_id_media_id_fk";
    DROP INDEX IF EXISTS "_workshops_v_version_cover_idx";
    ALTER TABLE "_workshops_v" DROP COLUMN IF EXISTS "version_cover_id";
  `)
}
