import { Migration } from "@medusajs/framework/mikro-orm/migrations";
export class Migration20260909182500 extends Migration {
  async up(): Promise<void> {
    this.addSql(`create sequence hall_order_number_seq start 1001;`);
    this.addSql(
      `create unique index hall_attempt_command_unique on hall_payment_attempt(cart_id,command_key);create unique index hall_attempt_unresolved on hall_payment_attempt(cart_id) where status in ('created','pending','captured','review');create unique index hall_attempt_provider_reference on hall_payment_attempt(provider,coalesce(configuration_id,''),external_id) where external_id is not null;`,
    );
    this.addSql(
      `alter table hall_payment_attempt add constraint hall_attempt_cart_fk foreign key(cart_id) references hall_guest_cart(id),add constraint hall_attempt_amount check(amount_fils>0 and amount_fils<=100000000 and amount_fils=trunc(amount_fils) and currency='AED');`,
    );
    this.addSql(
      `alter table hall_mock_transaction add constraint hall_mock_attempt_unique unique(attempt_id),add constraint hall_mock_external_unique unique(external_id),add constraint hall_mock_attempt_fk foreign key(attempt_id) references hall_payment_attempt(id);`,
    );
    this.addSql(
      `alter table hall_master_order add constraint hall_master_cart_unique unique(cart_id),add constraint hall_master_attempt_unique unique(attempt_id),add constraint hall_master_number_unique unique(number),add constraint hall_master_attempt_fk foreign key(attempt_id) references hall_payment_attempt(id),add constraint hall_master_scope_unique unique(id,venue_id),add constraint hall_master_money check(amount_fils>0 and amount_fils=trunc(amount_fils) and refunded_fils>=0 and refunded_fils=trunc(refunded_fils) and refunded_fils<=amount_fils);`,
    );
    this.addSql(
      `alter table hall_vendor_order add constraint hall_vendor_order_unique unique(master_id,vendor_id),add constraint hall_vendor_order_master_fk foreign key(master_id,venue_id) references hall_master_order(id,venue_id),add constraint hall_vendor_order_scope_unique unique(id,venue_id,vendor_id),add constraint hall_vendor_order_money check(total_fils>=0 and total_fils=trunc(total_fils) and refunded_fils>=0 and refunded_fils=trunc(refunded_fils) and refunded_fils<=total_fils),add constraint hall_vendor_order_lines check(jsonb_typeof(lines)='array' and jsonb_array_length(lines)>0);`,
    );
    this.addSql(
      `alter table hall_kitchen_ticket add constraint hall_ticket_unique unique(vendor_order_id),add constraint hall_ticket_scope_fk foreign key(vendor_order_id,venue_id,vendor_id) references hall_vendor_order(id,venue_id,vendor_id);`,
    );
    this.addSql(
      `create unique index hall_outbox_event_unique on hall_outbox(kind,aggregate_id);create index hall_outbox_pending on hall_outbox(available_at) where status='pending';create unique index hall_order_command_unique on hall_order_command(scope_id,command_key);create index hall_vendor_order_queue on hall_vendor_order(venue_id,vendor_id,status,created_at);`,
    );
    this.addSql(
      `create function hall_order_audit_immutable() returns trigger language plpgsql as $$ begin raise exception 'ORDER_AUDIT_IMMUTABLE'; end $$;create trigger hall_order_audit_guard before update or delete on hall_order_audit for each row execute function hall_order_audit_immutable();`,
    );
    this.addSql(
      `create function hall_paid_master_guard() returns trigger language plpgsql as $$ declare p hall_payment_attempt%rowtype;begin select * into p from hall_payment_attempt where id=NEW.attempt_id; if p.status<>'captured' or p.cart_id<>NEW.cart_id or p.venue_id<>NEW.venue_id or p.session_id<>NEW.session_id or p.amount_fils<>NEW.amount_fils then raise exception 'CAPTURE_REQUIRED'; end if;return NEW;end $$;create trigger hall_master_capture_guard before insert on hall_master_order for each row execute function hall_paid_master_guard();`,
    );
    this.addSql(
      `create function hall_order_snapshot_guard() returns trigger language plpgsql as $$ begin if TG_OP='DELETE' then raise exception 'ORDER_SNAPSHOT_IMMUTABLE';end if; if TG_TABLE_NAME='hall_payment_attempt' then if (to_jsonb(OLD)-ARRAY['status','external_id','checkout_url','captured_at','last_checked_at','version','updated_at']) is distinct from (to_jsonb(NEW)-ARRAY['status','external_id','checkout_url','captured_at','last_checked_at','version','updated_at']) then raise exception 'ATTEMPT_SNAPSHOT_IMMUTABLE';end if; if OLD.external_id is not null and NEW.external_id is distinct from OLD.external_id then raise exception 'PAYMENT_REFERENCE_IMMUTABLE';end if;elsif TG_TABLE_NAME='hall_master_order' then if (to_jsonb(OLD)-ARRAY['status','refund_status','refunded_fils','version','updated_at']) is distinct from (to_jsonb(NEW)-ARRAY['status','refund_status','refunded_fils','version','updated_at']) then raise exception 'MASTER_SNAPSHOT_IMMUTABLE';end if;else if (to_jsonb(OLD)-ARRAY['status','prep_minutes','refunded_fils','accepted_at','preparing_at','ready_at','fulfilled_at','claimed_by','claimed_at','version','updated_at']) is distinct from (to_jsonb(NEW)-ARRAY['status','prep_minutes','refunded_fils','accepted_at','preparing_at','ready_at','fulfilled_at','claimed_by','claimed_at','version','updated_at']) then raise exception 'VENDOR_SNAPSHOT_IMMUTABLE';end if;end if;return NEW;end $$;create trigger hall_attempt_snapshot_guard before update or delete on hall_payment_attempt for each row execute function hall_order_snapshot_guard();create trigger hall_master_snapshot_guard before update or delete on hall_master_order for each row execute function hall_order_snapshot_guard();create trigger hall_vendor_snapshot_guard before update or delete on hall_vendor_order for each row execute function hall_order_snapshot_guard();`,
    );
  }
  async down(): Promise<void> {
    this.addSql(
      `drop trigger hall_attempt_snapshot_guard on hall_payment_attempt;drop trigger hall_master_snapshot_guard on hall_master_order;drop trigger hall_vendor_snapshot_guard on hall_vendor_order;drop function hall_order_snapshot_guard();drop trigger hall_master_capture_guard on hall_master_order;drop function hall_paid_master_guard();drop trigger hall_order_audit_guard on hall_order_audit;drop function hall_order_audit_immutable();drop sequence hall_order_number_seq;drop index hall_attempt_command_unique;drop index hall_attempt_unresolved;drop index hall_attempt_provider_reference;drop index hall_outbox_event_unique;drop index hall_outbox_pending;drop index hall_order_command_unique;drop index hall_vendor_order_queue;alter table hall_payment_attempt drop constraint hall_attempt_cart_fk,drop constraint hall_attempt_amount;alter table hall_mock_transaction drop constraint hall_mock_attempt_unique,drop constraint hall_mock_external_unique,drop constraint hall_mock_attempt_fk;alter table hall_kitchen_ticket drop constraint hall_ticket_unique,drop constraint hall_ticket_scope_fk;alter table hall_vendor_order drop constraint hall_vendor_order_unique,drop constraint hall_vendor_order_master_fk,drop constraint hall_vendor_order_scope_unique,drop constraint hall_vendor_order_money,drop constraint hall_vendor_order_lines;alter table hall_master_order drop constraint hall_master_cart_unique,drop constraint hall_master_attempt_unique,drop constraint hall_master_number_unique,drop constraint hall_master_attempt_fk,drop constraint hall_master_scope_unique,drop constraint hall_master_money;`,
    );
  }
}
