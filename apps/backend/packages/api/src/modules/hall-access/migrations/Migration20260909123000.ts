import { Migration } from "@medusajs/framework/mikro-orm/migrations";
export class Migration20260909123000 extends Migration {
  async up(): Promise<void> {
    this.addSql(
      `alter table hall_vendor add constraint hall_vendor_venue_fk foreign key (venue_id) references hall_venue(id);`,
    );
    this.addSql(
      `alter table hall_vendor add constraint hall_vendor_id_venue_unique unique (id, venue_id);`,
    );
    this.addSql(
      `alter table hall_assignment add constraint hall_assignment_venue_fk foreign key (venue_id) references hall_venue(id);`,
    );
    this.addSql(
      `alter table hall_assignment add constraint hall_assignment_vendor_scope_fk foreign key (vendor_id, venue_id) references hall_vendor(id, venue_id);`,
    );
    this
      .addSql(`alter table hall_assignment add constraint hall_assignment_valid_scope check (
    (role = 'platform_admin' and venue_id is null and vendor_id is null) or
    (role in ('vendor_admin','kitchen_operator') and venue_id is not null and vendor_id is not null) or
    (role in ('venue_admin','floor_runner','support_auditor') and venue_id is not null and vendor_id is null));`);
    this.addSql(
      `alter table hall_assignment add constraint hall_auditor_expiry check (role != 'support_auditor' or expires_at is not null);`,
    );
    this.addSql(
      `create unique index hall_assignment_current_unique on hall_assignment(actor_type, actor_id, role, coalesce(venue_id,''), coalesce(vendor_id,'')) where revoked_at is null and deleted_at is null;`,
    );
    this.addSql(
      `create index hall_session_identity on hall_session(auth_identity_id) where revoked_at is null;`,
    );
    this.addSql(
      `create index hall_assignment_actor on hall_assignment(actor_type, actor_id);`,
    );
  }
  async down(): Promise<void> {
    this.addSql(
      `drop index if exists hall_assignment_actor; drop index if exists hall_session_identity; drop index if exists hall_assignment_current_unique;`,
    );
    this.addSql(
      `alter table hall_assignment drop constraint hall_auditor_expiry, drop constraint hall_assignment_valid_scope, drop constraint hall_assignment_vendor_scope_fk, drop constraint hall_assignment_venue_fk;`,
    );
    this.addSql(
      `alter table hall_vendor drop constraint hall_vendor_id_venue_unique, drop constraint hall_vendor_venue_fk;`,
    );
  }
}
