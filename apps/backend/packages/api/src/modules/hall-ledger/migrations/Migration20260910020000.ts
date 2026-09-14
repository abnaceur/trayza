import { Migration } from "@medusajs/framework/mikro-orm/migrations";
export class Migration20260910020000 extends Migration {
  async up() {
    this.addSql(
      `create table hall_privacy_action(cart_id text primary key references hall_guest_cart(id), actor_id text not null, reason text not null, executed_at timestamptz not null default now());create trigger hall_privacy_action_guard before update or delete on hall_privacy_action for each row execute function hall_order_audit_immutable();`,
    );
    this
      .addSql(`create function hall_without_notes(value jsonb) returns jsonb language plpgsql immutable as $$ declare result jsonb;begin
 if jsonb_typeof(value)='array' then select coalesce(jsonb_agg(hall_without_notes(v)),'[]'::jsonb) into result from jsonb_array_elements(value) v;return result;
 elsif jsonb_typeof(value)='object' then select coalesce(jsonb_object_agg(k,case when k='notes' then '""'::jsonb else hall_without_notes(v) end),'{}'::jsonb) into result from jsonb_each(value) as x(k,v);return result;
 end if;return value;end $$;`);
    this.addSql(
      `create function hall_privacy_eligible(cart text, days integer) returns boolean language sql stable as $$ select days>=30 and exists(select 1 from hall_guest_cart c where c.id=cart and c.expires_at<now()-make_interval(days=>days)) and not exists(select 1 from hall_payment_attempt a where a.cart_id=cart and (a.created_at>=now()-make_interval(days=>days) or a.status in ('created','pending','review') or (a.status='captured' and not exists(select 1 from hall_master_order m where m.attempt_id=a.id)))) and not exists(select 1 from hall_master_order m join hall_vendor_order v on v.master_id=m.id where m.cart_id=cart and v.status not in ('DELIVERED','COLLECTED','REJECTED','CANCELLED','REFUNDED')) and not exists(select 1 from hall_master_order m join hall_refund r on r.master_id=m.id where m.cart_id=cart and (r.status not in ('succeeded','failed') or r.updated_at>=now()-make_interval(days=>days))) and not exists(select 1 from hall_master_order m join hall_refund_request r on r.master_id=m.id where m.cart_id=cart and r.status='open') $$;`,
    );
    this
      .addSql(`create function hall_privacy_redaction_allowed(tbl text, oldrow jsonb, newrow jsonb) returns boolean language plpgsql stable as $$ declare cart text;expected jsonb;begin
 if tbl='hall_vendor_order' then select cart_id into cart from hall_master_order where id=oldrow->>'master_id';else cart=oldrow->>'cart_id';end if;
 if not hall_privacy_eligible(cart,30) or (newrow->>'version')::integer<>(oldrow->>'version')::integer+1 then return false;end if;
 expected=oldrow;
 if tbl='hall_master_order' then expected=jsonb_set(jsonb_set(expected,'{guest_details}',jsonb_build_object('name','','email','','phone','','locale',oldrow#>>'{guest_details,locale}')),'{quote}',hall_without_notes(oldrow->'quote'));
 elsif tbl='hall_payment_attempt' then expected=jsonb_set(expected,'{snapshot}',jsonb_set(jsonb_set(oldrow->'snapshot','{guest}',jsonb_build_object('name','','email','','phone','','locale',oldrow#>>'{snapshot,guest,locale}')),'{quote}',hall_without_notes(oldrow#>'{snapshot,quote}')));
 elsif tbl='hall_vendor_order' then expected=jsonb_set(expected,'{lines}',hall_without_notes(oldrow->'lines'));else return false;end if;
 return (expected-ARRAY['updated_at','version'])=(newrow-ARRAY['updated_at','version']);end $$;`);
    this.addSql(
      `create or replace function hall_order_snapshot_guard() returns trigger language plpgsql as $$ begin if TG_OP='UPDATE' and hall_privacy_redaction_allowed(TG_TABLE_NAME,to_jsonb(OLD),to_jsonb(NEW)) then return NEW;end if; if TG_OP='DELETE' then raise exception 'ORDER_SNAPSHOT_IMMUTABLE';end if; if TG_TABLE_NAME='hall_payment_attempt' then if (to_jsonb(OLD)-ARRAY['status','external_id','checkout_url','captured_at','last_checked_at','version','updated_at']) is distinct from (to_jsonb(NEW)-ARRAY['status','external_id','checkout_url','captured_at','last_checked_at','version','updated_at']) then raise exception 'ATTEMPT_SNAPSHOT_IMMUTABLE';end if; if OLD.external_id is not null and NEW.external_id is distinct from OLD.external_id then raise exception 'PAYMENT_REFERENCE_IMMUTABLE';end if;elsif TG_TABLE_NAME='hall_master_order' then if (to_jsonb(OLD)-ARRAY['status','refund_status','refunded_fils','version','updated_at']) is distinct from (to_jsonb(NEW)-ARRAY['status','refund_status','refunded_fils','version','updated_at']) then raise exception 'MASTER_SNAPSHOT_IMMUTABLE';end if;else if (to_jsonb(OLD)-ARRAY['status','prep_minutes','refunded_fils','accepted_at','preparing_at','ready_at','fulfilled_at','claimed_by','claimed_at','version','updated_at']) is distinct from (to_jsonb(NEW)-ARRAY['status','prep_minutes','refunded_fils','accepted_at','preparing_at','ready_at','fulfilled_at','claimed_by','claimed_at','version','updated_at']) then raise exception 'VENDOR_SNAPSHOT_IMMUTABLE';end if;end if;return NEW;end $$;`,
    );
  }
  async down() {
    this.addSql(
      `drop table hall_privacy_action;create or replace function hall_order_snapshot_guard() returns trigger language plpgsql as $$ begin if TG_OP='DELETE' then raise exception 'ORDER_SNAPSHOT_IMMUTABLE';end if; if TG_TABLE_NAME='hall_payment_attempt' then if (to_jsonb(OLD)-ARRAY['status','external_id','checkout_url','captured_at','last_checked_at','version','updated_at']) is distinct from (to_jsonb(NEW)-ARRAY['status','external_id','checkout_url','captured_at','last_checked_at','version','updated_at']) then raise exception 'ATTEMPT_SNAPSHOT_IMMUTABLE';end if; if OLD.external_id is not null and NEW.external_id is distinct from OLD.external_id then raise exception 'PAYMENT_REFERENCE_IMMUTABLE';end if;elsif TG_TABLE_NAME='hall_master_order' then if (to_jsonb(OLD)-ARRAY['status','refund_status','refunded_fils','version','updated_at']) is distinct from (to_jsonb(NEW)-ARRAY['status','refund_status','refunded_fils','version','updated_at']) then raise exception 'MASTER_SNAPSHOT_IMMUTABLE';end if;else if (to_jsonb(OLD)-ARRAY['status','prep_minutes','refunded_fils','accepted_at','preparing_at','ready_at','fulfilled_at','claimed_by','claimed_at','version','updated_at']) is distinct from (to_jsonb(NEW)-ARRAY['status','prep_minutes','refunded_fils','accepted_at','preparing_at','ready_at','fulfilled_at','claimed_by','claimed_at','version','updated_at']) then raise exception 'VENDOR_SNAPSHOT_IMMUTABLE';end if;end if;return NEW;end $$;drop function hall_privacy_redaction_allowed(text,jsonb,jsonb);drop function hall_privacy_eligible(text,integer);drop function hall_without_notes(jsonb);`,
    );
  }
}
