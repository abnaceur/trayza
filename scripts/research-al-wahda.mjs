// Read-only public-menu research. Prints factual fields, never copies menu prose.
// Usage: node scripts/research-al-wahda.mjs <public Talabat URL> [...URLs]
export async function research(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(25000) });
  if (!response.ok) throw new Error(`${response.status}: ${url}`);
  const html = await response.text();
  const match = html.match(
    /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/,
  );
  if (!match) throw new Error(`No public menu data: ${url}`);
  const page = JSON.parse(match[1]).props.pageProps;
  const state = page.initialMenuState;
  if (!state)
    return {
      url,
      vendors: (page.data?.vendors || []).map((v) => ({
        name: v.name,
        branch: v.branchName,
        url: `https://www.talabat.com${v.menuUrl}?aid=1467`,
        latitude: v.latitude,
        longitude: v.longitude,
      })),
      keys: Object.keys(page),
    };
  const restaurant = state.restaurant;
  const unique = new Map();
  for (const item of state.menuData?.items || []) {
    if (!item.name || (unique.has(item.id) && item.sectionId < 0)) continue;
    unique.set(item.id, {
      name: item.name,
      category: item.originalSection || item.sectionName || "Menu",
      priceFils:
        Number.isFinite(item.price) && item.price > 0
          ? Math.round(item.price * 100)
          : null,
      sourceItemId: String(item.id),
      optionsRequireReview: !!item.hasChoices,
      image:
        (item.originalImage || item.image || "").replaceAll("&amp;", "&") ||
        null,
    });
  }
  return {
    url,
    name: restaurant.name,
    branch: restaurant.branchName,
    latitude: restaurant.latitude,
    longitude: restaurant.longitude,
    cuisine: restaurant.cuisineString,
    logo: restaurant.logo,
    hero: restaurant.heroImage,
    items: [...unique.values()],
  };
}
if (process.argv[1]?.endsWith("research-al-wahda.mjs")) {
  const results = [];
  for (const url of process.argv.slice(2)) {
    try {
      results.push(await research(url));
    } catch (error) {
      results.push({ url, error: error.message });
    }
  }
  console.log(JSON.stringify(results));
}
