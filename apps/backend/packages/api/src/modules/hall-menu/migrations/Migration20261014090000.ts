import { Migration } from "@medusajs/framework/mikro-orm/migrations";
export class Migration20261014090000 extends Migration {
  override async up(): Promise<void> {
    this.addSql(
      `alter table "hall_vendor_menu" add column if not exists "checkout_mode" text not null default 'online' check ("checkout_mode" in ('online','cashier')), add column if not exists "cashier_menu_hash" text null;`,
    );
  }
  override async down(): Promise<void> {
    throw new Error(
      "Retain cashier configuration on rollback; roll forward instead.",
    );
  }
}
