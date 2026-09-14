import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { assetDirectory } from "../../../../lib/menu-assets";
import { accessDb } from "../../../../lib/staff-session";
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const key = req.params.key;
  if (
    !/^[a-f0-9-]{36}\.webp$/.test(key) ||
    !(await accessDb(req.scope)("hall_food_asset")
      .where({ storage_key: key })
      .whereNull("deleted_at")
      .first())
  ) {
    res.status(404).end();
    return;
  }
  try {
    const bytes = await readFile(path.join(assetDirectory(), key));
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.type("image/webp").send(bytes);
  } catch {
    res.status(404).end();
  }
}
