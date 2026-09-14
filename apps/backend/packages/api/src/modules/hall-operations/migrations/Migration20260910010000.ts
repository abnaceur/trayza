import { Migration } from "@medusajs/framework/mikro-orm/migrations";
export class Migration20260910010000 extends Migration {
  override async up() {
    this.addSql(
      `create table if not exists hall_worker_health (name text primary key, last_started_at timestamptz not null, last_succeeded_at timestamptz null, last_failed_at timestamptz null, duration_ms integer null, failures integer not null default 0);`,
    );
  }
  override async down() {
    this.addSql(`drop table if exists hall_worker_health;`);
  }
}
