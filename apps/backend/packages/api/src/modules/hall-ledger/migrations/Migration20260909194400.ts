import { Migration } from "@medusajs/framework/mikro-orm/migrations";
export class Migration20260909194400 extends Migration {
  async up(): Promise<void> {
    this.addSql(
      `alter table hall_ledger_entry add constraint hall_entry_vendor_scope foreign key(vendor_id,venue_id) references hall_vendor(id,venue_id);`,
    );
  }
  async down(): Promise<void> {
    this.addSql(
      `alter table hall_ledger_entry drop constraint hall_entry_vendor_scope;`,
    );
  }
}
