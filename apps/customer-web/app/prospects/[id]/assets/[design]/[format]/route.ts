import { readFile, realpath } from "node:fs/promises";
import path from "node:path";
import { prospectRoot, readProspect } from "../../../../../../lib/prospect-store";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string; design: string; format: string }> }) {
  const { id, design, format } = await params;
  const types: Record<string, string> = { png: "image/png", sharing: "image/png", svg: "image/svg+xml", a6Pdf: "application/pdf", a5Pdf: "application/pdf" };
  if (!Object.hasOwn(types, format) || !["minimal-elegant", "restaurant-signature", "premium-table-display"].includes(design)) return new Response(null, { status: 404 });
  const record = await readProspect(id);
  const asset = record?.qr?.[design]?.[format];
  if (typeof asset !== "string" || !asset.startsWith(`prospects/${id}/`)) return new Response(null, { status: 404 });
  try {
    const root = await realpath(process.env.HALL_ASSET_DIR || path.resolve(prospectRoot(), "../.."));
    const file = await realpath(path.resolve(root, asset));
    if (!file.startsWith(root + path.sep)) return new Response(null, { status: 404 });
    const bytes = await readFile(file);
    return new Response(bytes, { headers: { "Content-Type": types[format], "Content-Disposition": `attachment; filename="${id}-${design}-${format}.${format.toLowerCase().includes("pdf") ? "pdf" : format === "svg" ? "svg" : "png"}"`, "Cache-Control": "no-store", "Content-Security-Policy": "default-src 'none'; sandbox" } });
  } catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return new Response(null, { status: 404 }); throw error; }
}
