import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
const catalog = JSON.parse(
  readFileSync(
    new URL("../../data/al-wahda-mall.json", import.meta.url),
    "utf8",
  ),
);

test("Al Wahda directory, areas and menu pages reflect the independent hall", async ({
  page,
}) => {
  test.setTimeout(600000);
  await page.goto("/halls/al-wahda-mall");
  await expect(
    page.locator('main a[href^="/halls/al-wahda-mall/"]'),
  ).toHaveCount(42);
  await page
    .getByLabel("Dining area", { exact: true })
    .selectOption("Main food court · Second floor");
  await expect(
    page.locator('main a[href^="/halls/al-wahda-mall/"]'),
  ).toHaveCount(
    catalog.restaurants.filter(
      (r: { area: string }) => r.area === "Main food court · Second floor",
    ).length,
  );
  for (const restaurant of catalog.restaurants) {
    const response = await page.goto(`/halls/al-wahda-mall/${restaurant.slug}`);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      restaurant.name,
    );
    await expect(page.getByRole("article")).toHaveCount(
      restaurant.items.length,
    );
    await expect(
      page.getByRole("link", { name: "Open published source" }),
    ).toHaveAttribute("href", restaurant.sourceUrl);
    await expect(
      page.getByText("Browse menu · Restaurant not accepting orders"),
    ).toBeVisible();
    await expect(page.locator('a[href^="/halls/reem-mall"]')).toHaveCount(0);
  }
});

for (const width of [320, 390, 768, 1440])
  test(`Al Wahda discovery and menu fit ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/halls/al-wahda-mall");
    await page.getByLabel("Find a restaurant").fill("pampange");
    await expect(
      page.locator('main a[href^="/halls/al-wahda-mall/"]'),
    ).toHaveCount(1);
    await page
      .getByRole("link", { name: /Pampangeños.*Explore menu/i })
      .click();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page
      .getByRole("button", { name: /^View / })
      .first()
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
  });

test("research-only prices remain unknown and QR connections use the new venue", async ({
  page,
}) => {
  await page.goto("/halls/al-wahda-mall/potetogo");
  await page
    .getByRole("button", { name: "View Baked Potatoes", exact: true })
    .click();
  await expect(
    page.getByRole("dialog").getByText("Price not verified", { exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Order / View basket" }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "Al Wahda Mall research menus",
  );
});
