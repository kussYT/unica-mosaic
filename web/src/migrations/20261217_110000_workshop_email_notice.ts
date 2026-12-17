import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

/** Consigne d’e-mail facultative par atelier. Les fiches déjà publiées restent vides. */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE "workshops" ADD COLUMN IF NOT EXISTS "email_notice" varchar`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE "workshops" DROP COLUMN IF EXISTS "email_notice"`)
}
