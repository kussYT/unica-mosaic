import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE "page_cours" ADD COLUMN IF NOT EXISTS "session_one" varchar DEFAULT 'Février'`)
  await db.execute(sql`ALTER TABLE "page_cours" ADD COLUMN IF NOT EXISTS "session_two" varchar DEFAULT 'Mars'`)
  await db.execute(sql`ALTER TABLE "page_cours" ADD COLUMN IF NOT EXISTS "session_three" varchar DEFAULT 'Avril'`)
  await db.execute(sql`UPDATE "page_cours" SET "published" = true`)
  await db.execute(sql`UPDATE "page_cours" SET "subtitle" = 'Vous avez un projet perso ?' WHERE "subtitle" IS NULL OR "subtitle" = ''`)
  await db.execute(sql`UPDATE "page_cours" SET "description" = 'Je vous accompagne, à votre rythme, en petit groupe.' WHERE "description" IS NULL OR "description" = ''`)
  await db.execute(sql`UPDATE "page_cours" SET "session_one" = 'Février' WHERE "session_one" IS NULL OR "session_one" = ''`)
  await db.execute(sql`UPDATE "page_cours" SET "session_two" = 'Mars' WHERE "session_two" IS NULL OR "session_two" = ''`)
  await db.execute(sql`UPDATE "page_cours" SET "session_three" = 'Avril' WHERE "session_three" IS NULL OR "session_three" = ''`)
  await db.execute(sql`UPDATE "page_cours" SET "presentation" = 'Apprenez les techniques.
Réalisez vos envies.
Progressez à votre rythme en petit groupe.

10 séances de 2 h.
1 projet inclus avec les matériaux nécessaires.
Kit de démarrage offert à la première inscription.
Plusieurs techniques possibles selon vos envies et vos projets.' WHERE "presentation" IS NULL OR "presentation" = ''`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE "page_cours" DROP COLUMN IF EXISTS "session_three"`)
  await db.execute(sql`ALTER TABLE "page_cours" DROP COLUMN IF EXISTS "session_two"`)
  await db.execute(sql`ALTER TABLE "page_cours" DROP COLUMN IF EXISTS "session_one"`)
}
