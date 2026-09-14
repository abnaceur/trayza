import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20260909165942 extends Migration {
  override async up(): Promise<void> {
    this.addSql(
      `alter table if exists "hall_guest_session" drop constraint if exists "hall_guest_session_token_hash_unique";`,
    );
    this.addSql(
      `create table if not exists "hall_cart_command" ("id" text not null, "cart_id" text not null, "command_key" text not null, "request_hash" text not null, "result" jsonb not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_cart_command_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_cart_command_deleted_at" ON "hall_cart_command" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_guest_cart" ("id" text not null, "session_id" text not null, "venue_id" text not null, "table_id" text not null, "qr_id" text not null, "status" text check ("status" in ('open', 'locked', 'converted', 'expired')) not null default 'open', "items" jsonb not null default '[]', "quote" jsonb not null default '{}', "fulfillment" text check ("fulfillment" in ('table_delivery', 'pickup')) not null default 'table_delivery', "guest_name" text not null default '', "phone" text not null default '', "receipt_email" text not null default '', "locale" text check ("locale" in ('en', 'ar')) not null default 'en', "terms_accepted_at" timestamptz null, "terms_version" text null, "expires_at" timestamptz not null, "scanned_at" timestamptz not null, "version" integer not null default 1, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_guest_cart_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_guest_cart_deleted_at" ON "hall_guest_cart" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_guest_session" ("id" text not null, "token_hash" text not null, "expires_at" timestamptz not null, "last_seen_at" timestamptz not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_guest_session_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_hall_guest_session_token_hash_unique" ON "hall_guest_session" ("token_hash") WHERE deleted_at IS NULL;`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_guest_session_deleted_at" ON "hall_guest_session" ("deleted_at") WHERE deleted_at IS NULL;`,
    );
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "hall_cart_command" cascade;`);

    this.addSql(`drop table if exists "hall_guest_cart" cascade;`);

    this.addSql(`drop table if exists "hall_guest_session" cascade;`);
  }
}
