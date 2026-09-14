import {Migration} from "@medusajs/framework/mikro-orm/migrations";
export class Migration20260913150000 extends Migration {
 async up():Promise<void>{this.addSql(`create or replace function hall_bank_immutable() returns trigger language plpgsql as $$ begin
 if TG_OP='DELETE' then raise exception 'BANK_EVIDENCE_IMMUTABLE'; end if;
 if not ((OLD.status='pending' and NEW.status in ('verified','rejected')) or (OLD.status='verified' and NEW.status='rejected')) or (to_jsonb(NEW)-'status'-'reviewed_by'-'reviewed_at'-'updated_at')<>(to_jsonb(OLD)-'status'-'reviewed_by'-'reviewed_at'-'updated_at') then raise exception 'BANK_EVIDENCE_IMMUTABLE'; end if;
 return NEW; end $$;`);}
 async down():Promise<void>{this.addSql(`create or replace function hall_bank_immutable() returns trigger language plpgsql as $$ begin
 if TG_OP='DELETE' then raise exception 'BANK_EVIDENCE_IMMUTABLE'; end if;
 if OLD.status<>'pending' or NEW.status='pending' or (to_jsonb(NEW)-'status'-'reviewed_by'-'reviewed_at'-'updated_at')<>(to_jsonb(OLD)-'status'-'reviewed_by'-'reviewed_at'-'updated_at') then raise exception 'BANK_EVIDENCE_IMMUTABLE'; end if;
 return NEW; end $$;`);}
}
