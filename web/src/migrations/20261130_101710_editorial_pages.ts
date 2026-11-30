import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  CREATE TABLE "product_inventory" (
    "product_id" integer PRIMARY KEY REFERENCES "products" ("id") ON DELETE CASCADE,
    "stock" integer NOT NULL CHECK ("stock" >= 0)
  );

  CREATE TABLE "page_accueil_extra_sections" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "title" varchar NOT NULL,
    "text" varchar,
    "photo_id" integer
  );

  CREATE TABLE "page_accueil" (
    "id" serial PRIMARY KEY NOT NULL,
    "hero_title" varchar DEFAULT 'L’art de
recoller',
    "hero_accent" varchar DEFAULT 'les morceaux.',
    "hero_link" varchar DEFAULT 'Découvrir les créations sur mesure',
    "intro_video_id" integer,
    "intro_poster_id" integer,
    "hide_intro" boolean DEFAULT false,
    "creations_card" varchar DEFAULT 'Créations sur mesure',
    "creations_card_photo_id" integer,
    "workshops_card" varchar DEFAULT 'Ateliers',
    "workshops_card_photo_id" integer,
    "kids_card" varchar DEFAULT 'Mosaic Kids',
    "kids_card_photo_id" integer,
    "ribbon" varchar DEFAULT 'FAIT MAIN
PIÈCES UNIQUES
SUR MESURE
ATELIERS CRÉATIFS',
    "universe_eyebrow" varchar DEFAULT 'BIENVENUE DANS L’UNIVERS UNICA',
    "universe_title" varchar DEFAULT 'De petits morceaux.',
    "universe_accent" varchar DEFAULT 'De grandes possibilités.',
    "creations_eyebrow" varchar DEFAULT 'IMAGINER L’UNIQUE',
    "creations_title" varchar DEFAULT 'Vos envies,
en mosaïque.',
    "workshops_eyebrow" varchar DEFAULT 'FAIRE DE SES MAINS',
    "workshops_title" varchar DEFAULT 'Le plaisir
de créer ensemble.',
    "catalogue_eyebrow" varchar DEFAULT 'ON SE RETROUVE À L’ATELIER ?',
    "catalogue_title" varchar DEFAULT 'Un moment pour soi.',
    "catalogue_accent" varchar DEFAULT 'Une création à soi.',
    "catalogue_link" varchar DEFAULT 'Tous les ateliers',
    "calendar_eyebrow" varchar DEFAULT 'QUAND ON SE RETROUVE',
    "calendar_title" varchar DEFAULT 'Le calendrier',
    "calendar_accent" varchar DEFAULT 'de l’atelier.',
    "studio_eyebrow" varchar DEFAULT 'MARIE, À L’ATELIER UNICA',
    "studio_title" varchar DEFAULT 'La tradition
a de beaux',
    "studio_accent" varchar DEFAULT 'jours devant elle.',
    "studio_introduction" varchar DEFAULT 'Marie crée des mosaïques sur mesure et partage ce geste pendant les ateliers UNICA. Elle travaille les tesselles, les textures et les couleurs pour donner forme à des pièces singulières.',
    "studio_text" varchar DEFAULT 'Une pièce décorative, un projet sur mesure ou un atelier : chaque création commence par l’envie d’assembler autrement.',
    "studio_link" varchar DEFAULT 'Entrer dans l’univers UNICA',
    "contact_title" varchar DEFAULT 'Et si on créait quelque chose ensemble ?',
    "contact_text" varchar DEFAULT 'Une idée, une envie, un projet encore un peu flou ? Tout commence par une conversation.',
    "updated_at" timestamp(3) with time zone,
    "created_at" timestamp(3) with time zone
  );

  CREATE TABLE "page_accueil_rels" (
    "id" serial PRIMARY KEY NOT NULL,
    "order" integer,
    "parent_id" integer NOT NULL,
    "path" varchar NOT NULL,
    "media_id" integer
  );

  CREATE TABLE "page_ateliers_extra_sections" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "title" varchar NOT NULL,
    "text" varchar,
    "photo_id" integer
  );

  CREATE TABLE "page_ateliers" (
    "id" serial PRIMARY KEY NOT NULL,
    "eyebrow" varchar DEFAULT 'DU TEMPS POUR CRÉER. DU PLAISIR À PARTAGER.',
    "title" varchar DEFAULT 'On recolle.
On crée.',
    "accent" varchar DEFAULT 'On se retrouve.',
    "introduction" varchar DEFAULT 'Choisir ses couleurs, assembler ses idées et voir naître quelque chose de ses mains. Bienvenue aux ateliers UNICA.',
    "photo_id" integer,
    "list_eyebrow" varchar DEFAULT 'LES ATELIERS UNICA',
    "list_title" varchar DEFAULT 'À chacun',
    "list_accent" varchar DEFAULT 'son petit morceau.',
    "list_text" varchar DEFAULT 'Des univers différents, un même plaisir : faire de ses mains. Découvrez l’esprit de chaque atelier.',
    "steps_eyebrow" varchar DEFAULT 'L’ESPRIT D’UN ATELIER',
    "steps_title" varchar DEFAULT 'Un morceau après l’autre.',
    "step_one" varchar DEFAULT 'On s’inspire',
    "step_one_text" varchar DEFAULT 'Des matières, des couleurs et des exemples pour laisser venir les idées.',
    "step_two" varchar DEFAULT 'On compose',
    "step_two_text" varchar DEFAULT 'On découvre le geste, on assemble et on donne sa propre personnalité à la création.',
    "step_three" varchar DEFAULT 'On partage',
    "step_three_text" varchar DEFAULT 'Un moment autour de la table, des échanges et le plaisir de voir son idée prendre forme.',
    "faq_eyebrow" varchar DEFAULT 'AVANT DE SE LANCER',
    "faq_title" varchar DEFAULT 'Les petites',
    "faq_accent" varchar DEFAULT 'questions.',
    "date_question" varchar DEFAULT 'Comment connaître les prochaines dates ?',
    "date_answer" varchar DEFAULT 'Les dates confirmées sont listées dans l’agenda de cette page. S’il est vide, aucune session n’est programmée.',
    "kids_question" varchar DEFAULT 'Quel atelier choisir pour un enfant ?',
    "kids_answer" varchar DEFAULT 'Pixel Kids est l’univers dédié aux enfants. L’âge conseillé et les conditions d’accompagnement seront précisés pour chaque séance.',
    "group_question" varchar DEFAULT 'Peut-on imaginer un atelier en groupe ?',
    "group_answer" varchar DEFAULT 'Une envie de moment créatif à plusieurs ? Préparez votre demande en indiquant l’occasion, le nombre de participants et la période souhaitée.',
    "contact_title" varchar DEFAULT 'Une envie de créer à plusieurs ?',
    "contact_text" varchar DEFAULT 'Un anniversaire, une occasion particulière ou simplement le plaisir de se retrouver autour d’une table.',
    "updated_at" timestamp(3) with time zone,
    "created_at" timestamp(3) with time zone
  );

  CREATE TABLE "page_creations_extra_sections" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "title" varchar NOT NULL,
    "text" varchar,
    "photo_id" integer
  );

  CREATE TABLE "page_creations" (
    "id" serial PRIMARY KEY NOT NULL,
    "title" varchar DEFAULT 'Créations sur mesure',
    "introduction" varchar DEFAULT 'Sélectionnez une photo pour l’agrandir.',
    "contact_link" varchar DEFAULT 'Parler de mon projet sur mesure',
    "updated_at" timestamp(3) with time zone,
    "created_at" timestamp(3) with time zone
  );

  CREATE TABLE "page_boutique_extra_sections" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "title" varchar NOT NULL,
    "text" varchar,
    "photo_id" integer
  );

  CREATE TABLE "page_boutique" (
    "id" serial PRIMARY KEY NOT NULL,
    "eyebrow" varchar DEFAULT 'LA BOUTIQUE UNICA',
    "title" varchar DEFAULT 'Mosaic Kids',
    "introduction" varchar DEFAULT 'Des kits pour créer une mosaïque à la maison.',
    "empty_title" varchar DEFAULT 'Les kits arrivent.',
    "empty_text" varchar DEFAULT 'Les kits Mosaic Kids seront présentés ici dès leur publication.',
    "updated_at" timestamp(3) with time zone,
    "created_at" timestamp(3) with time zone
  );

  CREATE TABLE "page_contact_extra_sections" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "title" varchar NOT NULL,
    "text" varchar,
    "photo_id" integer
  );

  CREATE TABLE "page_contact" (
    "id" serial PRIMARY KEY NOT NULL,
    "eyebrow" varchar DEFAULT 'TOUT COMMENCE PAR UNE ENVIE',
    "title" varchar DEFAULT 'Une idée ?',
    "accent" varchar DEFAULT 'Parlons-en.',
    "introduction" varchar DEFAULT 'Une pièce pour chez vous, un cadeau à imaginer, un moment à partager… Racontez-nous le petit morceau d’histoire que vous avez en tête.',
    "form_title" varchar DEFAULT 'Votre projet, en quelques mots.',
    "photo_id" integer,
    "caption" varchar DEFAULT 'LES BELLES HISTOIRES COMMENCENT PAR UN PREMIER MORCEAU.',
    "updated_at" timestamp(3) with time zone,
    "created_at" timestamp(3) with time zone
  );

  CREATE TABLE "navigation" (
    "id" serial PRIMARY KEY NOT NULL,
    "creations" varchar DEFAULT 'Les créations',
    "workshops" varchar DEFAULT 'Les ateliers',
    "shop" varchar DEFAULT 'Boutique',
    "studio" varchar DEFAULT 'L’univers UNICA',
    "contact" varchar DEFAULT 'Parlons de votre projet',
    "footer_title" varchar DEFAULT 'Des mains, de la matière.',
    "footer_accent" varchar DEFAULT 'Et beaucoup de caractère.',
    "footer_contact" varchar DEFAULT 'Écrivons la suite ensemble',
    "footer_signature" varchar DEFAULT 'Fait de petits morceaux. Et de grandes idées.',
    "updated_at" timestamp(3) with time zone,
    "created_at" timestamp(3) with time zone
  );

  ALTER TABLE "page_accueil_extra_sections" ADD CONSTRAINT "page_accueil_extra_sections_photo_id_media_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "page_accueil_extra_sections" ADD CONSTRAINT "page_accueil_extra_sections_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."page_accueil"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "page_accueil" ADD CONSTRAINT "page_accueil_intro_video_id_media_id_fk" FOREIGN KEY ("intro_video_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "page_accueil" ADD CONSTRAINT "page_accueil_intro_poster_id_media_id_fk" FOREIGN KEY ("intro_poster_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "page_accueil" ADD CONSTRAINT "page_accueil_creations_card_photo_id_media_id_fk" FOREIGN KEY ("creations_card_photo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "page_accueil" ADD CONSTRAINT "page_accueil_workshops_card_photo_id_media_id_fk" FOREIGN KEY ("workshops_card_photo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "page_accueil" ADD CONSTRAINT "page_accueil_kids_card_photo_id_media_id_fk" FOREIGN KEY ("kids_card_photo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "page_accueil_rels" ADD CONSTRAINT "page_accueil_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."page_accueil"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "page_accueil_rels" ADD CONSTRAINT "page_accueil_rels_media_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "page_ateliers_extra_sections" ADD CONSTRAINT "page_ateliers_extra_sections_photo_id_media_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "page_ateliers_extra_sections" ADD CONSTRAINT "page_ateliers_extra_sections_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."page_ateliers"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "page_ateliers" ADD CONSTRAINT "page_ateliers_photo_id_media_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "page_creations_extra_sections" ADD CONSTRAINT "page_creations_extra_sections_photo_id_media_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "page_creations_extra_sections" ADD CONSTRAINT "page_creations_extra_sections_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."page_creations"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "page_boutique_extra_sections" ADD CONSTRAINT "page_boutique_extra_sections_photo_id_media_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "page_boutique_extra_sections" ADD CONSTRAINT "page_boutique_extra_sections_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."page_boutique"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "page_contact_extra_sections" ADD CONSTRAINT "page_contact_extra_sections_photo_id_media_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "page_contact_extra_sections" ADD CONSTRAINT "page_contact_extra_sections_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."page_contact"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "page_contact" ADD CONSTRAINT "page_contact_photo_id_media_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "page_accueil_extra_sections_order_idx" ON "page_accueil_extra_sections" USING btree ("_order");
  CREATE INDEX "page_accueil_extra_sections_parent_id_idx" ON "page_accueil_extra_sections" USING btree ("_parent_id");
  CREATE INDEX "page_accueil_extra_sections_photo_idx" ON "page_accueil_extra_sections" USING btree ("photo_id");
  CREATE INDEX "page_accueil_intro_video_idx" ON "page_accueil" USING btree ("intro_video_id");
  CREATE INDEX "page_accueil_intro_poster_idx" ON "page_accueil" USING btree ("intro_poster_id");
  CREATE INDEX "page_accueil_creations_card_photo_idx" ON "page_accueil" USING btree ("creations_card_photo_id");
  CREATE INDEX "page_accueil_workshops_card_photo_idx" ON "page_accueil" USING btree ("workshops_card_photo_id");
  CREATE INDEX "page_accueil_kids_card_photo_idx" ON "page_accueil" USING btree ("kids_card_photo_id");
  CREATE INDEX "page_accueil_rels_order_idx" ON "page_accueil_rels" USING btree ("order");
  CREATE INDEX "page_accueil_rels_parent_idx" ON "page_accueil_rels" USING btree ("parent_id");
  CREATE INDEX "page_accueil_rels_path_idx" ON "page_accueil_rels" USING btree ("path");
  CREATE INDEX "page_accueil_rels_media_id_idx" ON "page_accueil_rels" USING btree ("media_id");
  CREATE INDEX "page_ateliers_extra_sections_order_idx" ON "page_ateliers_extra_sections" USING btree ("_order");
  CREATE INDEX "page_ateliers_extra_sections_parent_id_idx" ON "page_ateliers_extra_sections" USING btree ("_parent_id");
  CREATE INDEX "page_ateliers_extra_sections_photo_idx" ON "page_ateliers_extra_sections" USING btree ("photo_id");
  CREATE INDEX "page_ateliers_photo_idx" ON "page_ateliers" USING btree ("photo_id");
  CREATE INDEX "page_creations_extra_sections_order_idx" ON "page_creations_extra_sections" USING btree ("_order");
  CREATE INDEX "page_creations_extra_sections_parent_id_idx" ON "page_creations_extra_sections" USING btree ("_parent_id");
  CREATE INDEX "page_creations_extra_sections_photo_idx" ON "page_creations_extra_sections" USING btree ("photo_id");
  CREATE INDEX "page_boutique_extra_sections_order_idx" ON "page_boutique_extra_sections" USING btree ("_order");
  CREATE INDEX "page_boutique_extra_sections_parent_id_idx" ON "page_boutique_extra_sections" USING btree ("_parent_id");
  CREATE INDEX "page_boutique_extra_sections_photo_idx" ON "page_boutique_extra_sections" USING btree ("photo_id");
  CREATE INDEX "page_contact_extra_sections_order_idx" ON "page_contact_extra_sections" USING btree ("_order");
  CREATE INDEX "page_contact_extra_sections_parent_id_idx" ON "page_contact_extra_sections" USING btree ("_parent_id");
  CREATE INDEX "page_contact_extra_sections_photo_idx" ON "page_contact_extra_sections" USING btree ("photo_id");
  CREATE INDEX "page_contact_photo_idx" ON "page_contact" USING btree ("photo_id");`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  DROP TABLE "product_inventory";
  DROP TABLE "page_accueil_extra_sections" CASCADE;
  DROP TABLE "page_accueil" CASCADE;
  DROP TABLE "page_accueil_rels" CASCADE;
  DROP TABLE "page_ateliers_extra_sections" CASCADE;
  DROP TABLE "page_ateliers" CASCADE;
  DROP TABLE "page_creations_extra_sections" CASCADE;
  DROP TABLE "page_creations" CASCADE;
  DROP TABLE "page_boutique_extra_sections" CASCADE;
  DROP TABLE "page_boutique" CASCADE;
  DROP TABLE "page_contact_extra_sections" CASCADE;
  DROP TABLE "page_contact" CASCADE;
  DROP TABLE "navigation" CASCADE;`)
}
