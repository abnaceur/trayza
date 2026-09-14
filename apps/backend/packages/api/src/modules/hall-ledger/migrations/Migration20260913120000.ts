import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20260913120000 extends Migration {
  async up(): Promise<void> {
    this.addSql(`alter table hall_ledger_entry drop constraint hall_ledger_entry_account_check;
      alter table hall_ledger_entry add constraint hall_ledger_entry_account_check check(account in ('provider_receivable','vendor_payable','venue_commission','venue_service_fee','provider_fee_expense','restaurant_provider_memo','restaurant_net_memo'));
      alter table hall_ledger_entry drop constraint hall_entry_vendor;
      alter table hall_ledger_entry add constraint hall_entry_vendor check((account in ('vendor_payable','venue_commission','restaurant_net_memo'))=(vendor_id is not null));`);
  }
  async down(): Promise<void> {
    this.addSql(`do $$ begin if exists(select 1 from hall_ledger_entry where account in ('restaurant_provider_memo','restaurant_net_memo')) then raise exception 'Cannot remove restaurant accounting with posted entries'; end if; end $$;
      alter table hall_ledger_entry drop constraint hall_entry_vendor;
      alter table hall_ledger_entry add constraint hall_entry_vendor check((account in ('vendor_payable','venue_commission'))=(vendor_id is not null));
      alter table hall_ledger_entry drop constraint hall_ledger_entry_account_check;
      alter table hall_ledger_entry add constraint hall_ledger_entry_account_check check(account in ('provider_receivable','vendor_payable','venue_commission','venue_service_fee','provider_fee_expense'));`);
  }
}
