import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

/** Minimum du montant libre. La vente reste fermée : enabled n’est pas modifié. */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "gift_shop" ADD COLUMN IF NOT EXISTS "minimum_cents" numeric DEFAULT 2000;
    UPDATE "gift_shop" SET "minimum_cents" = 2000 WHERE "minimum_cents" IS NULL;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE "gift_shop" DROP COLUMN IF EXISTS "minimum_cents"`)
}
