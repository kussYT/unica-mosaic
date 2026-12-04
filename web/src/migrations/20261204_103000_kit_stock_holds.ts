import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  CREATE TABLE "kit_stock_holds" (
    "id" serial PRIMARY KEY NOT NULL,
    "order_id" integer NOT NULL,
    "product_id" integer NOT NULL,
    "quantity" integer NOT NULL,
    "held_until" timestamp(3) with time zone NOT NULL,
    "released_at" timestamp(3) with time zone,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  ALTER TABLE "kit_stock_holds" ADD CONSTRAINT "kit_stock_holds_order_id_unique" UNIQUE ("order_id");
  ALTER TABLE "kit_stock_holds" ADD CONSTRAINT "kit_stock_holds_quantity_check" CHECK ("quantity" >= 1);
  ALTER TABLE "kit_stock_holds" ADD CONSTRAINT "kit_stock_holds_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "kit_stock_holds" ADD CONSTRAINT "kit_stock_holds_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "kit_stock_holds_product_idx" ON "kit_stock_holds" USING btree ("product_id");
  CREATE INDEX "kit_stock_holds_active_idx" ON "kit_stock_holds" USING btree ("product_id", "held_until") WHERE "released_at" IS NULL;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  DROP TABLE "kit_stock_holds";
  `)
}
