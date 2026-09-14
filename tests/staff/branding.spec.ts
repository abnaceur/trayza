import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("operator uploads a venue logo and guest buttons use a readable configured accent", async ({
  page,
}) => {
  test.setTimeout(120000);
  const headers = { Origin: "http://127.0.0.1:3100" };
  expect(
    (
      await page.request.post("/api/staff/login", {
        headers,
        data: {
          actor: "user",
          email: "venue@hall.example",
          password: process.env.HALL_DEMO_PASSWORD!,
        },
      })
    ).status(),
  ).toBe(200);
  await page.goto("/venue");
  await page
    .getByRole("button", { name: "Venue settings", exact: true })
    .click();
  await page
    .getByLabel("Venue logo", { exact: true })
    .setInputFiles("apps/customer-web/public/icons/hall-192.png");
  await expect(page.getByAltText("Logo preview")).toBeVisible();
  await page.getByLabel("Accent color", { exact: true }).fill("#285979");
  await page
    .getByLabel("Reason for changes")
    .fill("Fictional branding rehearsal");
  await page.getByRole("button", { name: "Save venue settings" }).click();
  await expect(page.getByRole("status")).toContainText("Changes saved");
  const result = await page.request.post("/api/staff/venue", {
      headers,
      data: { venue_id: "hall_courtyard" },
    }),
    venue = await result.json();
  expect(result.status()).toBe(200);
  expect(venue.profile.logo_asset_id).toBeTruthy();
  expect(venue.profile.accent_color).toBe("#285979");
  const table = venue.tables.find((t: any) => t.id === "table_courtyard_12"),
    qr = venue.qr.find((q: any) => q.table_id === table.id);
  await page.goto(qr.url);
  await expect(page.locator(".guest-header .venue-logo")).toBeVisible();
  expect(
    await page
      .locator("main")
      .evaluate((el) =>
        getComputedStyle(el).getPropertyValue("--accent").trim(),
      ),
  ).toBe("#285979");
  await page.setViewportSize({ width: 320, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
