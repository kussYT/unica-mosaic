import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "workshops" ADD COLUMN IF NOT EXISTS "show_practical_info" boolean DEFAULT true;
  ALTER TABLE "workshops" ADD COLUMN IF NOT EXISTS "practical_media_id" integer;
  ALTER TABLE "workshops" ADD COLUMN IF NOT EXISTS "practical_video_path" varchar;
  ALTER TABLE "_workshops_v" ADD COLUMN IF NOT EXISTS "version_show_practical_info" boolean DEFAULT true;
  ALTER TABLE "_workshops_v" ADD COLUMN IF NOT EXISTS "version_practical_media_id" integer;
  ALTER TABLE "_workshops_v" ADD COLUMN IF NOT EXISTS "version_practical_video_path" varchar;
  DO $$ BEGIN
    ALTER TABLE "workshops" ADD CONSTRAINT "workshops_practical_media_id_media_id_fk"
      FOREIGN KEY ("practical_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END $$;
  UPDATE "workshops"
  SET "show_practical_info" = false,
      "practical_video_path" = '/workshop-videos/workshop-recolle-web.mp4'
  WHERE "slug" = 'recolle-toi-meuf'
    AND ("practical_video_path" IS NULL OR "practical_video_path" = '')
    AND "practical_media_id" IS NULL;

  CREATE TABLE IF NOT EXISTS "page_cours" (
    "id" serial PRIMARY KEY NOT NULL,
    "published" boolean DEFAULT false,
    "title" varchar DEFAULT 'Cours de mosaïque',
    "subtitle" varchar,
    "description" varchar,
    "photo_id" integer,
    "video_id" integer,
    "presentation" varchar,
    "practical_info" varchar,
    "prices" varchar,
    "schedule" varchar,
    "registration" varchar,
    "action_label" varchar,
    "action_href" varchar,
    "seo_title" varchar,
    "seo_description" varchar,
    "updated_at" timestamp(3) with time zone,
    "created_at" timestamp(3) with time zone
  );
  CREATE TABLE IF NOT EXISTS "page_cours_rels" (
    "id" serial PRIMARY KEY NOT NULL,
    "order" integer,
    "parent_id" integer NOT NULL,
    "path" varchar NOT NULL,
    "media_id" integer
  );
  DO $$ BEGIN
    ALTER TABLE "page_cours" ADD CONSTRAINT "page_cours_photo_id_media_id_fk"
      FOREIGN KEY ("photo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END $$;
  DO $$ BEGIN
    ALTER TABLE "page_cours" ADD CONSTRAINT "page_cours_video_id_media_id_fk"
      FOREIGN KEY ("video_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END $$;
  DO $$ BEGIN
    ALTER TABLE "page_cours_rels" ADD CONSTRAINT "page_cours_rels_parent_fk"
      FOREIGN KEY ("parent_id") REFERENCES "public"."page_cours"("id") ON DELETE cascade ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END $$;
  DO $$ BEGIN
    ALTER TABLE "page_cours_rels" ADD CONSTRAINT "page_cours_rels_media_fk"
      FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE cascade ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END $$;
  INSERT INTO "page_cours" ("published", "title", "updated_at", "created_at")
  SELECT false, 'Cours de mosaïque', now(), now()
  WHERE NOT EXISTS (SELECT 1 FROM "page_cours");
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  DROP TABLE IF EXISTS "page_cours_rels";
  DROP TABLE IF EXISTS "page_cours";
  ALTER TABLE "workshops" DROP COLUMN IF EXISTS "practical_video_path";
  ALTER TABLE "workshops" DROP COLUMN IF EXISTS "practical_media_id";
  ALTER TABLE "workshops" DROP COLUMN IF EXISTS "show_practical_info";
  `)
}
