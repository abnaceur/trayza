import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20260912120000 extends Migration {
  async up(): Promise<void> {
    this.addSql(
      `alter table hall_payment_configuration add column if not exists vendor_id text null;`,
    );
    this.addSql(`drop index if exists hall_payment_config_active;`);
    this.addSql(
      `create unique index hall_payment_config_active on hall_payment_configuration(venue_id, coalesce(vendor_id,'')) where active;`,
    );
  }
  async down(): Promise<void> {
    // Refuse a rollback that would silently discard independent merchant accounts.
    this.addSql(
      `do $$ begin if exists(select 1 from hall_payment_configuration where vendor_id is not null) then raise exception 'RESTAURANT_PAYMENT_ACCOUNTS_EXIST'; end if; end $$;`,
    );
    this.addSql(`drop index hall_payment_config_active;`);
    this.addSql(
      `create unique index hall_payment_config_active on hall_payment_configuration(venue_id) where active;`,
    );
    this.addSql(
      `alter table hall_payment_configuration drop column vendor_id;`,
    );
  }
}
