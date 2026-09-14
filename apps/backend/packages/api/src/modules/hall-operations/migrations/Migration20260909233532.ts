import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20260909233532 extends Migration {
  override async up(): Promise<void> {
    this.addSql(
      `alter table if exists "hall_notification" drop constraint if exists "hall_notification_status_check";`,
    );

    this.addSql(
      `alter table if exists "hall_notification" add constraint "hall_notification_status_check" check("status" in ('pending', 'sent', 'failed', 'expired'));`,
    );
  }

  override async down(): Promise<void> {
    this.addSql(
      `alter table if exists "hall_notification" drop constraint if exists "hall_notification_status_check";`,
    );

    this.addSql(
      `alter table if exists "hall_notification" add constraint "hall_notification_status_check" check("status" in ('pending', 'sent', 'failed'));`,
    );
  }
}
