import { Migration } from "@medusajs/framework/mikro-orm/migrations";
export class Migration20260909190400 extends Migration {
  async up(): Promise<void> {
    this.addSql(
      `create unique index hall_payment_config_version on hall_payment_configuration(venue_id,version);create unique index hall_payment_config_active on hall_payment_configuration(venue_id) where active;create unique index hall_payment_command_key on hall_payment_command(venue_id,command_key);create unique index hall_webhook_event on hall_payment_webhook(configuration_id,event_key);create unique index hall_refund_key on hall_refund(master_id,command_key);create unique index hall_refund_external on hall_refund(provider,coalesce(configuration_id,''),external_id) where external_id is not null;`,
    );
    this.addSql(
      `alter table hall_payment_configuration add constraint hall_config_scope unique(id,venue_id),add constraint hall_config_credentials check ((provider='mock' and mode='test' and secret_ciphertext is null and secret_reference is null) or (provider='tap' and num_nonnulls(secret_ciphertext,secret_reference)=1 and secret_fingerprint is not null)),add constraint hall_config_version check(version>0);alter table hall_payment_webhook add constraint hall_webhook_config foreign key(configuration_id,venue_id) references hall_payment_configuration(id,venue_id);alter table hall_refund add constraint hall_refund_master foreign key(master_id,venue_id) references hall_master_order(id,venue_id),add constraint hall_refund_attempt foreign key(attempt_id) references hall_payment_attempt(id),add constraint hall_refund_money check(amount_fils>0 and amount_fils<=100000000 and currency='AED');`,
    );
    this.addSql(
      `create function hall_payment_immutable() returns trigger language plpgsql as $$ begin if TG_OP='DELETE' or TG_TABLE_NAME in ('hall_payment_audit','hall_payment_command') then raise exception 'PAYMENT_RECORD_IMMUTABLE'; end if;if TG_TABLE_NAME='hall_payment_configuration' then if (to_jsonb(OLD)-ARRAY['active','checks','updated_at']) is distinct from (to_jsonb(NEW)-ARRAY['active','checks','updated_at']) then raise exception 'PAYMENT_CONFIGURATION_IMMUTABLE';end if;else if (to_jsonb(OLD)-ARRAY['status','external_id','verified_at','last_checked_at','version','updated_at']) is distinct from (to_jsonb(NEW)-ARRAY['status','external_id','verified_at','last_checked_at','version','updated_at']) or (OLD.external_id is not null and NEW.external_id is distinct from OLD.external_id) then raise exception 'REFUND_SNAPSHOT_IMMUTABLE';end if;end if;return NEW;end $$;`,
    );
    for (const t of [
      "hall_payment_audit",
      "hall_payment_command",
      "hall_payment_configuration",
      "hall_refund",
    ])
      this.addSql(
        `create trigger ${t}_guard before update or delete on ${t} for each row execute function hall_payment_immutable();`,
      );
  }
  async down(): Promise<void> {
    for (const t of [
      "hall_payment_audit",
      "hall_payment_command",
      "hall_payment_configuration",
      "hall_refund",
    ])
      this.addSql(`drop trigger ${t}_guard on ${t};`);
    this.addSql(
      `drop function hall_payment_immutable();alter table hall_refund drop constraint hall_refund_master,drop constraint hall_refund_attempt,drop constraint hall_refund_money;alter table hall_payment_webhook drop constraint hall_webhook_config;alter table hall_payment_configuration drop constraint hall_config_scope,drop constraint hall_config_credentials,drop constraint hall_config_version;drop index hall_payment_config_version;drop index hall_payment_config_active;drop index hall_payment_command_key;drop index hall_webhook_event;drop index hall_refund_key;drop index hall_refund_external;`,
    );
  }
}
