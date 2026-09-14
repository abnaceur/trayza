import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20260913130000 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "hall_payment_policy" drop constraint if exists "hall_payment_policy_venue_id_unique";`);
    this.addSql(`create table if not exists "hall_payment_policy" ("id" text not null, "venue_id" text not null, "allowed_providers" jsonb not null, "default_provider" text not null, "vendor_setup_enabled" boolean not null default false, "version" integer not null default 1, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_payment_policy_pkey" primary key ("id"));`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_hall_payment_policy_venue_id_unique" ON "hall_payment_policy" ("venue_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_hall_payment_policy_deleted_at" ON "hall_payment_policy" ("deleted_at") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`do $$ begin if exists(select 1 from hall_payment_policy) then raise exception 'Cannot remove configured mall payment policies'; end if; end $$;`);
    this.addSql(`drop table if exists "hall_payment_policy" cascade;`);
  }

}
