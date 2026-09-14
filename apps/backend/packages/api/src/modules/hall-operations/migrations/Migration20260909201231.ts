import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20260909201231 extends Migration {
  override async up(): Promise<void> {
    this.addSql(
      `alter table if exists "hall_vendor_contract" drop constraint if exists "hall_vendor_contract_vendor_id_unique";`,
    );
    this.addSql(
      `alter table if exists "hall_operational_settings" drop constraint if exists "hall_operational_settings_venue_id_unique";`,
    );
    this.addSql(
      `alter table if exists "hall_notification" drop constraint if exists "hall_notification_event_key_unique";`,
    );
    this.addSql(
      `create table if not exists "hall_notification" ("id" text not null, "venue_id" text not null, "master_id" text null, "event_key" text not null, "channel" text check ("channel" in ('email', 'sms')) not null, "payload_ciphertext" text not null, "status" text check ("status" in ('pending', 'sent', 'failed')) not null default 'pending', "attempts" integer not null default 0, "available_at" timestamptz not null, "sent_at" timestamptz null, "error_code" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_notification_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_hall_notification_event_key_unique" ON "hall_notification" ("event_key") WHERE deleted_at IS NULL;`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_notification_deleted_at" ON "hall_notification" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_operational_settings" ("id" text not null, "venue_id" text not null, "email_receipts" boolean not null default true, "sms_updates" boolean not null default false, "browser_updates" boolean not null default true, "acknowledgement_seconds" integer not null default 60, "late_seconds" integer not null default 300, "offline_seconds" integer not null default 45, "version" integer not null default 1, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_operational_settings_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_hall_operational_settings_venue_id_unique" ON "hall_operational_settings" ("venue_id") WHERE deleted_at IS NULL;`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_operational_settings_deleted_at" ON "hall_operational_settings" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_order_correction" ("id" text not null, "venue_id" text not null, "master_id" text not null, "table_id" text not null, "table_label" text not null, "table_label_ar" text not null, "actor_key" text not null, "reason" text not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_order_correction_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_order_correction_deleted_at" ON "hall_order_correction" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_refund_request" ("id" text not null, "venue_id" text not null, "vendor_id" text not null, "vendor_order_id" text not null, "master_id" text not null, "requested_by" text not null, "reason" text not null, "status" text check ("status" in ('open', 'resolved')) not null default 'open', "resolved_by" text null, "resolved_at" timestamptz null, "resolution" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_refund_request_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_refund_request_deleted_at" ON "hall_refund_request" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_vendor_contract" ("id" text not null, "venue_id" text not null, "vendor_id" text not null, "contact_email" text not null, "contract_reference" text not null default '', "position" integer not null default 0, "version" integer not null default 1, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_vendor_contract_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_hall_vendor_contract_vendor_id_unique" ON "hall_vendor_contract" ("vendor_id") WHERE deleted_at IS NULL;`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_vendor_contract_deleted_at" ON "hall_vendor_contract" ("deleted_at") WHERE deleted_at IS NULL;`,
    );
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "hall_notification" cascade;`);

    this.addSql(`drop table if exists "hall_operational_settings" cascade;`);

    this.addSql(`drop table if exists "hall_order_correction" cascade;`);

    this.addSql(`drop table if exists "hall_refund_request" cascade;`);

    this.addSql(`drop table if exists "hall_vendor_contract" cascade;`);
  }
}
