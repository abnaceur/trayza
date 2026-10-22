export type Modifier = {
  id: string;
  name: string;
  name_ar: string;
  min: number;
  max: number;
  options: {
    id: string;
    name: string;
    name_ar: string;
    price_fils: number;
    available: boolean;
  }[];
};
export type FoodItem = {
  id?: string;
  version?: number;
  category_id: string;
  name: string;
  name_ar: string;
  description: string;
  description_ar: string;
  price_fils: number;
  vat_bps: 0 | 500;
  price_includes_vat: boolean;
  image_id: string | null;
  modifiers: Modifier[];
  allergens: string[];
  dietary: string[];
  available: boolean;
  active: boolean;
  position: number;
};
export const allergenLabels: Record<string, [string, string]> = {
  gluten: ["Gluten", "الغلوتين"],
  milk: ["Milk", "الحليب"],
  eggs: ["Eggs", "البيض"],
  fish: ["Fish", "السمك"],
  crustaceans: ["Crustaceans", "القشريات"],
  molluscs: ["Molluscs", "الرخويات"],
  peanuts: ["Peanuts", "الفول السوداني"],
  nuts: ["Tree nuts", "المكسرات"],
  soy: ["Soy", "الصويا"],
  sesame: ["Sesame", "السمسم"],
  celery: ["Celery", "الكرفس"],
  mustard: ["Mustard", "الخردل"],
  lupin: ["Lupin", "الترمس"],
  sulphites: ["Sulphites", "الكبريتيت"],
};
export const dietaryLabels: Record<string, [string, string]> = {
  vegetarian: ["Vegetarian", "نباتي"],
  vegan: ["Vegan", "نباتي بالكامل"],
  halal: ["Halal", "حلال"],
  gluten_free: ["Gluten free", "خالٍ من الغلوتين"],
  dairy_free: ["Dairy free", "خالٍ من الألبان"],
};
export const fils = (s: string) => {
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(s)) throw new Error("PRICE");
  const [a, b = ""] = s.split(".");
  return Number(a) * 100 + Number(b.padEnd(2, "0"));
};
export const priceInput = (n: number) =>
  `${Math.floor(n / 100)}.${String(n % 100).padStart(2, "0")}`;
export async function staffCall(
  operation: string,
  body: Record<string, unknown> = {},
) {
  const r = await fetch(`/api/staff/${operation}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok)
    throw new Error(
      data.code === "SUBSCRIPTION_FEATURE_REQUIRED"
        ? data.code
        : String(r.status),
    );
  return data;
}

export const nameFor = (
  value: { name: string; name_ar?: unknown },
  ar: boolean,
) =>
  ar && typeof value.name_ar === "string" && value.name_ar
    ? value.name_ar
    : value.name;
