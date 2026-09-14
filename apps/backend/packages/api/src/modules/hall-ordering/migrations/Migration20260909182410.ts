import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20260909182410 extends Migration {
  override async up(): Promise<void> {
    this.addSql(
      `create table if not exists "hall_kitchen_ticket" ("id" text not null, "vendor_order_id" text not null, "venue_id" text not null, "vendor_id" text not null, "routed_at" timestamptz not null, "seen_at" timestamptz null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_kitchen_ticket_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_kitchen_ticket_deleted_at" ON "hall_kitchen_ticket" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_master_order" ("id" text not null, "cart_id" text not null, "attempt_id" text not null, "venue_id" text not null, "session_id" text not null, "number" text not null, "table_id" text not null, "table_label" text not null, "table_label_ar" text not null, "fulfillment" text check ("fulfillment" in ('table_delivery', 'pickup')) not null, "amount_fils" integer not null, "refunded_fils" integer not null default 0, "quote" jsonb not null, "guest_details" jsonb not null, "scanned_at" timestamptz not null, "paid_at" timestamptz not null, "status" text not null default 'PAID', "refund_status" text check ("refund_status" in ('none', 'partial', 'full')) not null default 'none', "version" integer not null default 1, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_master_order_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_master_order_deleted_at" ON "hall_master_order" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_mock_transaction" ("id" text not null, "attempt_id" text not null, "external_id" text not null, "status" text check ("status" in ('pending', 'captured', 'failed', 'cancelled')) not null default 'pending', "amount_fils" integer not null, "currency" text not null default 'AED', "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_mock_transaction_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_mock_transaction_deleted_at" ON "hall_mock_transaction" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_order_audit" ("id" text not null, "venue_id" text not null, "master_id" text null, "vendor_order_id" text null, "attempt_id" text null, "actor_id" text not null, "event" text not null, "before_state" text null, "after_state" text null, "reason" text not null, "metadata" jsonb not null default '{}', "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_order_audit_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_order_audit_deleted_at" ON "hall_order_audit" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_order_command" ("id" text not null, "scope_id" text not null, "command_key" text not null, "request_hash" text not null, "result" jsonb not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_order_command_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_order_command_deleted_at" ON "hall_order_command" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_outbox" ("id" text not null, "venue_id" text not null, "aggregate_id" text not null, "kind" text not null, "status" text check ("status" in ('pending', 'done', 'failed')) not null default 'pending', "attempts" integer not null default 0, "available_at" timestamptz not null, "processed_at" timestamptz null, "error_code" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_outbox_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_outbox_deleted_at" ON "hall_outbox" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_payment_attempt" ("id" text not null, "cart_id" text not null, "session_id" text not null, "venue_id" text not null, "provider" text check ("provider" in ('mock', 'tap')) not null, "configuration_id" text null, "status" text check ("status" in ('created', 'pending', 'captured', 'failed', 'cancelled', 'review')) not null default 'created', "amount_fils" integer not null, "currency" text not null default 'AED', "external_id" text null, "checkout_url" text null, "command_key" text not null, "request_hash" text not null, "snapshot" jsonb not null, "captured_at" timestamptz null, "last_checked_at" timestamptz null, "version" integer not null default 1, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_payment_attempt_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_payment_attempt_deleted_at" ON "hall_payment_attempt" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_vendor_order" ("id" text not null, "master_id" text not null, "venue_id" text not null, "vendor_id" text not null, "vendor_name" text not null, "vendor_name_ar" text not null, "lines" jsonb not null, "total_fils" integer not null, "refunded_fils" integer not null default 0, "prep_minutes" integer not null, "status" text check ("status" in ('NEW', 'ACCEPTED', 'REJECTED', 'PREPARING', 'READY', 'OUT_FOR_TABLE_DELIVERY', 'COLLECTED', 'DELIVERED', 'CANCELLED')) not null default 'NEW', "accepted_at" timestamptz null, "preparing_at" timestamptz null, "ready_at" timestamptz null, "fulfilled_at" timestamptz null, "claimed_by" text null, "claimed_at" timestamptz null, "version" integer not null default 1, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_vendor_order_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_vendor_order_deleted_at" ON "hall_vendor_order" ("deleted_at") WHERE deleted_at IS NULL;`,
    );
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "hall_kitchen_ticket" cascade;`);

    this.addSql(`drop table if exists "hall_master_order" cascade;`);

    this.addSql(`drop table if exists "hall_mock_transaction" cascade;`);

    this.addSql(`drop table if exists "hall_order_audit" cascade;`);

    this.addSql(`drop table if exists "hall_order_command" cascade;`);

    this.addSql(`drop table if exists "hall_outbox" cascade;`);

    this.addSql(`drop table if exists "hall_payment_attempt" cascade;`);

    this.addSql(`drop table if exists "hall_vendor_order" cascade;`);
  }
}
