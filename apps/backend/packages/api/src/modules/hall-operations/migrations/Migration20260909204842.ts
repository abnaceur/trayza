import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20260909204842 extends Migration {
  override async up(): Promise<void> {
    this.addSql(
      `alter table if exists "hall_operational_settings" add column if not exists "alert_email" text not null default '', add column if not exists "notification_templates" jsonb not null default '{}';`,
    );
  }

  override async down(): Promise<void> {
    this.addSql(
      `alter table if exists "hall_operational_settings" drop column if exists "alert_email", drop column if exists "notification_templates";`,
    );
  }
}
