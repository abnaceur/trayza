import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20260909161249 extends Migration {
  override async up(): Promise<void> {
    this.addSql(
      `alter table if exists "hall_venue_profile" drop constraint if exists "hall_venue_profile_venue_id_unique";`,
    );
    this.addSql(
      `alter table if exists "hall_qr_code" drop constraint if exists "hall_qr_code_token_unique";`,
    );
    this.addSql(
      `create table if not exists "hall_command" ("id" text not null, "venue_id" text not null, "actor_id" text not null, "command_key" text not null, "request_hash" text not null, "result" jsonb not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_command_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_command_deleted_at" ON "hall_command" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_operation_audit" ("id" text not null, "venue_id" text not null, "actor_id" text not null, "action" text not null, "target_id" text not null, "reason" text not null, "detail" jsonb not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_operation_audit_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_operation_audit_deleted_at" ON "hall_operation_audit" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_qr_code" ("id" text not null, "venue_id" text not null, "table_id" text not null, "token" text not null, "revoked_at" timestamptz null, "expires_at" timestamptz null, "last_scan_at" timestamptz null, "scan_count" integer not null default 0, "created_by" text not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_qr_code_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_hall_qr_code_token_unique" ON "hall_qr_code" ("token") WHERE deleted_at IS NULL;`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_qr_code_deleted_at" ON "hall_qr_code" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_seating_zone" ("id" text not null, "venue_id" text not null, "name" text not null, "name_ar" text not null, "active" boolean not null default true, "version" integer not null default 1, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_seating_zone_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_seating_zone_deleted_at" ON "hall_seating_zone" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_table" ("id" text not null, "venue_id" text not null, "zone_id" text not null, "label" text not null, "label_ar" text not null, "active" boolean not null default true, "version" integer not null default 1, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_table_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_table_deleted_at" ON "hall_table" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_venue_profile" ("id" text not null, "venue_id" text not null, "name_ar" text not null default '', "address" text not null default '', "address_ar" text not null default '', "support_email" text not null default '', "tax_registration_number" text not null default '', "accent_color" text not null default '#97452d', "ordering_open" boolean not null default true, "closure_message" text not null default '', "table_delivery" boolean not null default true, "pickup" boolean not null default true, "hours" jsonb not null default '{}', "version" integer not null default 1, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_venue_profile_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_hall_venue_profile_venue_id_unique" ON "hall_venue_profile" ("venue_id") WHERE deleted_at IS NULL;`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_venue_profile_deleted_at" ON "hall_venue_profile" ("deleted_at") WHERE deleted_at IS NULL;`,
    );
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "hall_command" cascade;`);

    this.addSql(`drop table if exists "hall_operation_audit" cascade;`);

    this.addSql(`drop table if exists "hall_qr_code" cascade;`);

    this.addSql(`drop table if exists "hall_seating_zone" cascade;`);

    this.addSql(`drop table if exists "hall_table" cascade;`);

    this.addSql(`drop table if exists "hall_venue_profile" cascade;`);
  }
}
