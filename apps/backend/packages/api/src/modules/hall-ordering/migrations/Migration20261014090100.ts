import { Migration } from "@medusajs/framework/mikro-orm/migrations";
export class Migration20261014090100 extends Migration {
  override async up(): Promise<void> {
    this.addSql(
      `alter table "hall_payment_attempt" drop constraint if exists "hall_payment_attempt_provider_check";`,
    );
    this.addSql(
      `alter table "hall_payment_attempt" add constraint "hall_payment_attempt_provider_check" check ("provider" in ('mock','tap','cashier'));`,
    );
    this.addSql(
      `alter table "hall_master_order" alter column "paid_at" drop not null, add column if not exists "payment_status" text not null default 'paid' check ("payment_status" in ('unpaid','paid')), add column if not exists "payment_method" text not null default 'online' check ("payment_method" in ('online','cashier'));`,
    );
  }
  override async down(): Promise<void> {
    throw new Error(
      "Cashier orders must be retained; use a schema-compatible rollback.",
    );
  }
}
