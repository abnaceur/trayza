import { requireBillingFeature } from "../lib/billing/access";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { randomUUID, createHash } from "node:crypto";
import sharp from "sharp";
import { z } from "@medusajs/framework/zod";
import { MedusaError } from "@medusajs/framework/utils";
import {
  createStep,
  StepResponse,
  createWorkflow,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import { menuId } from "../lib/menu-schema";
import { accessDb } from "../lib/staff-session";
import { loadPrincipal, forbidden } from "../lib/staff-access";
import { canAccess } from "../modules/hall-access/policy";
import { assetDirectory } from "../lib/menu-assets";
export const uploadSchema = z
  .object({
    venue_id: menuId,
    vendor_id: menuId,
    base64: z
      .string()
      .min(12)
      .max(4200000)
      .regex(/^[A-Za-z0-9+/]+={0,2}$/),
    shape: z.enum(["square", "landscape"]),
    position: z.enum(["centre", "north", "south"]),
  })
  .strict();
type Input = {
  actorId: string;
  actorType: string;
  mfaVerified: boolean;
  data: z.infer<typeof uploadSchema>;
};
const upload = createStep(
  "hall-process-menu-image",
  async (input: Input, { container }) => {
    const parsed = uploadSchema.safeParse(input.data);
    if (!parsed.success)
      throw new MedusaError(MedusaError.Types.INVALID_DATA, "IMAGE_INVALID");
    const d = parsed.data;
    const principal = await loadPrincipal(
      container,
      input.actorType,
      input.actorId,
      input.mfaVerified,
    );
    if (
      !canAccess(principal, "menu.manage", {
        venueId: d.venue_id,
        vendorId: d.vendor_id,
      })
    )
      throw forbidden();
    const db = accessDb(container);
    if (
      !(await db("hall_vendor")
        .where({ id: d.vendor_id, venue_id: d.venue_id, active: true })
        .whereNull("deleted_at")
        .first())
    )
      throw forbidden();
    await requireBillingFeature(db, d.vendor_id, "menu");
    const source = Buffer.from(d.base64, "base64");
    const jpeg = source[0] === 0xff && source[1] === 0xd8 && source[2] === 0xff;
    const png = source
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const webp =
      source.toString("ascii", 0, 4) === "RIFF" &&
      source.toString("ascii", 8, 12) === "WEBP";
    if (source.length > 3 * 1024 * 1024 || (!jpeg && !png && !webp))
      throw new MedusaError(MedusaError.Types.INVALID_DATA, "IMAGE_INVALID");
    let bytes: Buffer, width: number, height: number;
    try {
      const pipeline = sharp(source, {
          limitInputPixels: 16000000,
          failOn: "warning",
        }),
        meta = await pipeline.metadata();
      if (
        !["jpeg", "png", "webp"].includes(meta.format || "") ||
        (meta.pages || 1) > 1
      )
        throw new Error("Unsupported image");
      const image = await pipeline
        .rotate()
        .resize({
          width: 1200,
          height: d.shape === "square" ? 1200 : 900,
          fit: "cover",
          position: d.position,
          withoutEnlargement: true,
        })
        .webp({ quality: 82 })
        .toBuffer({ resolveWithObject: true });
      bytes = image.data;
      width = image.info.width;
      height = image.info.height;
    } catch {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "UPLOAD_JPEG_PNG_WEBP_UNDER_3MB_16MP",
      );
    }
    const hash = createHash("sha256").update(bytes).digest("hex"),
      storage_key = `${randomUUID()}.webp`,
      dir = assetDirectory();
    await mkdir(dir, { recursive: true, mode: 0o750 });
    const asset = await db.transaction(async (trx) => {
      await trx.raw("select pg_advisory_xact_lock(hashtextextended(?,0))", [
        `hall-menu:${d.vendor_id}`,
      ]);
      const existing = await trx("hall_food_asset")
        .where({ vendor_id: d.vendor_id, content_hash: hash })
        .whereNull("deleted_at")
        .first();
      if (existing) return existing;
      await writeFile(path.join(dir, storage_key), bytes, {
        flag: "wx",
        mode: 0o640,
      });
      try {
        const [row] = await trx("hall_food_asset")
          .insert({
            id: `hfa_${randomUUID()}`,
            vendor_id: d.vendor_id,
            storage_key,
            content_hash: hash,
            bytes: bytes.length,
            width,
            height,
            created_by: input.actorId,
          })
          .returning("*");
        await trx("hall_operation_audit").insert({
          id: `hoa_${randomUUID()}`,
          venue_id: d.venue_id,
          actor_id: input.actorId,
          action: "menu.image.upload",
          target_id: row.id,
          reason: "Menu image upload",
          detail: JSON.stringify({
            vendor_id: d.vendor_id,
            bytes: bytes.length,
          }),
        });
        return row;
      } catch (error) {
        await unlink(path.join(dir, storage_key)).catch(() => {});
        throw error;
      }
    });
    return new StepResponse({
      id: asset.id,
      url: `/api/media/${asset.storage_key}`,
      width: asset.width,
      height: asset.height,
    });
  },
);
export const uploadMenuImage = createWorkflow(
  { name: "hall-upload-menu-image", store: false },
  function (input: Input) {
    return new WorkflowResponse(upload(input));
  },
);
