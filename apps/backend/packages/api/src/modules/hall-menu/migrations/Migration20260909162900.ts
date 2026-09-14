import { Migration } from "@medusajs/framework/mikro-orm/migrations";
export class Migration20260909162900 extends Migration {
  async up(): Promise<void> {
    this.addSql(
      `alter table hall_food_category add constraint hall_category_scope unique(id,vendor_id);`,
    );
    this.addSql(
      `alter table hall_food_item add constraint hall_food_category_scope foreign key(category_id,vendor_id) references hall_food_category(id,vendor_id);`,
    );
    this.addSql(
      `alter table hall_food_item add constraint hall_food_money check(price_fils between 0 and 1000000 and vat_bps in (0,500));`,
    );
    this.addSql(
      `alter table hall_food_item add constraint hall_food_lists check(jsonb_typeof(modifiers)='array' and jsonb_typeof(allergens)='array' and jsonb_typeof(dietary)='array');`,
    );
    this.addSql(
      `alter table hall_vendor_menu add constraint hall_menu_prep check(prep_minutes between 1 and 180 and (temporary_prep_minutes is null or temporary_prep_minutes between 1 and 180));`,
    );
    this.addSql(
      `alter table hall_vendor_menu add constraint hall_menu_fulfillment check(table_delivery or pickup);`,
    );
    this.addSql(
      `create unique index hall_vendor_asset_hash on hall_food_asset(vendor_id,content_hash) where deleted_at is null;`,
    );
  }
  async down(): Promise<void> {
    this.addSql(
      `drop index hall_vendor_asset_hash; alter table hall_vendor_menu drop constraint hall_menu_prep, drop constraint hall_menu_fulfillment; alter table hall_food_item drop constraint hall_food_category_scope, drop constraint hall_food_money, drop constraint hall_food_lists; alter table hall_food_category drop constraint hall_category_scope;`,
    );
  }
}
