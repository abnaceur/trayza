import "server-only";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

export type Prospect = {
  id: string; name: string; demo: true; previewUrl: string; location: string; cuisine: string;
  brand: { primary: string; secondary: string; background: string; font: string; status?: string };
  products: { id: string; name: string; category: string; description?: string; priceNote?: string; optionsRequireReview?: boolean; priceOptions?: { name: string; priceFils: number }[]; priceFils: number | null; sourceUrl: string; image?: { status: string; reason?: string; variants?: {asset: string; width: number; height: number; format: string}[] } }[];
  menu: { sourceUrl: string; coverage: string; sourceKind?: string; notes?: string; importedAt?: string };
  contacts: { kind: string; value: string; sourceUrl: string }[];
  readiness?: { presentationReady: boolean; blockers: string[] };
  qr?: Record<string, Record<string, string | boolean>>;
};
export function prospectRoot() {
  // This directory must be explicitly mounted in a deployed web container.
  return process.env.HALL_PROSPECT_DIR || path.resolve(process.cwd(), "../../apps/backend/packages/api/private/hall-assets/prospects/records");
}
export async function readProspect(id: string): Promise<Prospect | null> {
  if (!/^[a-z0-9][a-z0-9_-]{0,79}$/.test(id)) return null;
  try {
    const value = JSON.parse(await readFile(path.join(prospectRoot(), `${id}.json`), "utf8"));
    if (value.id !== id || value.demo !== true || !Array.isArray(value.products)) return null;
    return value as Prospect;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}
export async function listProspects() {
  let files: string[];
  try { files = await readdir(prospectRoot()); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return []; throw error; }
  const records = await Promise.all(files.filter((f) => f.endsWith(".json")).map((f) => readProspect(f.slice(0, -5))));
  return records.filter((r): r is Prospect => r !== null).sort((a, b) => a.name.localeCompare(b.name));
}
