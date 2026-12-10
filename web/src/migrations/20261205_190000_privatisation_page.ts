import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  CREATE TABLE IF NOT EXISTS "page_privatisation" (
    "id" serial PRIMARY KEY NOT NULL,
    "eyebrow" varchar DEFAULT 'L’ATELIER POUR VOUS',
    "title" varchar DEFAULT 'Privatisation',
    "introduction" varchar DEFAULT 'Choisissez l’occasion, puis envoyez une demande. Cela ne réserve pas une date : Marie vous répond.',
    "anniversaire_title" varchar DEFAULT 'Anniversaire',
    "anniversaire_text" varchar DEFAULT 'Un anniversaire à passer autour de la mosaïque.',
    "anniversaire_photo_id" integer,
    "team_title" varchar DEFAULT 'Team building',
    "team_text" varchar DEFAULT 'Un moment d’équipe à l’atelier.',
    "team_photo_id" integer,
    "evenement_title" varchar DEFAULT 'Événement',
    "evenement_text" varchar DEFAULT 'Un événement à préparer avec Marie.',
    "evenement_photo_id" integer,
    "evjf_title" varchar DEFAULT 'EVJF',
    "evjf_text" varchar DEFAULT 'Un enterrement de vie de jeune fille.',
    "evjf_photo_id" integer,
    "form_title" varchar DEFAULT 'Votre demande',
    "updated_at" timestamp(3) with time zone,
    "created_at" timestamp(3) with time zone
  );
  CREATE TABLE IF NOT EXISTS "page_privatisation_extra_sections" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "title" varchar NOT NULL,
    "text" varchar,
    "photo_id" integer
  );
  ALTER TABLE "page_privatisation" ADD CONSTRAINT "page_privatisation_anniversaire_photo_id_media_id_fk" FOREIGN KEY ("anniversaire_photo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "page_privatisation" ADD CONSTRAINT "page_privatisation_team_photo_id_media_id_fk" FOREIGN KEY ("team_photo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "page_privatisation" ADD CONSTRAINT "page_privatisation_evenement_photo_id_media_id_fk" FOREIGN KEY ("evenement_photo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "page_privatisation" ADD CONSTRAINT "page_privatisation_evjf_photo_id_media_id_fk" FOREIGN KEY ("evjf_photo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "page_privatisation_extra_sections" ADD CONSTRAINT "page_privatisation_extra_sections_photo_id_media_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "page_privatisation_extra_sections" ADD CONSTRAINT "page_privatisation_extra_sections_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."page_privatisation"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX IF NOT EXISTS "page_privatisation_anniversaire_photo_idx" ON "page_privatisation" USING btree ("anniversaire_photo_id");
  CREATE INDEX IF NOT EXISTS "page_privatisation_team_photo_idx" ON "page_privatisation" USING btree ("team_photo_id");
  CREATE INDEX IF NOT EXISTS "page_privatisation_evenement_photo_idx" ON "page_privatisation" USING btree ("evenement_photo_id");
  CREATE INDEX IF NOT EXISTS "page_privatisation_evjf_photo_idx" ON "page_privatisation" USING btree ("evjf_photo_id");
  CREATE INDEX IF NOT EXISTS "page_privatisation_extra_sections_order_idx" ON "page_privatisation_extra_sections" USING btree ("_order");
  CREATE INDEX IF NOT EXISTS "page_privatisation_extra_sections_parent_id_idx" ON "page_privatisation_extra_sections" USING btree ("_parent_id");
  CREATE INDEX IF NOT EXISTS "page_privatisation_extra_sections_photo_idx" ON "page_privatisation_extra_sections" USING btree ("photo_id");
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  DROP TABLE "page_privatisation_extra_sections" CASCADE;
  DROP TABLE "page_privatisation" CASCADE;
  `)
}
