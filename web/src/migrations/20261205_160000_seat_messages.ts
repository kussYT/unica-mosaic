import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "workshops" ADD COLUMN IF NOT EXISTS "seats_message" varchar;
    ALTER TABLE "workshops" ADD COLUMN IF NOT EXISTS "full_message" varchar;
    ALTER TABLE "_workshops_v" ADD COLUMN IF NOT EXISTS "version_seats_message" varchar;
    ALTER TABLE "_workshops_v" ADD COLUMN IF NOT EXISTS "version_full_message" varchar;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "workshops" DROP COLUMN IF EXISTS "seats_message";
    ALTER TABLE "workshops" DROP COLUMN IF EXISTS "full_message";
    ALTER TABLE "_workshops_v" DROP COLUMN IF EXISTS "version_seats_message";
    ALTER TABLE "_workshops_v" DROP COLUMN IF EXISTS "version_full_message";
  `)
}
