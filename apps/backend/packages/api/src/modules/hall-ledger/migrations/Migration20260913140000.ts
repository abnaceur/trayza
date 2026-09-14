import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20260913140000 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`create table if not exists "hall_bank_settlement" ("id" text not null, "venue_id" text not null, "configuration_id" text not null, "statement_ids" jsonb not null, "amount_fils" integer not null, "reference" text not null, "evidence_reference" text not null, "evidence_sha256" text not null, "paid_at" timestamptz not null, "status" text check ("status" in ('pending', 'verified', 'rejected')) not null default 'pending', "recorded_by" text not null, "reviewed_by" text null, "reviewed_at" timestamptz null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hall_bank_settlement_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_hall_bank_settlement_deleted_at" ON "hall_bank_settlement" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`alter table hall_bank_settlement add constraint hall_bank_amount check(amount_fils>0 and amount_fils<=100000000), add constraint hall_bank_independent check((status='pending' and reviewed_by is null and reviewed_at is null) or (status<>'pending' and reviewed_by is not null and reviewed_by<>recorded_by and reviewed_at is not null));
      create function hall_bank_immutable() returns trigger language plpgsql as $$ begin
        if TG_OP='DELETE' then raise exception 'BANK_EVIDENCE_IMMUTABLE'; end if;
        if OLD.status<>'pending' or NEW.status='pending' or (to_jsonb(NEW)-'status'-'reviewed_by'-'reviewed_at'-'updated_at')<>(to_jsonb(OLD)-'status'-'reviewed_by'-'reviewed_at'-'updated_at') then raise exception 'BANK_EVIDENCE_IMMUTABLE'; end if;
        return NEW; end $$;
      create trigger hall_bank_immutable before update or delete on hall_bank_settlement for each row execute function hall_bank_immutable();`);
  }

  override async down(): Promise<void> {
    this.addSql(`do $$ begin if exists(select 1 from hall_bank_settlement) then raise exception 'Cannot remove recorded bank evidence'; end if; end $$;`);
    this.addSql(`drop table if exists "hall_bank_settlement" cascade;`);
    this.addSql(`drop function if exists hall_bank_immutable();`);
  }

}
