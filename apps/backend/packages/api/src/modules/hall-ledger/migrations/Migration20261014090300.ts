import { Migration } from "@medusajs/framework/mikro-orm/migrations";
export class Migration20261014090300 extends Migration {
  override async up(): Promise<void> {
    this.addSql(`alter table hall_ledger_entry drop constraint hall_ledger_entry_account_check;
      alter table hall_ledger_entry add constraint hall_ledger_entry_account_check check(account in ('provider_receivable','vendor_payable','venue_commission','venue_service_fee','provider_fee_expense','restaurant_provider_memo','restaurant_net_memo','restaurant_cashier_memo','restaurant_cashier_net_memo'));
      alter table hall_ledger_entry drop constraint hall_entry_vendor;
      alter table hall_ledger_entry add constraint hall_entry_vendor check((account in ('vendor_payable','venue_commission','restaurant_net_memo','restaurant_cashier_memo','restaurant_cashier_net_memo'))=(vendor_id is not null));`);
  }
  override async down(): Promise<void> { throw new Error("Retain cashier ledger entries; use a compatible rollback."); }
}
