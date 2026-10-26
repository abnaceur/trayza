import { readFile, realpath } from "node:fs/promises";
import path from "node:path";
import { prospectRoot, readProspect } from "../../../../../../lib/prospect-store";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string; product: string; variant: string }> }) {
  const { id, product, variant } = await params;
  if (!/^[0-2]$/.test(variant)) return new Response(null, { status: 404 });
  const record = await readProspect(id);
  const image = record?.products.find(p=>p.id===product)?.image;
  const item = image?.status === "draft-original" ? image.variants?.[Number(variant)] : undefined;
  if (!item || item.format !== "webp" || !/^prospects\/original-display\/[a-f0-9]{64}\/(320|640|1024)\.webp$/.test(item.asset)) return new Response(null, { status: 404 });
  try {
    const root = await realpath(process.env.HALL_ASSET_DIR || path.resolve(prospectRoot(), "../.."));
    const file = await realpath(path.resolve(root, item.asset));
    if (!file.startsWith(root + path.sep)) return new Response(null, { status: 404 });
    return new Response(await readFile(file), { headers: { "Content-Type": "image/webp", "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" } });
  } catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return new Response(null, { status: 404 }); throw error; }
}
