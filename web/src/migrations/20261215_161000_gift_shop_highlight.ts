import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

/** Encart d’accueil, décoché. La table gift_shop vient de la migration des cartes. */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE "gift_shop" ADD COLUMN IF NOT EXISTS "home_highlight" boolean DEFAULT false`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE "gift_shop" DROP COLUMN IF EXISTS "home_highlight"`)
}
