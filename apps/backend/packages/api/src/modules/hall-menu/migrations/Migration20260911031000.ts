import { Migration } from "@medusajs/framework/mikro-orm/migrations";
export class Migration20260911031000 extends Migration {
  async up(): Promise<void> {
    this.addSql(`create table hall_menu_import (
      id text primary key, venue_id text not null, vendor_id text not null,
      name text not null, category text not null, source_url text not null, source_branch text not null,
      price_fils integer, status text not null default 'pending' check(status in ('pending','imported','dismissed')),
      item_id text, version integer not null default 1,
      created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
    ); create index hall_menu_import_vendor_idx on hall_menu_import(vendor_id, status) where deleted_at is null;`);
  }
  async down(): Promise<void> { this.addSql("drop table hall_menu_import;"); }
}
