import { readFile, writeFile, mkdir, rename } from "node:fs/promises";
import { resolve, join, relative, isAbsolute } from "node:path";
import { createRequire } from "node:module";
import { createHash, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { designs, imagePlan, presentationFingerprint, presentationReadiness, validateProspect } from "./lib/prospect-presentation.mjs";

const escape = (text) => String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]);
const require = createRequire(resolve("apps/backend/package.json"));
const assetPath = (root, asset) => {
  const path = resolve(root, asset);
  const rel = relative(root, path);
  if (rel.startsWith("..") || isAbsolute(rel)) throw new Error("Asset must remain inside Trayza media storage");
  return path;
};
function darkColor(color) {
  const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255)
    .map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 1.05 / (rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722 + 0.05) >= 4.5;
}
function artwork(record, design, qr, logo) {
  const { primary, secondary, background, font } = record.brand;
  const signature = design === "restaurant-signature";
  const premium = design === "premium-table-display";
  const ink = darkColor(primary) ? primary : "#17221e";
  // QR has its own white field, four-module quiet zone and no logo overlay.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1692" viewBox="0 0 1200 1692">
    <rect width="1200" height="1692" fill="${background}"/>
    <rect x="40" y="40" width="1120" height="1612" rx="${premium ? 12 : 44}" fill="white" stroke="${primary}" stroke-width="${premium ? 12 : 3}"/>
    ${signature ? `<path d="M40 40H1160V260H40Z" fill="${primary}"/>` : ""}
    <path d="M160 1450H1040" stroke="${secondary}" stroke-width="${premium ? 12 : 4}"/>
    ${logo ? `<image x="480" y="80" width="240" height="160" href="${logo}"/>` : ""}
    <g font-family="${font}" text-anchor="middle" fill="${ink}">
      <text x="600" y="370" font-size="${record.name.length > 28 ? 38 : 54}">${escape(record.name)}</text>
      <text x="600" y="450" font-size="26" letter-spacing="4">${premium ? "YOUR TABLE. YOUR MENU." : signature ? "A TASTE OF OUR RESTAURANT" : "EXPLORE OUR MENU"}</text>
      <svg x="200" y="520" width="800" height="800" viewBox="0 0 600 600">${qr}</svg>
      <text x="600" y="1380" font-size="36">Scan to explore</text>
      <text x="600" y="1520" font-size="23">Demonstration · Pending restaurant approval</text>
      <text x="600" y="1580" font-size="22">Powered by Trayza</text>
    </g></svg>`;
}

export async function prepareProspect(recordPath, root, { qr = false } = {}) {
  if (!root || !isAbsolute(root)) throw new Error("Set HALL_ASSET_DIR to the absolute existing Trayza media directory");
  const record = validateProspect(JSON.parse(await readFile(recordPath, "utf8")));
  if (record.demo !== true) throw new Error("Only explicitly labelled demonstration records can be prepared");
  const run = `prospects/${record.id}/${randomUUID()}`;
  const directory = assetPath(root, run);
  await mkdir(directory, { recursive: true });
  const jobs = imagePlan(record);
  for (const job of jobs) {
    if (job.status !== "ready-for-reference-edit") continue;
    try {
      const original = await readFile(assetPath(root, job.reference.asset));
      job.referenceSha256 = createHash("sha256").update(original).digest("hex");
    } catch {
      job.status = "pending";
      job.reason = "reference-asset-unavailable";
      delete job.prompt;
    }
  }
  await writeFile(join(directory, "image-jobs.json"), JSON.stringify(jobs, null, 2));
  record.imagePlanAsset = `${run}/image-jobs.json`;
  if (qr) {
    const QRCode = require("qrcode");
    const sharp = (await import("sharp")).default;
    const { chromium } = await import("@playwright/test");
    let logo;
    if (record.brand.logoAsset) {
      if (!record.brand.logoRightsEvidence) throw new Error("Logo usage authorization evidence required");
      const data = await sharp(assetPath(root, record.brand.logoAsset)).resize(480, 320, { fit: "inside" }).png().toBuffer();
      logo = `data:image/png;base64,${data.toString("base64")}`;
    }
    const code = await QRCode.toString(record.previewUrl, { type: "svg", width: 600, margin: 4,
      errorCorrectionLevel: "H", color: { dark: darkColor(record.brand.primary) ? record.brand.primary : "#17221e", light: "#ffffff" } });
    const browser = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), args: ["--no-sandbox"] });
    try {
      const page = await browser.newPage();
      record.qr = {};
      for (const design of designs) {
        const svg = artwork(record, design, code, logo);
        const base = join(directory, design);
        await writeFile(`${base}.svg`, svg);
        await sharp(Buffer.from(svg)).resize(2400, 3384).png().toFile(`${base}.png`);
        await sharp(Buffer.from(svg)).resize(1200, 1692).png().toFile(`${base}-sharing.png`);
        const decode = (path) => {
          const result = execFileSync("zbarimg", ["--quiet", "--raw", path], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
          if (result !== record.previewUrl) throw new Error(`QR destination mismatch: ${design}`);
        };
        decode(`${base}.png`);
        decode(`${base}-sharing.png`);
        for (const format of ["A6", "A5"]) {
          await page.setContent(`<html><head><style>@page{size:${format};margin:0}html,body{margin:0;width:100%;height:100%}img{width:100%;height:100%;object-fit:contain}</style></head><body><img src="data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}"></body></html>`);
          await page.locator("img").evaluate((img) => img.decode());
          const pdf = `${base}-${format}.pdf`;
          await page.pdf({ path: pdf, format, printBackground: true, preferCSSPageSize: true });
          execFileSync("pdftoppm", ["-f", "1", "-singlefile", "-r", "150", "-png", pdf, `${base}-${format}-scan`], { stdio: "pipe" });
          decode(`${base}-${format}-scan.png`);
        }
        record.qr[design] = { svg: `${run}/${design}.svg`, png: `${run}/${design}.png`,
          sharing: `${run}/${design}-sharing.png`, a6Pdf: `${run}/${design}-A6.pdf`, a5Pdf: `${run}/${design}-A5.pdf`,
          decodedUrl: record.previewUrl, verified: true, verifiedAt: new Date().toISOString(),
          fingerprint: presentationFingerprint(record) };
      }
    } finally { await browser.close(); }
  }
  record.readiness = presentationReadiness(record);
  const temp = `${recordPath}.${randomUUID()}.tmp`;
  await writeFile(temp, `${JSON.stringify(record, null, 2)}\n`, { mode: 0o600 });
  await rename(temp, recordPath);
  return record.readiness;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (!process.argv[2]) throw new Error("Usage: node scripts/prepare-prospect.mjs record.json [--qr]");
  console.log(JSON.stringify(await prepareProspect(resolve(process.argv[2]), process.env.HALL_ASSET_DIR, { qr: process.argv.includes("--qr") }), null, 2));
}
