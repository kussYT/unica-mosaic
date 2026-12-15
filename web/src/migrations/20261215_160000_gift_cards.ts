import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

const upStatements = [
  sql`CREATE TYPE "public"."enum_gift_cards_theme" AS ENUM('kids', 'adults')`,
  sql`CREATE TYPE "public"."enum_gift_cards_kind" AS ENUM('workshop', 'amount')`,
  sql`CREATE TYPE "public"."enum_gift_cards_status" AS ENUM('draft', 'pending', 'active', 'redeemed', 'expired', 'refunded', 'cancelled')`,
  sql`CREATE TYPE "public"."enum_gift_cards_origin" AS ENUM('online', 'manual')`,
  sql`CREATE TYPE "public"."enum_gift_cards_deliveries_status" AS ENUM('pending', 'sent', 'failed')`,
  sql`CREATE TABLE IF NOT EXISTS "gift_cards" (
    "id" serial PRIMARY KEY NOT NULL,
    "code" varchar,
    "theme" "enum_gift_cards_theme",
    "kind" "enum_gift_cards_kind",
    "workshop_id" integer,
    "initial_cents" numeric DEFAULT 0,
    "balance_cents" numeric DEFAULT 0,
    "buyer_name" varchar,
    "from_name" varchar,
    "recipient_name" varchar,
    "delivery_email" varchar,
    "message" varchar,
    "purchased_at" timestamp(3) with time zone,
    "expires_at" timestamp(3) with time zone,
    "status" "enum_gift_cards_status" DEFAULT 'draft',
    "origin" "enum_gift_cards_origin" DEFAULT 'manual',
    "stripe_checkout_session_id" varchar,
    "stripe_payment_intent_id" varchar,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  )`,
  sql`ALTER TABLE "gift_cards" ADD CONSTRAINT "gift_cards_workshop_id_workshops_id_fk" FOREIGN KEY ("workshop_id") REFERENCES "public"."workshops"("id") ON DELETE set null ON UPDATE no action`,
  sql`ALTER TABLE "payload_locked_documents_rels" ADD COLUMN IF NOT EXISTS "gift_cards_id" integer`,
  sql`DO $$ BEGIN
    ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_gift_cards_fk" FOREIGN KEY ("gift_cards_id") REFERENCES "public"."gift_cards"("id") ON DELETE cascade ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END $$`,
  sql`CREATE INDEX IF NOT EXISTS "payload_locked_documents_rels_gift_cards_id_idx" ON "payload_locked_documents_rels" USING btree ("gift_cards_id")`,
  sql`CREATE UNIQUE INDEX IF NOT EXISTS "gift_cards_code_idx" ON "gift_cards" USING btree ("code")`,
  sql`CREATE INDEX IF NOT EXISTS "gift_cards_status_idx" ON "gift_cards" USING btree ("status")`,
  sql`CREATE UNIQUE INDEX IF NOT EXISTS "gift_cards_stripe_checkout_session_id_idx" ON "gift_cards" USING btree ("stripe_checkout_session_id")`,
  sql`CREATE INDEX IF NOT EXISTS "gift_cards_stripe_payment_intent_id_idx" ON "gift_cards" USING btree ("stripe_payment_intent_id")`,
  sql`CREATE TABLE IF NOT EXISTS "gift_cards_redemptions" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "used_at" timestamp(3) with time zone,
    "reservation_id" integer,
    "cents" numeric,
    "note" varchar
  )`,
  sql`ALTER TABLE "gift_cards_redemptions" ADD CONSTRAINT "gift_cards_redemptions_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."gift_cards"("id") ON DELETE cascade ON UPDATE no action`,
  sql`ALTER TABLE "gift_cards_redemptions" ADD CONSTRAINT "gift_cards_redemptions_reservation_id_fk" FOREIGN KEY ("reservation_id") REFERENCES "public"."reservations"("id") ON DELETE set null ON UPDATE no action`,
  sql`CREATE INDEX IF NOT EXISTS "gift_cards_redemptions_order_idx" ON "gift_cards_redemptions" USING btree ("_order")`,
  sql`CREATE INDEX IF NOT EXISTS "gift_cards_redemptions_parent_id_idx" ON "gift_cards_redemptions" USING btree ("_parent_id")`,
  sql`CREATE TABLE IF NOT EXISTS "gift_cards_deliveries" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "sent_at" timestamp(3) with time zone,
    "recipient" varchar,
    "status" "enum_gift_cards_deliveries_status" DEFAULT 'pending',
    "resend_id" varchar
  )`,
  sql`ALTER TABLE "gift_cards_deliveries" ADD CONSTRAINT "gift_cards_deliveries_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."gift_cards"("id") ON DELETE cascade ON UPDATE no action`,
  sql`CREATE INDEX IF NOT EXISTS "gift_cards_deliveries_order_idx" ON "gift_cards_deliveries" USING btree ("_order")`,
  sql`CREATE INDEX IF NOT EXISTS "gift_cards_deliveries_parent_id_idx" ON "gift_cards_deliveries" USING btree ("_parent_id")`,
  sql`CREATE TABLE IF NOT EXISTS "gift_card_holds" (
    "id" varchar PRIMARY KEY NOT NULL,
    "gift_card_id" integer NOT NULL,
    "cents" integer NOT NULL,
    "reservation_id" integer,
    "status" varchar NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "gift_card_holds_cents_check" CHECK ("cents" > 0),
    CONSTRAINT "gift_card_holds_status_check" CHECK ("status" IN ('reserved', 'consumed', 'released'))
  )`,
  sql`ALTER TABLE "gift_card_holds" ADD CONSTRAINT "gift_card_holds_card_id_fk" FOREIGN KEY ("gift_card_id") REFERENCES "public"."gift_cards"("id") ON DELETE cascade ON UPDATE no action`,
  sql`ALTER TABLE "gift_card_holds" ADD CONSTRAINT "gift_card_holds_reservation_id_fk" FOREIGN KEY ("reservation_id") REFERENCES "public"."reservations"("id") ON DELETE set null ON UPDATE no action`,
  sql`CREATE INDEX IF NOT EXISTS "gift_card_holds_open_idx" ON "gift_card_holds" USING btree ("gift_card_id") WHERE "status" = 'reserved'`,
  sql`CREATE TABLE IF NOT EXISTS "gift_card_verify_buckets" (
    "bucket" varchar PRIMARY KEY NOT NULL,
    "window_start" timestamp(3) with time zone NOT NULL,
    "attempts" integer DEFAULT 0 NOT NULL
  )`,
  sql`CREATE TABLE IF NOT EXISTS "gift_shop" (
    "id" serial PRIMARY KEY NOT NULL,
    "enabled" boolean DEFAULT false,
    "validity" varchar DEFAULT '',
    "how_to_use" varchar DEFAULT '',
    "updated_at" timestamp(3) with time zone,
    "created_at" timestamp(3) with time zone
  )`,
  sql`INSERT INTO "gift_shop" ("enabled", "validity", "how_to_use", "updated_at", "created_at")
    SELECT false, '', '', now(), now()
    WHERE NOT EXISTS (SELECT 1 FROM "gift_shop")`,
  sql`CREATE TABLE IF NOT EXISTS "gift_shop_amounts" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "cents" numeric
  )`,
  sql`ALTER TABLE "gift_shop_amounts" ADD CONSTRAINT "gift_shop_amounts_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."gift_shop"("id") ON DELETE cascade ON UPDATE no action`,
  sql`CREATE INDEX IF NOT EXISTS "gift_shop_amounts_order_idx" ON "gift_shop_amounts" USING btree ("_order")`,
  sql`CREATE INDEX IF NOT EXISTS "gift_shop_amounts_parent_id_idx" ON "gift_shop_amounts" USING btree ("_parent_id")`,
  sql`ALTER TABLE "reservations" ADD COLUMN IF NOT EXISTS "gift_cents" numeric DEFAULT 0`,
]

