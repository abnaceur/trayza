import { Migration } from "@medusajs/framework/mikro-orm/migrations";
export class Migration20260911030000 extends Migration {
  async up(): Promise<void> {
    this.addSql(`create table hall_menu_review (
      id text primary key, venue_id text not null, vendor_id text not null unique,
      status text not null default 'draft' check (status in ('draft','submitted','approved','rejected')),
      version integer not null default 1, content_hash text not null,
      checklist jsonb not null default '{}', evidence_reference text not null default '',
      submitted_by text not null, reviewed_by text, review_note text not null default '',
      created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
    );`);
  }
  async down(): Promise<void> { this.addSql("drop table hall_menu_review;"); }
}
