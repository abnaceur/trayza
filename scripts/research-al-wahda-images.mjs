// Download published binary assets for the independent local demo; print a manifest for review.
// Does not edit catalog/menu facts or existing assets. No generated dish photography.
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
const catalog = JSON.parse(readFileSync("data/al-wahda-mall.json", "utf8"));
const extra = {
  nandos:
    "https://alwahda-mall.com/media/tkdpxxfr/nandoooo.png?height=150&width=300",
  "taste-of-korea":
    "https://alwahda-mall.com/media/rt2da4yy/the-tok.jpg?height=150&width=300",
  "gerrys-grill":
    "https://alwahda-mall.com/media/csrfg44h/grrrys-grill-01.jpg?height=150&width=300",
  "red-tart":
    "https://redtart.ae/wp-content/uploads/2023/09/Menu-Logo-with-Japanese-for-web.png",
  potetogo:
    "https://alwahda-mall.com/media/afefxkzm/pote-togo-logo.png?height=150&width=300",
};
const root = "apps/customer-web/public/images/al-wahda-mall";
mkdirSync(root, { recursive: true });
const failures = [];
function asset(url, restaurant) {
  if (!url || !url.startsWith("https://")) return null;
  const parsed = new URL(url);
  if (
    ![
      "alwahda-mall.com",
      "redtart.ae",
      "talabat.dhmedia.io",
      "images.deliveryhero.io",
      "images.talabat.com",
    ].includes(parsed.hostname)
  ) {
    failures.push({ url, reason: "Unreviewed image host" });
    return null;
  }
  const extension = /\.(png|jpe?g|webp)$/i.exec(parsed.pathname)?.[1] || "jpg";
  const filename = `${restaurant.slug}-${createHash("sha256").update(url).digest("hex").slice(0, 16)}.${extension}`;
  const path = `${root}/${filename}`;
  if (!existsSync(path)) {
    const result = spawnSync(
      "curl",
      ["-fLsS", "--max-time", "20", "--retry", "1", url, "-o", path],
      { encoding: "utf8" },
    );
    if (result.status !== 0) {
      failures.push({ url, reason: "Download failed" });
      return null;
    }
  }
  const bytes = readFileSync(path);
  const valid =
    (bytes[0] === 0xff && bytes[1] === 0xd8) ||
    bytes.subarray(1, 4).toString() === "PNG" ||
    bytes.subarray(8, 12).toString() === "WEBP";
  if (!valid) {
    failures.push({ url, reason: "Not a supported raster image" });
    return null;
  }
  return {
    src: `/images/al-wahda-mall/${filename}`,
    sourceUrl: url,
    sourcePage: restaurant.sourceUrl,
  };
}
const restaurants = {};
for (const restaurant of catalog.restaurants) {
  const media = {
    logo: asset(
      extra[restaurant.slug] || restaurant.researchMedia?.logo,
      restaurant,
    ),
    hero: null,
    items: {},
  };
  media.hero = asset(restaurant.researchMedia?.hero, restaurant);
  // Keep a representative photograph from each category, then fill up to 16 exact-name photos.
  const images = restaurant.items.filter((i) => i.image);
  const choices = [...new Map(images.map((i) => [i.category, i])).values()];
  for (const item of images)
    if (!choices.includes(item) && choices.length < 16) choices.push(item);
  for (const item of choices.slice(0, 24)) {
    const image = asset(item.image, restaurant);
    if (image) media.items[`${item.category}:${item.name}`] = image;
  }
  restaurants[restaurant.slug] = media;
}
console.log(
  JSON.stringify({ researchedAt: catalog.researchedAt, restaurants, failures }),
);
