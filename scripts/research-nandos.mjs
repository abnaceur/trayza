// Print factual names and base prices from the official UAE menu.
const response = await fetch("https://www.nandos.ae/eat/menu");
if (!response.ok) throw new Error(`Menu returned ${response.status}`);
const html = await response.text();
const clean = (value) =>
  value
    .replace(/<[^>]*>/g, " ")
    .replaceAll("&amp;", "&")
    .replace(/\s+/g, " ")
    .trim();
const items = [];
for (const match of html.matchAll(/<article\b[\s\S]*?<\/article>/g)) {
  const block = match[0];
  const name = clean(block.match(/<h3[^>]*>([\s\S]*?)<\/h3>/)?.[1] || "");
  const prices = [...clean(block).matchAll(/AED\s*(\d+(?:\.\d+)?)/g)].map((m) =>
    Math.round(Number(m[1]) * 100),
  );
  // Multiple prices may be upgrades or variants, not an unambiguous base price.
  if (name && prices.length)
    items.push({
      name,
      category: "UAE menu",
      priceFils: prices.length === 1 ? prices[0] : null,
      optionsRequireReview: prices.length > 1,
    });
}
console.log(JSON.stringify({ items }));
