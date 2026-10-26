import { readFile, writeFile, mkdir, copyFile, rename } from "node:fs/promises";
import { resolve, relative, isAbsolute, join } from "node:path";
import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";
import { imagePlan, presentationReadiness, validateProspect } from "./lib/prospect-presentation.mjs";

// Import a completed reference-guided edit; this command never generates food.
const [recordFile, productId, generatedFile, receiptFile] = process.argv.slice(2);
if (!receiptFile) throw new Error("Usage: node scripts/import-prospect-image.mjs record.json product-id generated-image generation-receipt.json");
const root = process.env.HALL_ASSET_DIR;
if (!root || !isAbsolute(root)) throw new Error("Absolute HALL_ASSET_DIR required");
const record = validateProspect(JSON.parse(await readFile(recordFile, "utf8")));
if (record.demo !== true) throw new Error("Demonstration record required");
const job = imagePlan(record).find((item) => item.productId === productId);
if (job?.status !== "ready-for-reference-edit") throw new Error(`Reference not eligible: ${job?.reason || "unknown product"}`);
const referencePath = resolve(root, job.reference.asset);
const referenceRelative = relative(root, referencePath);
if (referenceRelative.startsWith("..") || isAbsolute(referenceRelative)) throw new Error("Reference must be in Trayza storage");
const sha = (buffer) => createHash("sha256").update(buffer).digest("hex");
const referenceSha256 = sha(await readFile(referencePath));
const receipt = JSON.parse(await readFile(receiptFile, "utf8"));
const generated = await readFile(generatedFile);
if (receipt.mode !== "reference-edit" || receipt.productId !== productId || receipt.referenceSha256 !== referenceSha256 ||
    receipt.outputSha256 !== sha(generated) || !receipt.tool || !receipt.prompt || !receipt.generatedAt)
  throw new Error("Generation receipt must identify the product, tool, prompt, timestamp and exact input/output hashes");
const metadata = await sharp(generated).metadata();
if (!metadata.width || metadata.width !== metadata.height || (metadata.pages || 1) !== 1)
  throw new Error("A single square generated image is required; regenerate framing without cropping food");
const run = `prospects/${record.id}/images/${randomUUID()}`;
const directory = join(root, run);
await mkdir(directory, { recursive: true });
await copyFile(generatedFile, join(directory, "master"));
await writeFile(join(directory, "generation.json"), JSON.stringify(receipt, null, 2));
const variants = [];
for (const width of [320, 640, 1024, 2048].filter((size) => size <= metadata.width)) {
  for (const format of ["webp", "avif"]) {
    const asset = `${run}/${width}.${format}`;
    await sharp(generated).rotate().resize(width, width, { fit: "inside", withoutEnlargement: true })[format]({ quality: 85 }).toFile(join(root, asset));
    variants.push({ asset, width, format });
  }
}
if (!variants.length) throw new Error("Generated image is too small for mobile display");
const product = record.products.find((item) => item.id === productId);
product.image = { reference: { ...job.reference, sha256: referenceSha256 }, status: "draft", aiGenerated: true,
  masterAsset: `${run}/master`, masterWidth: metadata.width, masterHeight: metadata.height,
  masterSha256: sha(generated), generationReceiptAsset: `${run}/generation.json`, variants,
  qualityFlags: metadata.width < 2048 ? ["below-preferred-2048-master"] : [],
  fidelityReview: null, restaurantAuthorization: null };
record.readiness = presentationReadiness(record);
const temp = `${recordFile}.${randomUUID()}.tmp`;
await writeFile(temp, `${JSON.stringify(record, null, 2)}\n`, { mode: 0o600 });
await rename(temp, recordFile);
console.log(JSON.stringify({ productId, status: "draft", ...record.readiness }, null, 2));
