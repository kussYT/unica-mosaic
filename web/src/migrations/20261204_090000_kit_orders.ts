import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  CREATE TYPE "public"."enum_orders_payment_status" AS ENUM('pending', 'paid', 'failed', 'exception');
  CREATE TYPE "public"."enum_orders_exception_reason" AS ENUM('stock', 'amount', 'unavailable', 'session');
  CREATE TABLE "orders" (
    "id" serial PRIMARY KEY NOT NULL,
    "product_id" integer,
    "quantity" numeric,
    "first_name" varchar,
    "last_name" varchar,
    "email" varchar,
    "phone" varchar,
    "amount_cents" numeric,
    "payment_status" "enum_orders_payment_status" DEFAULT 'pending',
    "exception_reason" "enum_orders_exception_reason",
    "stripe_checkout_session_id" varchar,
    "stripe_payment_intent_id" varchar,
    "customer_email_sent" boolean DEFAULT false,
    "staff_email_sent" boolean DEFAULT false,
    "emails_started_at" timestamp(3) with time zone,
    "paid_at" timestamp(3) with time zone,
    "admin_note" varchar,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  ALTER TABLE "orders" ADD CONSTRAINT "orders_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "orders_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_orders_fk" FOREIGN KEY ("orders_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "orders_product_idx" ON "orders" USING btree ("product_id");
  CREATE INDEX "orders_payment_status_idx" ON "orders" USING btree ("payment_status");
  CREATE INDEX "orders_stripe_checkout_session_id_idx" ON "orders" USING btree ("stripe_checkout_session_id");
  CREATE INDEX "orders_updated_at_idx" ON "orders" USING btree ("updated_at");
  CREATE INDEX "orders_created_at_idx" ON "orders" USING btree ("created_at");
  CREATE INDEX "payload_locked_documents_rels_orders_id_idx" ON "payload_locked_documents_rels" USING btree ("orders_id");

  CREATE TABLE IF NOT EXISTS "product_webhook_events" (
    "event_id" varchar PRIMARY KEY NOT NULL,
    "event_type" varchar NOT NULL,
    "processed_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  DROP TABLE IF EXISTS "product_webhook_events";
  ALTER TABLE "orders" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_orders_fk";
  DROP INDEX "payload_locked_documents_rels_orders_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "orders_id";
  DROP TABLE "orders" CASCADE;
  DROP TYPE "public"."enum_orders_payment_status";
  DROP TYPE "public"."enum_orders_exception_reason";
  `)
}
