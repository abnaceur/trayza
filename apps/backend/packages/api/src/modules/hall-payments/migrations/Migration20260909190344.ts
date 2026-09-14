import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20260909190344 extends Migration {
  override async up(): Promise<void> {
    this.addSql(
      `create table if not exists "hall_payment_audit" ("id" text not null, "venue_id" text not null, "configuration_id" text null, "attempt_id" text null, "refund_id" text null, "actor_key" text not null, "event" text not null, "reason" text not null, "metadata" jsonb not null default '{}', "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_payment_audit_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_payment_audit_deleted_at" ON "hall_payment_audit" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_payment_command" ("id" text not null, "venue_id" text not null, "command_key" text not null, "request_hash" text not null, "result" jsonb not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_payment_command_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_payment_command_deleted_at" ON "hall_payment_command" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_payment_configuration" ("id" text not null, "venue_id" text not null, "version" integer not null, "provider" text check ("provider" in ('mock', 'tap')) not null, "mode" text check ("mode" in ('test', 'live')) not null, "active" boolean not null default false, "merchant_id" text not null, "secret_ciphertext" text null, "secret_reference" text null, "secret_fingerprint" text null, "settings" jsonb not null, "checks" jsonb not null default '{}', "created_by" text not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_payment_configuration_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_payment_configuration_deleted_at" ON "hall_payment_configuration" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_payment_webhook" ("id" text not null, "configuration_id" text not null, "venue_id" text not null, "event_key" text not null, "external_id" text not null, "object_type" text check ("object_type" in ('charge', 'refund')) not null, "status" text check ("status" in ('pending', 'processed', 'failed')) not null default 'pending', "attempts" integer not null default 0, "available_at" timestamptz not null, "processed_at" timestamptz null, "error_code" text null, "safe_payload" jsonb not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_payment_webhook_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_payment_webhook_deleted_at" ON "hall_payment_webhook" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_refund" ("id" text not null, "venue_id" text not null, "master_id" text not null, "vendor_order_id" text null, "attempt_id" text not null, "configuration_id" text null, "provider" text check ("provider" in ('mock', 'tap')) not null, "amount_fils" integer not null, "currency" text not null default 'AED', "allocations" jsonb not null, "status" text check ("status" in ('requested', 'submitting', 'pending', 'succeeded', 'failed', 'review')) not null default 'requested', "external_id" text null, "command_key" text not null, "request_hash" text not null, "reason" text not null, "requested_by" text not null, "verified_at" timestamptz null, "last_checked_at" timestamptz null, "version" integer not null default 1, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_refund_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_refund_deleted_at" ON "hall_refund" ("deleted_at") WHERE deleted_at IS NULL;`,
    );
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "hall_payment_audit" cascade;`);

    this.addSql(`drop table if exists "hall_payment_command" cascade;`);

    this.addSql(`drop table if exists "hall_payment_configuration" cascade;`);

    this.addSql(`drop table if exists "hall_payment_webhook" cascade;`);

    this.addSql(`drop table if exists "hall_refund" cascade;`);
  }
}
