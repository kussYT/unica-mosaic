import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

/** 12 mois sur le réglage seulement. Les cartes déjà émises ne sont pas réécrites. */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE "gift_shop" ALTER COLUMN "validity_months" SET DEFAULT 12`)
  await db.execute(sql`UPDATE "gift_shop" SET "validity_months" = 12 WHERE "validity_months" IS NULL`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE "gift_shop" ALTER COLUMN "validity_months" DROP DEFAULT`)
}
