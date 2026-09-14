import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20260909122422 extends Migration {
  override async up(): Promise<void> {
    this.addSql(
      `alter table if exists "hall_vendor" drop constraint if exists "hall_vendor_seller_id_unique";`,
    );
    this.addSql(
      `create table if not exists "hall_access_audit" ("id" text not null, "actor_id" text not null, "action" text not null, "target_id" text not null, "venue_id" text null, "vendor_id" text null, "reason" text not null, "detail" jsonb not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_access_audit_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_access_audit_deleted_at" ON "hall_access_audit" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_assignment" ("id" text not null, "actor_type" text check ("actor_type" in ('user', 'member')) not null, "actor_id" text not null, "role" text check ("role" in ('platform_admin', 'venue_admin', 'vendor_admin', 'kitchen_operator', 'floor_runner', 'support_auditor')) not null, "venue_id" text null, "vendor_id" text null, "expires_at" timestamptz null, "revoked_at" timestamptz null, "version" integer not null default 1, "created_by" text not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_assignment_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_assignment_deleted_at" ON "hall_assignment" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_session" ("id" text not null, "auth_identity_id" text not null, "actor_type" text not null, "actor_id" text not null, "credential_stamp" text not null, "expires_at" timestamptz not null, "revoked_at" timestamptz null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_session_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_session_deleted_at" ON "hall_session" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_vendor" ("id" text not null, "venue_id" text not null, "seller_id" text not null, "active" boolean not null default true, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_vendor_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_hall_vendor_seller_id_unique" ON "hall_vendor" ("seller_id") WHERE deleted_at IS NULL;`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_vendor_deleted_at" ON "hall_vendor" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_venue" ("id" text not null, "name" text not null, "active" boolean not null default true, "timezone" text not null default 'Asia/Dubai', "currency" text not null default 'aed', "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_venue_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_venue_deleted_at" ON "hall_venue" ("deleted_at") WHERE deleted_at IS NULL;`,
    );
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "hall_access_audit" cascade;`);

    this.addSql(`drop table if exists "hall_assignment" cascade;`);

    this.addSql(`drop table if exists "hall_session" cascade;`);

    this.addSql(`drop table if exists "hall_vendor" cascade;`);

    this.addSql(`drop table if exists "hall_venue" cascade;`);
  }
}