const downStatements = [
  sql`DROP TABLE IF EXISTS "gift_shop_amounts"`,
  sql`DROP TABLE IF EXISTS "gift_shop"`,
  sql`DROP TABLE IF EXISTS "gift_card_verify_buckets"`,
  sql`DROP TABLE IF EXISTS "gift_card_holds"`,
  sql`DROP TABLE IF EXISTS "gift_cards_deliveries"`,
  sql`DROP TABLE IF EXISTS "gift_cards_redemptions"`,
  sql`ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_gift_cards_fk"`,
  sql`DROP INDEX IF EXISTS "payload_locked_documents_rels_gift_cards_id_idx"`,
  sql`ALTER TABLE "payload_locked_documents_rels" DROP COLUMN IF EXISTS "gift_cards_id"`,
  sql`DROP TABLE IF EXISTS "gift_cards"`,
  sql`DROP TYPE IF EXISTS "public"."enum_gift_cards_deliveries_status"`,
  sql`DROP TYPE IF EXISTS "public"."enum_gift_cards_origin"`,
  sql`DROP TYPE IF EXISTS "public"."enum_gift_cards_status"`,
  sql`DROP TYPE IF EXISTS "public"."enum_gift_cards_kind"`,
  sql`DROP TYPE IF EXISTS "public"."enum_gift_cards_theme"`,
]

export async function up({ db }: MigrateUpArgs): Promise<void> {
  for (const statement of upStatements) {
    await db.execute(statement)
  }
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  for (const statement of downStatements) {
    await db.execute(statement)
  }
}
