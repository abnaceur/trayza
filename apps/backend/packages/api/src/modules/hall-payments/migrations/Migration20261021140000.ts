import { Migration } from "@medusajs/framework/mikro-orm/migrations";

// Private operational tables: never expose credentials through generated CRUD.
export class Migration20261021140000 extends Migration {
  async up(): Promise<void> {
    this.addSql(`create table hall_stripe_billing_configuration (
      id text primary key check (id = 'stripe_sandbox'),
      version integer not null check (version > 0),
      key_id text not null default '',
      secret_ciphertext text null,
      secret_fingerprint text null,
      webhook_ciphertext text null,
      webhook_fingerprint text null,
      updated_at timestamptz not null default now(),
      check ((secret_ciphertext is null) = (secret_fingerprint is null)),
      check ((webhook_ciphertext is null) = (webhook_fingerprint is null))
    );`);
    this.addSql(`create table hall_stripe_billing_command (
      id uuid primary key,
      actor_key text not null,
      request_hash text not null,
      action text not null check (action in ('save', 'clear')),
      reason text not null,
      version integer not null,
      metadata jsonb not null,
      created_at timestamptz not null default now()
    );`);
  }
  async down(): Promise<void> {
    this.addSql("drop table hall_stripe_billing_command;");
    this.addSql("drop table hall_stripe_billing_configuration;");
  }
}
