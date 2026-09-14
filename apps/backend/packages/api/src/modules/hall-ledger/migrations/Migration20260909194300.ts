import { Migration } from "@medusajs/framework/mikro-orm/migrations";
export class Migration20260909194300 extends Migration {
  async up(): Promise<void> {
    this.addSql(
      `alter table hall_ledger_journal add constraint hall_journal_event unique(venue_id,event_key),add constraint hall_journal_scope unique(id,venue_id),add constraint hall_journal_master foreign key(master_id,venue_id) references hall_master_order(id,venue_id),add constraint hall_journal_money check(amount_fils>0 and amount_fils<=100000000);alter table hall_ledger_entry add constraint hall_entry_journal foreign key(journal_id,venue_id) references hall_ledger_journal(id,venue_id),add constraint hall_entry_money check(debit_fils>=0 and credit_fils>=0 and ((debit_fils>0 and credit_fils=0) or (credit_fils>0 and debit_fils=0))),add constraint hall_entry_vendor check((account in ('vendor_payable','venue_commission'))=(vendor_id is not null));create index hall_entry_vendor_date on hall_ledger_entry(venue_id,vendor_id,created_at);create index hall_journal_date on hall_ledger_journal(venue_id,created_at);alter table hall_settlement_period add constraint hall_settlement_day unique(venue_id,date),add constraint hall_settlement_command unique(venue_id,command_key);alter table hall_provider_statement add constraint hall_statement_command unique(venue_id,command_key),add constraint hall_statement_master foreign key(master_id,venue_id) references hall_master_order(id,venue_id),add constraint hall_statement_money check(captured_fils>=0 and refunded_fils>=0 and refunded_fils<=captured_fils and provider_fee_fils>=0 and net_fils=captured_fils-refunded_fils-provider_fee_fils);`,
    );
    this.addSql(
      `create function hall_ledger_immutable() returns trigger language plpgsql as $$ begin raise exception 'LEDGER_IMMUTABLE';end $$;`,
    );
    for (const t of [
      "hall_ledger_journal",
      "hall_ledger_entry",
      "hall_settlement_period",
      "hall_provider_statement",
    ])
      this.addSql(
        `create trigger ${t}_guard before update or delete on ${t} for each row execute function hall_ledger_immutable();`,
      );
    this.addSql(
      `create function hall_ledger_balance_guard() returns trigger language plpgsql as $$ declare jid text;d bigint;c bigint;n bigint;a bigint;begin jid=case when TG_TABLE_NAME='hall_ledger_journal' then to_jsonb(NEW)->>'id' else to_jsonb(NEW)->>'journal_id' end;select coalesce(sum(debit_fils),0),coalesce(sum(credit_fils),0),count(*) into d,c,n from hall_ledger_entry where journal_id=jid;select amount_fils into a from hall_ledger_journal where id=jid;if n<2 or d<>c or d<>a then raise exception 'UNBALANCED_LEDGER_JOURNAL';end if;return NEW;end $$;create constraint trigger hall_journal_balance after insert on hall_ledger_journal deferrable initially deferred for each row execute function hall_ledger_balance_guard();create constraint trigger hall_entry_balance after insert on hall_ledger_entry deferrable initially deferred for each row execute function hall_ledger_balance_guard();`,
    );
  }
  async down(): Promise<void> {
    this.addSql(
      `drop trigger hall_journal_balance on hall_ledger_journal;drop trigger hall_entry_balance on hall_ledger_entry;drop function hall_ledger_balance_guard();`,
    );
    for (const t of [
      "hall_ledger_journal",
      "hall_ledger_entry",
      "hall_settlement_period",
      "hall_provider_statement",
    ])
      this.addSql(`drop trigger ${t}_guard on ${t};`);
    this.addSql(
      `drop function hall_ledger_immutable();alter table hall_ledger_entry drop constraint hall_entry_journal,drop constraint hall_entry_money,drop constraint hall_entry_vendor;alter table hall_ledger_journal drop constraint hall_journal_event,drop constraint hall_journal_scope,drop constraint hall_journal_master,drop constraint hall_journal_money;alter table hall_settlement_period drop constraint hall_settlement_day,drop constraint hall_settlement_command;alter table hall_provider_statement drop constraint hall_statement_command,drop constraint hall_statement_master,drop constraint hall_statement_money;drop index hall_entry_vendor_date;drop index hall_journal_date;`,
    );
  }
}
