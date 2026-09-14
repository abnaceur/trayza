import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20260909164740 extends Migration {
  override async up(): Promise<void> {
    this.addSql(
      `alter table if exists "hall_vendor_menu" add column if not exists "closed_dates" jsonb not null default '[]';`,
    );
  }

  override async down(): Promise<void> {
    this.addSql(
      `alter table if exists "hall_vendor_menu" drop column if exists "closed_dates";`,
    );
  }
}
