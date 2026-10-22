import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261022010000 extends Migration {
  async up(): Promise<void> {
    this
      .addSql(`alter table hall_stripe_billing_configuration drop constraint hall_stripe_billing_configuration_id_check;
      alter table hall_stripe_billing_configuration add constraint hall_stripe_billing_configuration_id_check check(id in ('stripe_sandbox','stripe_live'));`);
    this.addSql(`create table hall_billing_plan (
      code text primary key, name text not null, name_ar text not null,
      description text not null default '', description_ar text not null default '',
      features jsonb not null, published boolean not null default false,
      position integer not null default 0, version integer not null default 1,
      created_at timestamptz not null default now(), updated_at timestamptz not null default now()
    );`);
    this.addSql(`create table hall_billing_price (
      id text primary key, plan_code text not null references hall_billing_plan(code),
      mode text not null check(mode in ('sandbox','live')),
      interval text not null check(interval in ('month','year')),
      amount integer not null check(amount between 100 and 100000000),
      currency text not null default 'aed' check(currency='aed'),
      features jsonb not null, current boolean not null default true,
      stripe_product_id text null, stripe_price_id text null unique,
      created_at timestamptz not null default now()
    );
    create unique index hall_billing_current_price on hall_billing_price(plan_code,mode,interval) where current;`);
    this.addSql(`create table hall_billing_account (
      id text primary key, venue_id text not null, vendor_id text not null,
      mode text not null check(mode in ('sandbox','live')), email text not null,
      stripe_customer_id text null unique, stripe_subscription_id text null unique,
      price_id text null references hall_billing_price(id),
      status text not null default 'pending', trial_started_at timestamptz null, trial_end timestamptz null,
      paid_until timestamptz null, period_end timestamptz null, past_due_since timestamptz null,
      cancel_at_period_end boolean not null default false,
      pending_price_id text null references hall_billing_price(id), stripe_schedule_id text null,
      checkout_id text null, checkout_key uuid null,
      version integer not null default 1, last_synced_at timestamptz null,
      next_sync_at timestamptz not null default now(), sync_error text null,
      created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
      unique(vendor_id,mode)
    );`);
    this.addSql(`create table hall_billing_offer (
      id text primary key, mode text not null check(mode in ('sandbox','live')),
      code text not null, title text not null, title_ar text not null,
      kind text not null check(kind in ('percent','amount')), value integer not null check(value>0),
      duration text not null check(duration in ('once','repeating','forever')), months integer null,
      plan_codes jsonb not null, starts_at timestamptz not null, ends_at timestamptz not null,
      max_redemptions integer not null, first_purchase boolean not null default false,
      active boolean not null default true, published boolean not null default false,
      stripe_coupon_id text null, stripe_promotion_id text null unique,
      created_at timestamptz not null default now(), unique(mode,code)
    );`);
    this.addSql(`create table hall_billing_command (
      id uuid primary key, mode text not null, resource text not null,
      actor_type text not null, actor_id text not null, request_hash text not null,
      payload jsonb not null, status text not null default 'pending' check(status in ('pending','review','done','failed')),
      result jsonb null, error_code text null, attempts integer not null default 0,
      next_attempt_at timestamptz not null default now(),
      created_at timestamptz not null default now(), updated_at timestamptz not null default now()
    );
    create unique index hall_billing_pending_command on hall_billing_command(resource,mode) where status in ('pending','review');`);
    this.addSql(`create table hall_billing_event (
      id text primary key, mode text not null, type text not null, payload_hash text not null,
      customer_id text null, subscription_id text null,
      status text not null default 'pending', attempts integer not null default 0,
      next_attempt_at timestamptz not null default now(), error_code text null,
      created_at timestamptz not null default now(), processed_at timestamptz null
    );
    create index hall_billing_event_pending on hall_billing_event(next_attempt_at) where status='pending';`);
    this.addSql(`create table hall_billing_invoice (
      id text primary key, account_id text not null references hall_billing_account(id),
      number text null, status text not null, amount_due integer not null, amount_paid integer not null,
      currency text not null, hosted_url text null, pdf_url text null, created_at timestamptz not null
    );`);
    this
      .addSql(`insert into hall_billing_plan(code,name,name_ar,description,description_ar,features,published,position) values
      ('menu','Menu','القائمة','A menu that feels like you.','قائمة تعكس هوية مطعمك.','["menu"]',true,0),
      ('service','Service','الخدمة','Connect your tables to your team.','اربط طاولاتك بفريق العمل.','["menu","ordering","reporting"]',true,1),
      ('groups','Food Halls & Groups','قاعات الطعام والمجموعات','Built around your operation.','حل يناسب احتياجات منشأتك.','["menu","ordering","reporting"]',true,2);`);
    for (const mode of ["sandbox", "live"]) {
      for (const [plan, monthly, annual] of [
        ["menu", 9900, 99000],
        ["service", 29900, 299000],
      ] as const) {
        for (const [interval, amount] of [
          ["month", monthly],
          ["year", annual],
        ] as const) {
          this
            .addSql(`insert into hall_billing_price(id,plan_code,mode,interval,amount,features)
            select 'hbp_${mode}_${plan}_${interval}',code,'${mode}','${interval}',${amount},features from hall_billing_plan where code='${plan}';`);
        }
      }
    }
    this
      .addSql(`alter table hall_marketing_enquiry drop constraint hall_marketing_enquiry_plan_check;
      alter table hall_marketing_enquiry add constraint hall_marketing_enquiry_plan_fk foreign key(plan) references hall_billing_plan(code);`);
  }
  async down(): Promise<void> {
    this.addSql(
      `do $$ begin if exists(select 1 from hall_billing_account) then raise exception 'BILLING_DATA_PRESENT'; end if; end $$;`,
    );
    this
      .addSql(`alter table hall_marketing_enquiry drop constraint hall_marketing_enquiry_plan_fk;
      alter table hall_marketing_enquiry add constraint hall_marketing_enquiry_plan_check check(plan in ('menu','service','groups'));`);
    this.addSql(
      `drop table hall_billing_invoice, hall_billing_event, hall_billing_command, hall_billing_offer, hall_billing_account, hall_billing_price, hall_billing_plan;`,
    );
  }
}
