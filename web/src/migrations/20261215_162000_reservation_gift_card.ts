import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

/** Lien facultatif vers une carte. Le bon cadeau `gift_cents` reste le montant déduit. */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "reservations" ADD COLUMN IF NOT EXISTS "gift_card_id" integer;
    ALTER TABLE "reservations" ADD COLUMN IF NOT EXISTS "gift_card_cents" numeric DEFAULT 0;
    DO $$ BEGIN
      ALTER TABLE "reservations" ADD CONSTRAINT "reservations_gift_card_id_gift_cards_id_fk"
        FOREIGN KEY ("gift_card_id") REFERENCES "public"."gift_cards"("id") ON DELETE set null ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "reservations" DROP CONSTRAINT IF EXISTS "reservations_gift_card_id_gift_cards_id_fk";
    ALTER TABLE "reservations" DROP COLUMN IF EXISTS "gift_card_cents";
    ALTER TABLE "reservations" DROP COLUMN IF EXISTS "gift_card_id";
  `)
}
