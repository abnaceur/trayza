import { Migration } from "@medusajs/framework/mikro-orm/migrations";
export class Migration20260909123500 extends Migration {
  async up(): Promise<void> {
    this.addSql(
      `create table hall_auth_limit(id text primary key, attempts integer not null, expires_at timestamptz not null);`,
    );
    this.addSql(
      `create index hall_auth_limit_expiry on hall_auth_limit(expires_at);`,
    );
  }
  async down(): Promise<void> {
    this.addSql(`drop table hall_auth_limit;`);
  }
}
