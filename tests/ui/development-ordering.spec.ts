import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.use({ trace: "off" });
test("category sidebar sticks on desktop and mobile toggle scrolls to the chosen category", async ({ page }) => {
  test.skip(!process.env.HALL_TEST_DEVELOPMENT_ORDERING, "Requires development QR");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/q/${process.env.HALL_TEST_QR_hall_al_wahda_mall}`);
  const panel = page.locator("#order-category-panel");
  await expect(panel).toBeVisible();
  expect(await panel.evaluate(el => getComputedStyle(el).position)).toBe("sticky");
  await panel.getByRole("combobox").selectOption({ index: 1 });
  await panel.getByRole("button").last().click();
  await expect(page.locator(".guest-selected-category")).toBeInViewport();
  await expect(panel).toBeInViewport();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(panel).not.toBeVisible();
  const toggle = page.getByRole("button", { name: "Categories & filters", exact: true });
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(panel).toBeVisible();
  await panel.getByRole("button").last().click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator(".guest-selected-category")).toBeInViewport();
});
test("ordering entry is compact, responsive and free of research copy", async ({ page }) => {
  test.skip(!process.env.HALL_TEST_DEVELOPMENT_ORDERING, "Requires development QR");
  const token = process.env.HALL_TEST_QR_hall_al_wahda_mall;
  await page.goto(`/q/${token}`);
  await expect(page.getByRole("heading", { name: "What are you craving?" })).toBeVisible();
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("link", { name: "Start ordering" }).click();
  await expect(page.locator("#menu-title")).toBeInViewport();
  expect(await page.locator("body").innerText()).not.toMatch(/Reference price|talabat\.com|Menu source:|Source: https/i);
  await page.locator(".guest-food-card").first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await page.getByRole("dialog").innerText()).not.toMatch(/Reference price|talabat\.com|Menu source:/i);
  expect((await new AxeBuilder({ page }).analyze()).violations.filter(v => ["serious", "critical"].includes(v.impact || ""))).toEqual([]);
});
for (const venue of ["hall_reem_mall", "hall_al_wahda_mall"]) {
  test(`opt-in mock ordering for ${venue}`, async ({ page }) => {
    test.skip(!process.env.HALL_TEST_DEVELOPMENT_ORDERING, "Requires explicitly enabled development ordering and QR tokens");
    test.setTimeout(90000);
    const token = process.env[`HALL_TEST_QR_${venue}`];
    expect(token).toBeTruthy();
    const response = await page.request.get(`http://127.0.0.1:29100/hall/catalog/${venue}`);
    const catalog = await response.json();
    expect(catalog.ordering_open).toBe(true);
    const item = catalog.items.find((i: any) => i.available && !i.modifiers.length);
    expect(item).toBeTruthy();
    await page.goto(`/q/${token}?item=${item.id}&quantity=1`);
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: /Add to basket/ }).click();
    await page.getByRole("button", { name: /Open basket, 1 item/ }).click();
    await dialog.getByRole("radio", { name: "I’ll collect from each kitchen" }).click();
    await dialog.getByRole("button", { name: "Review checkout" }).click();
    await dialog.getByRole("checkbox").check();
    await dialog.getByRole("button", { name: "Continue to payment" }).click();
    await expect(page).toHaveURL(/\/payment\//);
    await page.getByRole("button", { name: "Complete training payment", exact: true }).click();
    await expect(page.getByRole("heading", { name: /Order #.* is confirmed/ })).toBeVisible();
  });
}
