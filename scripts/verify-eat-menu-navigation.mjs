import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium, expect as baseExpect } from "@playwright/test";

const origin = process.env.CHECK_ORIGIN || "http://127.0.0.1:3100";
const expect = baseExpect.configure({ timeout: 20000 });
const manifest = process.env.EAT_TABLE_MANIFEST;
const table = manifest ? JSON.parse(await readFile(manifest, "utf8")).tables[0] : null;
const browser = await chromium.launch({ args: ["--no-sandbox"] });
try {
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    // Even when checking production, this verifier cannot submit an order.
    await page.route("**/api/guest/checkout", (route) => route.abort());
    await page.goto(`${origin}/halls/eat-and-drink`);
    await page.getByRole("button", { name: "Start order", exact: true }).click();
    const connection = page.getByRole("dialog", { name: "Connect your table" });
    await expect(connection).toBeVisible();
    await expect(connection).not.toContainText("research menus remain closed");
    await connection.getByRole("button", { name: "Close", exact: true }).click();
    await page.getByRole("button", { name: "Order / View basket", exact: true }).click();
    await expect(connection).toBeVisible();
    await connection.getByRole("button", { name: "Close", exact: true }).click();

    const nav = page.getByRole("navigation", {
      name: width === 390 ? "Browse menu categories" : "Menu categories", exact: true,
    });
    const originalCount = await page.locator("article").count();
    assert.ok(originalCount > 24, "The full menu must be scrollable without pagination");
    for (const index of [6, 20, 2, 2]) {
      const button = nav.getByRole("button").nth(index);
      const name = (await button.innerText()).split("\n")[0];
      await button.click();
      const heading = page.getByRole("heading", { name, exact: true, level: 3 });
      await expect.poll(async () => {
        const box = await heading.boundingBox();
        return !!box && box.y >= (width === 390 ? 160 : 104) && box.y < 350;
      }).toBe(true);
      await expect(page.locator("article")).toHaveCount(originalCount);
      await expect(button).toHaveAttribute("aria-pressed", "true");
    }
    await page.getByRole("button", { name: "Filters", exact: true }).click();
    const filters = page.getByRole("dialog", { name: "Refine your menu" });
    await filters.getByRole("button", { name: /Show .* dishes/ }).click();
    await expect(filters).not.toBeVisible();

    const search = page.getByRole("searchbox", { name: "Search dishes" });
    await search.fill("FULL PLATTER");
    await expect(page.locator("article")).toHaveCount(1);
    await page.getByRole("button", { name: "View FULL PLATTER", exact: true }).click();
    const dish = page.getByRole("dialog", { name: "FULL PLATTER", exact: true });
    await dish.getByRole("button", { name: "Increase FULL PLATTER", exact: true }).click();
    await dish.getByRole("button", { name: "Choose options & order", exact: true }).click();
    await expect(connection).toBeVisible();
    await connection.getByLabel("Table QR link").fill("invalid");
    await connection.getByRole("button", { name: "Continue to ordering" }).click();
    await expect(connection.getByRole("alert")).toBeVisible();
    if (table) {
      await connection.getByLabel("Table QR link").fill(`${origin}${table.path}`);
      await connection.getByRole("button", { name: "Continue to ordering" }).click();
      await expect(page.getByText("Table confirmed", { exact: true })).toBeVisible();
      await expect(page.getByText("Order here · Pay at the cashier", { exact: true })).toBeVisible();
      const options = page.getByRole("dialog", { name: "FULL PLATTER", exact: true });
      await expect(options.getByLabel("Quantity", { exact: true })).toHaveText("2");
      await options.getByRole("button", { name: /Add to basket/ }).click();
      await page.getByRole("button", { name: "Open basket, 2 items", exact: true }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Review checkout" }).click();
      await expect(page.getByRole("button", { name: "Place order · Pay at cashier" })).toBeVisible();
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "No horizontal page overflow");
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`${width}px: continuous menu, category jumps, search, order buttons${table ? ", table handoff, quantity and cashier checkout" : ""} passed; no order submitted`);
  }
} finally {
  await browser.close();
}
