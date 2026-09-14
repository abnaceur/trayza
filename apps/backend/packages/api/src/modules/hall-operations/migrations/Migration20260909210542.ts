import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20260909210542 extends Migration {
  override async up(): Promise<void> {
    this.addSql(
      `alter table if exists "hall_venue_profile" add column if not exists "logo_asset_id" text null;`,
    );
  }

  override async down(): Promise<void> {
    this.addSql(
      `alter table if exists "hall_venue_profile" drop column if exists "logo_asset_id";`,
    );
  }
}
