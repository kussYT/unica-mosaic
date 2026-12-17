import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

/** Colonne vide pour les réservations déjà enregistrées. Aucune ligne n’est réécrite. */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE "reservations" ADD COLUMN IF NOT EXISTS "child_first_names" varchar`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE "reservations" DROP COLUMN IF EXISTS "child_first_names"`)
}
