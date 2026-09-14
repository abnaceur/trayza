import type { MedusaContainer } from "@medusajs/framework/types";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import { accessDb } from "../lib/staff-session";
import HallMenuService from "../modules/hall-menu/service";
import { HALL_MENU } from "../modules/hall-menu";
const jsonList = (v: unknown[]) => v as unknown as Record<string, unknown>;
export async function seedMenu(container: MedusaContainer) {
  if (process.env.NODE_ENV === "production" || !process.env.HALL_DEMO_PASSWORD)
    throw new Error("Local fixtures only");
  const db = accessDb(container),
    service = container.resolve<HallMenuService>(HALL_MENU),
    query = container.resolve(ContainerRegistrationKeys.QUERY);
  const fixtures = [
    {
      slug: "ember",
      name: "Ember Kitchen",
      ar: "مطبخ إمبر",
      cuisine: "Grill & burgers",
      cuisine_ar: "مشويات وبرغر",
      item: "Ember smash burger",
      item_ar: "برغر إمبر",
      price: 4200,
      allergens: ["gluten", "milk", "eggs"],
      dietary: ["halal"],
      prep: 18,
    },
    {
      slug: "squeeze",
      name: "Squeeze",
      ar: "سكويز",
      cuisine: "Fresh juices",
      cuisine_ar: "عصائر طازجة",
      item: "Fresh orange juice",
      item_ar: "عصير برتقال طازج",
      price: 1800,
      allergens: [],
      dietary: ["vegan", "gluten_free"],
      prep: 5,
    },
    {
      slug: "crumb",
      name: "Crumb & Cream",
      ar: "كرامب وكريم",
      cuisine: "Dessert & coffee",
      cuisine_ar: "حلويات وقهوة",
      item: "Pistachio cheesecake",
      item_ar: "تشيز كيك بالفستق",
      price: 2800,
      allergens: ["milk", "nuts", "gluten", "eggs"],
      dietary: ["vegetarian"],
      prep: 8,
    },
    {
      slug: "rice",
      name: "Rice House",
      ar: "بيت الأرز",
      cuisine: "Asian bowls",
      cuisine_ar: "أطباق آسيوية",
      item: "Miso mushroom bowl",
      item_ar: "طبق أرز بالفطر والميسو",
      price: 3800,
      allergens: ["soy", "sesame"],
      dietary: ["vegan"],
      prep: 12,
    },
  ];
  for (const f of fixtures) {
    const {
      data: [seller],
    } = await query.graph({
      entity: "seller",
      fields: ["id"],
      filters: { email: `${f.slug}@hall.example` },
    });
    if (!seller) continue;
    const vendor = await db("hall_vendor")
      .where({ seller_id: seller.id })
      .first();
    if (!vendor) continue;
    if (!(await service.listHallVendorMenus({ vendor_id: vendor.id })).length)
      await service.createHallVendorMenus({
        vendor_id: vendor.id,
        venue_id: vendor.venue_id,
        name: f.name,
        name_ar: f.ar,
        cuisine: f.cuisine,
        cuisine_ar: f.cuisine_ar,
        description: "Fictional menu for pilot training.",
        description_ar: "قائمة خيالية للتدريب على التشغيل التجريبي.",
        prep_minutes: f.prep,
        pickup_instructions: `Collect from ${f.name} counter`,
        pickup_instructions_ar: `الاستلام من ${f.ar}`,
      });
    const categoryId = `hfc_${f.slug}_signature`;
    if (!(await service.listHallFoodCategories({ id: categoryId })).length)
      await service.createHallFoodCategories({
        id: categoryId,
        vendor_id: vendor.id,
        name: "House favourites",
        name_ar: "أطباقنا المفضلة",
      });
    if (
      !(await service.listHallFoodItems({ id: `hfi_${f.slug}_signature` }))
        .length
    ) {
      const {
        data: [product],
      } = await query.graph({
        entity: "product",
        fields: ["id"],
        filters: { handle: `${f.slug}-signature` },
      });
      await service.createHallFoodItems({
        id: `hfi_${f.slug}_signature`,
        vendor_id: vendor.id,
        category_id: categoryId,
        native_product_id: product?.id || null,
        name: f.item,
        name_ar: f.item_ar,
        description:
          "Prepared fresh in the food hall. Fictional training product.",
        description_ar: "يُحضّر طازجاً في القاعة. منتج خيالي للتدريب.",
        price_fils: f.price,
        allergens: jsonList(f.allergens),
        dietary: jsonList(f.dietary),
        modifiers: jsonList([
          {
            id: "size",
            name: "Size",
            name_ar: "الحجم",
            min: 1,
            max: 1,
            options: [
              {
                id: "regular",
                name: "Regular",
                name_ar: "عادي",
                price_fils: 0,
                available: true,
              },
              {
                id: "large",
                name: "Large",
                name_ar: "كبير",
                price_fils: 600,
                available: true,
              },
            ],
          },
          ...(f.slug === "ember"
            ? [
                {
                  id: "extras",
                  name: "Make it yours",
                  name_ar: "إضافات حسب رغبتك",
                  min: 0,
                  max: 2,
                  options: [
                    {
                      id: "cheese",
                      name: "Extra cheese",
                      name_ar: "جبن إضافي",
                      price_fils: 400,
                      available: true,
                    },
                    {
                      id: "jalapeno",
                      name: "Jalapeño",
                      name_ar: "هالابينو",
                      price_fils: 200,
                      available: true,
                    },
                  ],
                },
              ]
            : []),
        ]),
      });
    }
  }
  if (!(await service.listHallFoodItems({ id: "hfi_crumb_soldout" })).length) {
    const category = await service.retrieveHallFoodCategory(
      "hfc_crumb_signature",
    );
    await service.createHallFoodItems({
      id: "hfi_crumb_soldout",
      vendor_id: category.vendor_id,
      category_id: category.id,
      name: "Chocolate cookie",
      name_ar: "كوكيز بالشوكولاتة",
      price_fils: 1200,
      available: false,
      allergens: jsonList(["gluten", "milk", "eggs"]),
      dietary: jsonList(["vegetarian"]),
    });
  }
}
