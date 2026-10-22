import { Migration } from "@medusajs/framework/mikro-orm/migrations";
export class Migration20261014090200 extends Migration {
  override async up(): Promise<void> {
    this.addSql(`create or replace function hall_paid_master_guard() returns trigger language plpgsql as $$
      declare p hall_payment_attempt%rowtype;
      begin
        select * into p from hall_payment_attempt where id=NEW.attempt_id;
        if not found or p.cart_id is distinct from NEW.cart_id or p.venue_id is distinct from NEW.venue_id or p.session_id is distinct from NEW.session_id or p.amount_fils is distinct from NEW.amount_fils then raise exception 'CAPTURE_REQUIRED'; end if;
        if p.provider='cashier' then
          if p.status<>'pending' or NEW.payment_method<>'cashier' or NEW.payment_status<>'unpaid' or NEW.paid_at is not null or NEW.status<>'PLACED' or (p.snapshot->'quote'->>'payment_method') is distinct from 'cashier' then raise exception 'INVALID_CASHIER_ORDER'; end if;
        elsif p.status<>'captured' or NEW.payment_method<>'online' or NEW.payment_status<>'paid' or NEW.paid_at is null then raise exception 'CAPTURE_REQUIRED';
        end if;
        return NEW;
      end $$;`);
    // A separate master trigger preserves payment immutability and the existing
    // privacy-redaction path, independent of other modules' shared trigger body.
    this.addSql(`create function hall_master_payment_snapshot_guard() returns trigger language plpgsql as $$
      declare ignored text[] := ARRAY['status','refund_status','refunded_fils','version','updated_at'];
      begin
        if TG_OP='DELETE' then raise exception 'ORDER_SNAPSHOT_IMMUTABLE'; end if;
        if hall_privacy_redaction_allowed(TG_TABLE_NAME,to_jsonb(OLD),to_jsonb(NEW)) then return NEW; end if;
        if OLD.payment_method='cashier' and OLD.payment_status='unpaid' and NEW.payment_status='paid' and OLD.paid_at is null and NEW.paid_at is not null then
          if not exists(select 1 from hall_payment_attempt p where p.id=OLD.attempt_id and p.provider='cashier' and p.status='captured' and p.captured_at=NEW.paid_at and p.amount_fils=OLD.amount_fils) then raise exception 'CASHIER_COLLECTION_REQUIRED'; end if;
          ignored := ignored || ARRAY['payment_status','paid_at'];
        end if;
        if (to_jsonb(OLD)-ignored) is distinct from (to_jsonb(NEW)-ignored) then raise exception 'MASTER_SNAPSHOT_IMMUTABLE'; end if;
        return NEW;
      end $$;
      drop trigger hall_master_snapshot_guard on hall_master_order;
      create trigger hall_master_snapshot_guard before update or delete on hall_master_order for each row execute function hall_master_payment_snapshot_guard();
      alter table hall_master_order add constraint hall_master_payment_consistency check ((payment_status='paid' and paid_at is not null) or (payment_method='cashier' and payment_status='unpaid' and paid_at is null));`);
  }
  override async down(): Promise<void> { throw new Error("Retain cashier payment evidence; use a compatible rollback."); }
}
