import { Migration } from "@medusajs/framework/mikro-orm/migrations";
export class Migration20260909124000 extends Migration {
  async up(): Promise<void> {
    this.addSql(
      `create table hall_mfa_use(id text primary key, expires_at timestamptz not null);`,
    );
  }
  async down(): Promise<void> {
    this.addSql(`drop table hall_mfa_use;`);
  }
}
