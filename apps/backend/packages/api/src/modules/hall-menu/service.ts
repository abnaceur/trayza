import { MedusaService } from "@medusajs/framework/utils";
import HallVendorMenu from "./models/vendor-menu";
import HallFoodCategory from "./models/food-category";
import HallFoodItem from "./models/food-item";
import HallFoodAsset from "./models/food-asset";
import HallMenuReview from "./models/menu-review";
import HallMenuImport from "./models/menu-import";
export default class HallMenuService extends MedusaService({
  HallVendorMenu,
  HallFoodCategory,
  HallFoodItem,
  HallFoodAsset,
  HallMenuReview,
  HallMenuImport,
}) {}
