import { Migration } from "@medusajs/framework/mikro-orm/migrations";
export class Migration20260909170000 extends Migration {
  async up(): Promise<void> {
    this.addSql(
      `alter table hall_guest_cart add constraint hall_cart_session foreign key(session_id) references hall_guest_session(id);`,
    );
    this.addSql(
      `create unique index hall_active_guest_cart on hall_guest_cart(session_id,table_id) where status in ('open','locked') and deleted_at is null;`,
    );
    this.addSql(
      `create unique index hall_cart_command_replay on hall_cart_command(cart_id,command_key);`,
    );
    this.addSql(
      `alter table hall_cart_command add constraint hall_cart_command_parent foreign key(cart_id) references hall_guest_cart(id);`,
    );
    this.addSql(
      `alter table hall_guest_cart add constraint hall_cart_items_array check(jsonb_typeof(items)='array');`,
    );
    this.addSql(
      `create index hall_guest_session_expiry on hall_guest_session(expires_at);`,
    );
  }
  async down(): Promise<void> {
    this.addSql(
      `drop index hall_guest_session_expiry;alter table hall_guest_cart drop constraint hall_cart_session,drop constraint hall_cart_items_array;drop index hall_active_guest_cart;drop index hall_cart_command_replay;alter table hall_cart_command drop constraint hall_cart_command_parent;`,
    );
  }
}
