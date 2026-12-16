import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

/** Minimum 20 €, durée vide, e-mail acheteur. Aucun mois écrit par défaut. */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE "gift_shop" ADD COLUMN IF NOT EXISTS "minimum_cents" numeric DEFAULT 2000`)
  await db.execute(sql`ALTER TABLE "gift_shop" ADD COLUMN IF NOT EXISTS "validity_months" numeric`)
  await db.execute(sql`ALTER TABLE "gift_cards" ADD COLUMN IF NOT EXISTS "buyer_email" varchar`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE "gift_cards" DROP COLUMN IF EXISTS "buyer_email"`)
  await db.execute(sql`ALTER TABLE "gift_shop" DROP COLUMN IF EXISTS "validity_months"`)
  await db.execute(sql`ALTER TABLE "gift_shop" DROP COLUMN IF EXISTS "minimum_cents"`)
}
