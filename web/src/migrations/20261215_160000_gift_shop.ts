import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  CREATE TABLE IF NOT EXISTS "gift_shop" (
    "id" serial PRIMARY KEY NOT NULL,
    "enabled" boolean DEFAULT false,
    "home_highlight" boolean DEFAULT false,
    "validity" varchar,
    "how_to_use" varchar,
    "updated_at" timestamp(3) with time zone,
    "created_at" timestamp(3) with time zone
  );
  CREATE TABLE IF NOT EXISTS "gift_shop_amounts" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "cents" numeric NOT NULL
  );
  DO $$ BEGIN
    ALTER TABLE "gift_shop_amounts" ADD CONSTRAINT "gift_shop_amounts_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."gift_shop"("id") ON DELETE cascade ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END $$;
  CREATE INDEX IF NOT EXISTS "gift_shop_amounts_order_idx" ON "gift_shop_amounts" USING btree ("_order");
  CREATE INDEX IF NOT EXISTS "gift_shop_amounts_parent_id_idx" ON "gift_shop_amounts" USING btree ("_parent_id");
  INSERT INTO "gift_shop" ("enabled", "home_highlight", "updated_at", "created_at")
  SELECT false, false, now(), now()
  WHERE NOT EXISTS (SELECT 1 FROM "gift_shop");
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  DROP TABLE IF EXISTS "gift_shop_amounts" CASCADE;
  DROP TABLE IF EXISTS "gift_shop" CASCADE;
  `)
}
