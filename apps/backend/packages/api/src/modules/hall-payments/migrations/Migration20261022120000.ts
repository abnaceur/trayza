import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261022120000 extends Migration {
  async up(): Promise<void> {
    this.addSql(`create table hall_subscription_signup (
      id uuid primary key, email text not null unique, request_hash text not null,
      mode text not null check (mode in ('sandbox','live')),
      identity_id text null, seller_id text null, member_id text null,
      venue_id text not null unique, vendor_id text not null unique,
      status text not null default 'pending' check (status in ('pending','ready')),
      created_at timestamptz not null default now(), updated_at timestamptz not null default now()
    );`);
  }
  async down(): Promise<void> {
    this.addSql(`do $$ begin if exists(select 1 from hall_subscription_signup) then raise exception 'SIGNUP_DATA_PRESENT'; end if; end $$;`);
    this.addSql(`drop table hall_subscription_signup;`);
  }
}
