import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20260909194250 extends Migration {
  override async up(): Promise<void> {
    this.addSql(
      `create table if not exists "hall_ledger_entry" ("id" text not null, "journal_id" text not null, "venue_id" text not null, "vendor_id" text null, "account" text check ("account" in ('provider_receivable', 'vendor_payable', 'venue_commission', 'venue_service_fee', 'provider_fee_expense')) not null, "debit_fils" integer not null default 0, "credit_fils" integer not null default 0, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_ledger_entry_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_ledger_entry_deleted_at" ON "hall_ledger_entry" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_ledger_journal" ("id" text not null, "venue_id" text not null, "master_id" text not null, "refund_id" text null, "kind" text check ("kind" in ('capture', 'refund', 'provider_fee')) not null, "event_key" text not null, "amount_fils" integer not null, "metadata" jsonb not null default '{}', "occurred_at" timestamptz not null, "actor_key" text not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_ledger_journal_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_ledger_journal_deleted_at" ON "hall_ledger_journal" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_provider_statement" ("id" text not null, "venue_id" text not null, "master_id" text not null, "provider" text not null, "configuration_id" text null, "external_id" text not null, "captured_fils" integer not null, "refunded_fils" integer not null, "provider_fee_fils" integer not null, "net_fils" integer not null, "reference" text not null, "observed_at" timestamptz not null, "recorded_by" text not null, "reason" text not null, "command_key" text not null, "request_hash" text not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_provider_statement_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_provider_statement_deleted_at" ON "hall_provider_statement" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_settlement_period" ("id" text not null, "venue_id" text not null, "date" text not null, "cutoff_at" timestamptz not null, "statement" jsonb not null, "closed_by" text not null, "reason" text not null, "command_key" text not null, "request_hash" text not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_settlement_period_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_settlement_period_deleted_at" ON "hall_settlement_period" ("deleted_at") WHERE deleted_at IS NULL;`,
    );
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "hall_ledger_entry" cascade;`);

    this.addSql(`drop table if exists "hall_ledger_journal" cascade;`);

    this.addSql(`drop table if exists "hall_provider_statement" cascade;`);

    this.addSql(`drop table if exists "hall_settlement_period" cascade;`);
  }
}
