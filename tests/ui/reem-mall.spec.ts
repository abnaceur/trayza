import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFileSync } from "node:fs";
const catalog: {
  restaurants: {
    slug: string;
    name: string;
    sourceUrl: string;
    items: { name: string; priceFils: number | null }[];
  }[];
} = JSON.parse(
  readFileSync(new URL("../../data/reem-mall.json", import.meta.url), "utf8"),
);

test("all 43 restaurant pages have sourced menus", async ({ page }) => {
  test.setTimeout(180000);
  for (const restaurant of catalog.restaurants) {
    const response = await page.goto(`/halls/reem-mall/${restaurant.slug}`);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      restaurant.name,
    );
    await expect(
      page.getByRole("link", { name: "Open published source" }),
    ).toHaveAttribute("href", restaurant.sourceUrl);
    expect(restaurant.items.length).toBeGreaterThan(0);
    await expect(page.getByRole("article")).toHaveCount(
      restaurant.items.length,
    );
    await expect(
      page.getByText("Browse menu · Restaurant not accepting orders"),
    ).toBeVisible();
    const logo = page
      .locator("main section")
      .first()
      .getByRole("img", { name: `${restaurant.name} logo`, exact: true });
    await expect(logo).toBeVisible();
    await expect
      .poll(() =>
        logo.evaluate(
          (img: HTMLImageElement) => img.complete && img.naturalWidth > 0,
        ),
      )
      .toBe(true);
  }
});

for (const width of [320, 390, 768, 1440])
  test(`responsive discovery at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/halls/reem-mall");
    await expect(page.locator('main a[href^="/halls/reem-mall/"]')).toHaveCount(
      43,
    );
    await page.getByLabel("Find a restaurant").fill("wagamama");
    await expect(page.locator('main a[href^="/halls/reem-mall/"]')).toHaveCount(
      1,
    );
    await page.getByRole("link", { name: /Wagamama.*Explore menu/i }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Wagamama",
    );
    await page.getByLabel("Search dishes").fill("ramen");
    await expect(page.getByRole("article")).toHaveCount(2);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    const accessibility = await new AxeBuilder({ page }).analyze();
    expect(
      accessibility.violations.filter((v) =>
        ["critical", "serious"].includes(v.impact ?? ""),
      ),
    ).toEqual([]);
  });

test("real dish images load and logo fallbacks are labelled", async ({
  page,
}) => {
  await page.goto("/halls/reem-mall/amina");
  const dish = page.getByRole("article").filter({
    has: page.getByRole("heading", {
      name: "Greek Chocolate Mousse",
      exact: true,
    }),
  });
  await dish.scrollIntoViewIfNeeded();
  const photo = dish.getByRole("img", {
    name: "Greek Chocolate Mousse",
    exact: true,
  });
  await expect
    .poll(() =>
      photo.evaluate(
        (img: HTMLImageElement) => img.complete && img.naturalWidth > 0,
      ),
    )
    .toBe(true);
  await page.goto("/halls/reem-mall/the-lodge");
  await expect(
    page.getByText("Restaurant logo · dish photo unavailable").first(),
  ).toBeVisible();
});

test("unknown prices stay browse-only and item dialogs support keyboard dismissal", async ({
  page,
}) => {
  const restaurant = catalog.restaurants.find((r) =>
    r.items.some((i) => i.priceFils === null),
  )!;
  const item = restaurant.items.find((i) => i.priceFils === null)!;
  await page.goto(`/halls/reem-mall/${restaurant.slug}`);
  const trigger = page.getByRole("button", {
    name: `View ${item.name}`,
    exact: true,
  });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByText("Price not verified", { exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: /Add to demo basket/ }),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
});

test("desktop categories stay sticky and mobile filters float at the top", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/halls/reem-mall/amina");
  const sidebar = page
    .getByRole("navigation", { name: "Menu categories" })
    .locator("..");
  await page.evaluate(() => window.scrollTo(0, 1600));
  await expect
    .poll(async () => Math.round((await sidebar.boundingBox())!.y))
    .toBe(20);
  await page.evaluate(() => window.scrollBy(0, 600));
  await expect
    .poll(async () => Math.round((await sidebar.boundingBox())!.y))
    .toBe(20);
  await page.setViewportSize({ width: 390, height: 844 });
  const toggle = page.getByRole("button", { name: "Filters", exact: true });
  await expect(toggle).toBeInViewport();
  expect((await toggle.boundingBox())!.y).toBeLessThan(30);
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Menu category").selectOption("Breakfast");
  await dialog.getByRole("button", { name: /Show .* dishes/ }).click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect
    .poll(async () =>
      Math.round(
        (await page.locator('[id="menu-category-Breakfast"]').boundingBox())!.y,
      ),
    )
    .toBe(82);
  await expect(page.getByRole("article")).toHaveCount(160);
  await toggle.click();
  await page
    .getByRole("button", { name: "Close filters", exact: true })
    .click();
  await expect(toggle).toBeFocused();
});

for (const width of [320, 390, 1440])
  test(`menu display modes at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/halls/reem-mall/wagamama");
    const switcher = page.getByRole("group", { name: "Menu display" });
    for (const mode of ["List", "Grid", "Card"]) {
      const button = switcher.getByRole("button", { name: mode, exact: true });
      await button.click();
      await expect(button).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByRole("article")).toHaveCount(6);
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
    }
    await switcher.getByRole("button", { name: "Grid", exact: true }).click();
    await page.reload();
    await expect(
      switcher.getByRole("button", { name: "Grid", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
  });

test("unknown restaurants return 404", async ({ page }) => {
  expect((await page.goto("/halls/reem-mall/not-a-restaurant"))?.status()).toBe(
    404,
  );
});

test("closed research menus require a verified QR and cannot simulate orders", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/halls/reem-mall/wagamama");
  await page
    .getByRole("button", { name: /^View / })
    .first()
    .click();
  await expect(page.getByRole("dialog")).toContainText(
    "currently unavailable for ordering",
  );
  await expect(
    page.getByRole("button", { name: /Add to demo basket/ }),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "Order / View basket", exact: true })
    .click();
  await page.getByLabel("Table QR link").fill("invalid");
  await page
    .getByRole("button", { name: "Continue to ordering", exact: true })
    .click();
  await expect(page.getByRole("dialog").getByRole("alert")).toBeVisible();
  await expect(page).toHaveURL(/wagamama$/);
});

test("menu filters combine, expose active state and reset", async ({
  page,
}) => {
  await page.goto("/halls/reem-mall/amina");
  const original = await page.getByRole("article").count();
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Price per dish").selectOption("2500");
  await dialog.getByLabel("Only dishes with photos").check();
  await dialog.getByLabel("Sort dishes").selectOption("low");
  await dialog.getByRole("button", { name: /Show .* dishes/ }).click();
  const reduced = await page.getByRole("article").count();
  expect(reduced).toBeGreaterThan(0);
  expect(reduced).toBeLessThan(original);
  await page.getByLabel("Search dishes").fill("not-a-real-dish");
  await expect(
    page.getByRole("heading", { name: "No dishes found" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Reset filters", exact: true })
    .click();
  await expect(page.getByRole("article")).toHaveCount(original);
});
