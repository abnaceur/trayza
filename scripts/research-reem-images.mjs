// Public image ingestion for the local demo. Outputs a manifest to stdout;
// downloads only raster images to the dedicated public asset directory.
import { readFileSync, mkdirSync, existsSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { chromium } from "@playwright/test";

const catalog = JSON.parse(readFileSync("data/reem-mall.json", "utf8"));
const browser = await chromium.launch();
const page = await browser.newPage();
const normalize = (s) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
const assetDir = "apps/customer-web/public/images/reem-mall";
mkdirSync(assetDir, { recursive: true });
const manifest = JSON.parse(readFileSync("data/reem-mall-media.json", "utf8"));
const extraSources = {
  "eln-deli-bakery":
    "https://www.talabat.com/uae/restaurant/799314/eln-london-reem-island?aid=1492",
  "chinese-palace":
    "https://www.talabat.com/uae/restaurant/742376/chinese-palace-restaurant-reem-island?aid=1492",
  paul: "https://www.talabat.com/uae/restaurant/708091/paul-bakery-restaurant-al-reem-island?aid=1451",
  wagamama:
    "https://www.talabat.com/uae/restaurant/723633/wagamama-restaurant-reem-mall-reem-island?aid=1492",
  bateel:
    "https://www.talabat.com/uae/restaurant/714771/cafe-bateel-reem-mall-reem-island?aid=1492",
  "sandwich-express":
    "https://www.talabat.com/uae/restaurant/767827/sandwich-express-restaurant-reem-island?aid=1440",
  "jj-chicken":
    "https://www.talabat.com/uae/restaurant/763399/jj-chicken-al-reem-island?aid=6485",
  "la-zona":
    "https://www.talabat.com/uae/restaurant/705807/la-zona-cafe-reem-mall-reem-island?aid=6484",
};
async function raster(url, sourcePage) {
  if (!url?.startsWith("https://")) return null;
  try {
    const response = await fetch(url.replaceAll("&amp;", "&"), {
      signal: AbortSignal.timeout(20000),
    });
    const ext = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
    }[response.headers.get("content-type")?.split(";")[0]];
    if (!response.ok || !ext) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > 12000000 || bytes.length < 100) return null;
    const name = `${createHash("sha256").update(url).digest("hex").slice(0, 24)}.${ext}`;
    if (!existsSync(`${assetDir}/${name}`))
      writeFileSync(`${assetDir}/${name}`, bytes, { flag: "wx" });
    return { src: `/images/reem-mall/${name}`, sourceUrl: url, sourcePage };
  } catch {
    return null;
  }
}
const directory = "https://www.reemmall.ae/dine/";
await page.goto(directory, { waitUntil: "domcontentloaded" });
const logos = await page
  .locator("img[alt]")
  .evaluateAll((es) =>
    es.map((e) => ({
      name: e.alt,
      url: e.getAttribute("data-lazy-src") || e.src,
    })),
  );
for (const r of catalog.restaurants) {
  if (manifest.restaurants[r.slug]?.logo) continue;
  const logo = logos.find((i) => normalize(i.name) === normalize(r.name));
  manifest.restaurants[r.slug] = {
    logo: logo ? await raster(logo.url, directory) : null,
    items: {},
  };
}
for (const r of catalog.restaurants) {
  if (process.argv.includes("--extra-only") && !extraSources[r.slug]) continue;
  const media = manifest.restaurants[r.slug];
  const sourceUrl = extraSources[r.slug] || r.sourceUrl;
  let candidates = [];
  try {
    if (r.slug === "amina") {
      const d = await (
        await fetch("https://app.emenu.ae/en/api/menu/amina/")
      ).json();
      candidates = d.categories.flatMap((c) =>
        c.products.map((p) => ({
          name: p.name,
          url: p.images[0]?.image.product,
        })),
      );
    } else if (sourceUrl.includes("talabat.com")) {
      const html = await (await fetch(sourceUrl)).text();
      const json = html.match(
        /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/,
      )?.[1];
      const state = JSON.parse(json).props.pageProps.initialMenuState;
      candidates = state.menuData.items
        .filter((i) => i.isWithImage)
        .map((i) => ({ name: i.name, url: i.originalImage }));
      media.hero = await raster(state.restaurant.heroImage, sourceUrl);
    } else if (
      !r.sourceUrl.includes("deliveroo") &&
      !r.sourceUrl.includes(".pdf") &&
      !r.sourceUrl.includes("opentable")
    ) {
      await page.goto(r.sourceUrl, {
        waitUntil: "domcontentloaded",
        timeout: 20000,
      });
      candidates = await page
        .locator("img[alt]")
        .evaluateAll((es) =>
          es.map((e) => ({
            name: e.alt,
            url:
              e.getAttribute("data-src") ||
              e.getAttribute("data-lazy-src") ||
              e.src,
          })),
        );
    }
    for (const item of r.items) {
      if (media.items[`${item.category}:${item.name}`]) continue;
      const match = candidates.find(
        (c) => normalize(c.name) === normalize(item.name),
      );
      if (match) {
        const asset = await raster(match.url, sourceUrl);
        if (asset) media.items[`${item.category}:${item.name}`] = asset;
      }
    }
  } catch (e) {
    console.error(`${r.slug}: ${e.message}`);
  }
  console.error(
    `${r.slug}: ${media.logo ? "logo" : "no logo"}, ${Object.keys(media.items).length} dish photos`,
  );
}
await browser.close();
console.log(JSON.stringify(manifest, null, 2));
