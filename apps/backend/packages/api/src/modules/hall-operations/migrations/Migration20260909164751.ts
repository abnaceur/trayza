import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20260909164751 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "hall_venue_profile" add column if not exists "allowed_vat_bps" jsonb not null default '[0,500]', add column if not exists "price_tax_mode" text not null default 'either';`);
  }

  override async down(): Promise<void> {
    this.addSql(`alter table if exists "hall_venue_profile" drop column if exists "allowed_vat_bps", drop column if exists "price_tax_mode";`);
  }

}
