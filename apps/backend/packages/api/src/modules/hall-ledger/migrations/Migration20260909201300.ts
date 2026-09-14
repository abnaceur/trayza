import { Migration } from "@medusajs/framework/mikro-orm/migrations";
export class Migration20260909201300 extends Migration {
  async up(): Promise<void> {
    this.addSql(
      `alter table hall_vendor_contract add constraint hall_contract_scope foreign key(vendor_id,venue_id) references hall_vendor(id,venue_id);alter table hall_operational_settings add constraint hall_settings_venue foreign key(venue_id) references hall_venue(id);alter table hall_order_correction add constraint hall_correction_master foreign key(master_id,venue_id) references hall_master_order(id,venue_id);alter table hall_refund_request add constraint hall_request_vendor foreign key(vendor_order_id,venue_id,vendor_id) references hall_vendor_order(id,venue_id,vendor_id);create function hall_operational_history_immutable() returns trigger language plpgsql as $$ begin raise exception 'OPERATIONAL_HISTORY_IMMUTABLE';end $$;create trigger hall_operation_audit_guard before update or delete on hall_operation_audit for each row execute function hall_operational_history_immutable();create trigger hall_correction_guard before update or delete on hall_order_correction for each row execute function hall_operational_history_immutable();`,
    );
  }
  async down(): Promise<void> {
    this.addSql(
      `drop trigger hall_operation_audit_guard on hall_operation_audit;drop trigger hall_correction_guard on hall_order_correction;drop function hall_operational_history_immutable();alter table hall_vendor_contract drop constraint hall_contract_scope;alter table hall_operational_settings drop constraint hall_settings_venue;alter table hall_order_correction drop constraint hall_correction_master;alter table hall_refund_request drop constraint hall_request_vendor;`,
    );
  }
}
