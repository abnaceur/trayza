import { Migration } from "@medusajs/framework/mikro-orm/migrations";
export class Migration20260912090000 extends Migration {
  async up(): Promise<void> {
    this.addSql(`alter table hall_vendor_menu add column appearance jsonb not null default '{}', add column appearance_draft jsonb not null default '{}';`);
  }
  async down(): Promise<void> {
    this.addSql(`alter table hall_vendor_menu drop column appearance, drop column appearance_draft;`);
  }
}
