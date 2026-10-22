import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { createRequire } from "node:module";
const require = createRequire(resolve("apps/backend/package.json"));
const QRCode = require("qrcode");
const origin = new URL(
  process.argv.slice(2).find((arg) => !arg.startsWith("--")) ||
    process.env.HALL_WEB_ORIGIN ||
    "http://127.0.0.1:3100",
);
if (
  !["http:", "https:"].includes(origin.protocol) ||
  origin.username ||
  origin.password ||
  origin.search ||
  origin.hash ||
  origin.pathname !== "/"
)
  throw new Error(
    "Supply the public platform origin, for example https://ordering.example.com",
  );
const source = JSON.parse(
  await readFile(process.env.HALL_QR_SOURCE || ".hall-secrets/eat-and-drink-tables.json", "utf8"),
);
if (
  source.venueId !== "hall_eat_and_drink" ||
  source.tables.length !== 12 ||
  new Set(source.tables.map((table) => table.token)).size !== 12
)
  throw new Error("Expected twelve distinct Eat & Drink QR tables");
const directory = resolve(process.env.HALL_QR_OUTPUT || ".hall-secrets/eat-and-drink-qr");
await mkdir(directory, { recursive: true, mode: 0o700 });
const local = ["127.0.0.1", "localhost"].includes(origin.hostname);
if (!local && source.origin !== origin.origin)
  throw new Error("Public QR export requires tokens imported from this production origin.");
const cards = [];
const manifest = [];
for (const [i, table] of source.tables.entries()) {
  if (
    !/^[A-Za-z0-9_-]{43}$/.test(table.token) ||
    table.path !== `/q/${table.token}`
  )
    throw new Error("Invalid QR path");
  const url = new URL(table.path, origin).href;
  const svg = await QRCode.toString(url, {
    type: "svg",
    errorCorrectionLevel: "H",
    margin: 4,
    width: 600,
  });
  const filename = `table-${String(i + 1).padStart(2, "0")}.svg`;
  await writeFile(resolve(directory, filename), svg);
  await QRCode.toFile(
    resolve(directory, filename.replace(".svg", ".png")),
    url,
    { width: 600, errorCorrectionLevel: "H", margin: 4 },
  );
  cards.push(
    `<article><h2>Eat &amp; Drink</h2><p>Al Reem Island · جزيرة الريم</p><h3>Table ${String(i + 1).padStart(2, "0")} · طاولة ${i + 1}</h3>${svg}<p>Scan to order · امسح للطلب</p><a href="${url}">${origin.origin.replaceAll("&", "&amp;")}</a>${local ? "<small>Local preview — re-export with your public URL before printing for customers.</small>" : ""}</article>`,
  );
  manifest.push({ table: table.table, url, svg: filename });
}
await writeFile(
  resolve(directory, "tables.json"),
  JSON.stringify(
    { origin: origin.origin, localPreview: local, tables: manifest },
    null,
    2,
  ),
);
await writeFile(
  resolve(directory, "print.html"),
  `<!doctype html><html lang="en"><head><meta charset="UTF-8"><title>Eat &amp; Drink — 12 table QR codes</title><style>@page{size:A4;margin:12mm}*{box-sizing:border-box}body{font-family:Arial,sans-serif;margin:0;color:#652b1b}.sheet{display:grid;grid-template-columns:1fr 1fr;gap:4mm}article{border:1px solid #c59568;border-radius:5mm;text-align:center;padding:3mm;break-inside:avoid;height:87mm}h2{font-size:22px;margin:0}h3{font-size:17px;margin:2mm 0}p{font-size:11px;margin:1mm 0}svg{width:38mm;height:38mm}a,small{display:block;font-size:9px}small{color:#8c351c;margin-top:1mm}@media screen{body{background:#f7f2ea;padding:20px}.sheet{max-width:800px;margin:auto}article{background:white;height:330px}svg{width:170px;height:170px}}@media print{article:nth-child(6n){break-after:page}}</style></head><body><main class="sheet">${cards.join("\n")}</main></body></html>`,
);
console.log(
  `12 ${local ? "local preview" : "public"} QR codes: ${directory}/print.html`,
);

if (process.argv.includes("--pdf")) {
  const { chromium } = await import("@playwright/test");
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  try {
    const page = await browser.newPage();
    await page.goto(new URL(`file://${directory}/print.html`).href);
    await page.pdf({
      path: resolve(directory, "tables.pdf"),
      format: "A4",
      printBackground: true,
      preferCSSPageSize: true,
    });
  } finally {
    await browser.close();
  }
}
