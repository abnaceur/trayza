import type { ExecArgs } from "@medusajs/framework/types";
import { accessDb } from "../lib/staff-session";
export default async function seedLoad({ container }: ExecArgs) {
  const u = new URL(process.env.DATABASE_URL!);
  if (
    process.env.NODE_ENV === "production" ||
    !["localhost", "127.0.0.1"].includes(u.hostname) ||
    u.port !== "25432"
  )
    throw new Error(
      "Load fixtures are restricted to the isolated local database",
    );
  const db = accessDb(container),
    sources = await db("hall_food_item").whereIn("id", [
      "hfi_ember_signature",
      "hfi_squeeze_signature",
      "hfi_crumb_signature",
      "hfi_rice_signature",
    ]);
  if (sources.length !== 4) throw new Error("Seed the fictional venue first");
  const count = Number(
    (await db("hall_food_item").where({ active: true }).count("* as n").first())
      ?.n || 0,
  );
  for (let i = 0; i < Math.max(0, 500 - count); i++) {
    const s = sources[i % 4];
    await db("hall_food_item")
      .insert({
        ...s,
        id: `hfi_load_${i}`,
        native_product_id: null,
        name: `Load rehearsal dish ${i + 1}`,
        name_ar: `طبق اختبار ${i + 1}`,
        description: "Fictional load-test catalog item",
        description_ar: "صنف خيالي لاختبار الحمل",
        modifiers: JSON.stringify(s.modifiers),
        allergens: JSON.stringify(s.allergens),
        dietary: JSON.stringify(s.dietary),
        available: true,
        active: true,
        position: 1000 + i,
      })
      .onConflict("id")
      .ignore();
  }
  process.stdout.write(
    JSON.stringify({
      event: "load.catalog_prepared",
      active_items: Number(
        (
          await db("hall_food_item")
            .where({ active: true })
            .count("* as n")
            .first()
        )?.n || 0,
      ),
    }) + "\n",
  );
}
