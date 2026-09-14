import { Migration } from "@medusajs/framework/mikro-orm/migrations";
export class Migration20260909161300 extends Migration {
  async up(): Promise<void> {
    this.addSql(
      `create unique index hall_command_replay on hall_command(venue_id, actor_id, command_key);`,
    );
    this.addSql(
      `create unique index hall_zone_name on hall_seating_zone(venue_id, name) where deleted_at is null;`,
    );
    this.addSql(
      `create unique index hall_table_label on hall_table(venue_id, label) where deleted_at is null;`,
    );
    this.addSql(
      `alter table hall_seating_zone add constraint hall_zone_scope unique(id, venue_id);`,
    );
    this.addSql(
      `alter table hall_table add constraint hall_table_zone_scope foreign key(zone_id, venue_id) references hall_seating_zone(id, venue_id);`,
    );
    this.addSql(
      `alter table hall_table add constraint hall_table_scope unique(id, venue_id);`,
    );
    this.addSql(
      `alter table hall_qr_code add constraint hall_qr_table_scope foreign key(table_id, venue_id) references hall_table(id, venue_id);`,
    );
    this.addSql(
      `create unique index hall_table_current_qr on hall_qr_code(table_id) where revoked_at is null and deleted_at is null;`,
    );
    this.addSql(
      `alter table hall_qr_code add constraint hall_qr_token_format check(token ~ '^[A-Za-z0-9_-]{43}$');`,
    );
  }
  async down(): Promise<void> {
    this.addSql(
      `drop index hall_command_replay; drop index hall_zone_name; drop index hall_table_label; drop index hall_table_current_qr;`,
    );
    this.addSql(
      `alter table hall_qr_code drop constraint hall_qr_table_scope, drop constraint hall_qr_token_format;`,
    );
    this.addSql(
      `alter table hall_table drop constraint hall_table_zone_scope, drop constraint hall_table_scope;`,
    );
    this.addSql(
      `alter table hall_seating_zone drop constraint hall_zone_scope;`,
    );
  }
}
