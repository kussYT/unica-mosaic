import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

/** Passe le réglage de 12 à 6 mois. N’écrit aucune date déjà enregistrée sur une carte. */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE "gift_shop" ALTER COLUMN "validity_months" SET DEFAULT 6`)
  await db.execute(sql`UPDATE "gift_shop" SET "validity_months" = 6 WHERE "validity_months" = 12`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE "gift_shop" ALTER COLUMN "validity_months" SET DEFAULT 12`)
  await db.execute(sql`UPDATE "gift_shop" SET "validity_months" = 12 WHERE "validity_months" = 6`)
}
