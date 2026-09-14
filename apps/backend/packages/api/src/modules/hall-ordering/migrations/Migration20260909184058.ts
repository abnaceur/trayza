import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20260909184058 extends Migration {
  override async up(): Promise<void> {
    this.addSql(
      `create table if not exists "hall_fulfillment_issue" ("id" text not null, "venue_id" text not null, "master_id" text not null, "actor_key" text not null, "reason" text not null, "resolved_at" timestamptz null, "resolved_by" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_fulfillment_issue_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_fulfillment_issue_deleted_at" ON "hall_fulfillment_issue" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_kitchen_device" ("id" text not null, "venue_id" text not null, "vendor_id" text not null, "device_key" text not null, "actor_key" text not null, "label" text not null, "last_seen_at" timestamptz not null, "revoked_at" timestamptz null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_kitchen_device_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_kitchen_device_deleted_at" ON "hall_kitchen_device" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_tracking_token" ("id" text not null, "master_id" text not null, "token_hash" text not null, "expires_at" timestamptz not null, "revoked_at" timestamptz null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_tracking_token_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_tracking_token_deleted_at" ON "hall_tracking_token" ("deleted_at") WHERE deleted_at IS NULL;`,
    );
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "hall_fulfillment_issue" cascade;`);

    this.addSql(`drop table if exists "hall_kitchen_device" cascade;`);

    this.addSql(`drop table if exists "hall_tracking_token" cascade;`);
  }
}
