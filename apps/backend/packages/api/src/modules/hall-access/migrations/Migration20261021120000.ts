import { Migration } from "@medusajs/framework/mikro-orm/migrations";

// Operational intake table, like hall_auth_limit; deliberately not exposed by generated CRUD.
export class Migration20261021120000 extends Migration {
  async up(): Promise<void> {
    this.addSql(`create table hall_marketing_enquiry (
      id text primary key,
      request_key uuid not null unique,
      request_hash text not null,
      name text not null,
      email text not null,
      restaurant text not null,
      phone text not null default '',
      locations integer not null check (locations between 1 and 1000),
      plan text not null check (plan in ('menu','service','groups')),
      billing text not null check (billing in ('monthly','annual')),
      language text not null check (language in ('en','ar')),
      message text not null default '',
      consent_version text not null,
      created_at timestamptz not null default now()
    );`);
    this.addSql(
      `create index hall_marketing_enquiry_created on hall_marketing_enquiry(created_at, id);`,
    );
  }
  async down(): Promise<void> {
    this.addSql(`drop table hall_marketing_enquiry;`);
  }
}
