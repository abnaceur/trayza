import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20260909123059 extends Migration {
  override async up(): Promise<void> {
    this.addSql(
      `alter table if exists "hall_access_token" drop constraint if exists "hall_access_token_token_hash_unique";`,
    );
    this.addSql(
      `create table if not exists "hall_access_mail" ("id" text not null, "token_id" text not null, "encrypted_payload" text null, "status" text check ("status" in ('pending', 'sent', 'failed', 'expired')) not null default 'pending', "attempts" integer not null default 0, "next_attempt_at" timestamptz not null, "sent_at" timestamptz null, "last_error" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_access_mail_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_access_mail_deleted_at" ON "hall_access_mail" ("deleted_at") WHERE deleted_at IS NULL;`,
    );

    this.addSql(
      `create table if not exists "hall_access_token" ("id" text not null, "kind" text check ("kind" in ('invite', 'reset')) not null, "token_hash" text not null, "email" text not null, "actor_type" text not null default 'user', "auth_identity_id" text null, "credential_stamp" text null, "role" text null, "venue_id" text null, "vendor_id" text null, "assignment_expires_at" timestamptz null, "expires_at" timestamptz not null, "used_at" timestamptz null, "created_by" text not null, "creator_type" text not null, "creator_mfa" boolean not null default false, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_access_token_pkey" primary key ("id"));`,
    );
    this.addSql(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_hall_access_token_token_hash_unique" ON "hall_access_token" ("token_hash") WHERE deleted_at IS NULL;`,
    );
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_hall_access_token_deleted_at" ON "hall_access_token" ("deleted_at") WHERE deleted_at IS NULL;`,
    );
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "hall_access_mail" cascade;`);

    this.addSql(`drop table if exists "hall_access_token" cascade;`);
  }
}
