import { Migration } from "@medusajs/framework/mikro-orm/migrations";
export class Migration20260909184100 extends Migration {
  async up(): Promise<void> {
    this.addSql(
      `create unique index hall_device_identity on hall_kitchen_device(vendor_id,device_key,actor_key);create unique index hall_tracking_hash on hall_tracking_token(token_hash);alter table hall_tracking_token add constraint hall_tracking_master foreign key(master_id) references hall_master_order(id);alter table hall_fulfillment_issue add constraint hall_fulfillment_master foreign key(master_id,venue_id) references hall_master_order(id,venue_id);create index hall_tracking_expiry on hall_tracking_token(expires_at);`,
    );
  }
  async down(): Promise<void> {
    this.addSql(
      `drop index hall_device_identity;drop index hall_tracking_hash;drop index hall_tracking_expiry;alter table hall_tracking_token drop constraint hall_tracking_master;alter table hall_fulfillment_issue drop constraint hall_fulfillment_master;`,
    );
  }
}
