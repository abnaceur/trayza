import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20260909162752 extends Migration {
  override async up(): Promise<void> {
    this.addSql(
      `alter table if exists "hall_vendor_menu" drop constraint if exists "hall_vendor_menu_vendor_id_unique";`,
    );
    this.addSql(
      `alter table if exists "hall_food_asset" drop constraint if exists "hall_food_asset_storage_key_unique";`,
    );
    this.addSql(
      `create table if not exists "hall_food_asset" ("id" text not null, "vendor_id" text not null, "storage_key" text not null, "content_hash" text not null, "bytes" integer not null, "width" integer not null, "height" integer not null, "created_by" text not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_food_asset_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_hall_food_asset_storage_key_unique" ON "hall_food_asset" ("storage_key") WHERE deleted_at IS NULL;`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_food_asset_deleted_at" ON "hall_food_asset" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_food_category" ("id" text not null, "vendor_id" text not null, "name" text not null, "name_ar" text not null, "position" integer not null default 0, "active" boolean not null default true, "version" integer not null default 1, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_food_category_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_food_category_deleted_at" ON "hall_food_category" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_food_item" ("id" text not null, "vendor_id" text not null, "category_id" text not null, "native_product_id" text null, "name" text not null, "name_ar" text not null, "description" text not null default '', "description_ar" text not null default '', "price_fils" integer not null, "vat_bps" integer not null default 500, "price_includes_vat" boolean not null default true, "image_id" text null, "modifiers" jsonb not null default '[]', "allergens" jsonb not null default '[]', "dietary" jsonb not null default '[]', "available" boolean not null default true, "active" boolean not null default true, "position" integer not null default 0, "version" integer not null default 1, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_food_item_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_food_item_deleted_at" ON "hall_food_item" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_vendor_menu" ("id" text not null, "vendor_id" text not null, "venue_id" text not null, "name" text not null, "name_ar" text not null, "description" text not null default '', "description_ar" text not null default '', "cuisine" text not null default '', "cuisine_ar" text not null default '', "logo_id" text null, "prep_minutes" integer not null default 15, "temporary_prep_minutes" integer null, "temporary_prep_until" timestamptz null, "paused_until" timestamptz null, "pause_reason" text not null default '', "closed" boolean not null default false, "hours" jsonb not null default '{}', "table_delivery" boolean not null default true, "pickup" boolean not null default true, "pickup_instructions" text not null default '', "pickup_instructions_ar" text not null default '', "version" integer not null default 1, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_vendor_menu_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_hall_vendor_menu_vendor_id_unique" ON "hall_vendor_menu" ("vendor_id") WHERE deleted_at IS NULL;`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_vendor_menu_deleted_at" ON "hall_vendor_menu" ("deleted_at") WHERE deleted_at IS NULL;`,
    );
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "hall_food_asset" cascade;`);

    this.addSql(`drop table if exists "hall_food_category" cascade;`);

    this.addSql(`drop table if exists "hall_food_item" cascade;`);

    this.addSql(`drop table if exists "hall_vendor_menu" cascade;`);
  }
}
