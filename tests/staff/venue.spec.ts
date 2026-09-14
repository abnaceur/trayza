import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";
test("venue manager prints real table codes, rotates a code and checks English, Arabic and mobile arrival", async ({
  page,
  context,
}) => {
  test.setTimeout(90000);
  const login = await page.request.post("/api/staff/login", {
    headers: { Origin: "http://127.0.0.1:3100" },
    data: {
      actor: "user",
      email: "venue@hall.example",
      password: process.env.HALL_DEMO_PASSWORD!,
    },
  });
  expect(login.status()).toBe(200);
  await page.goto("/venue");
  await expect(
    page.getByRole("heading", { name: "A place for every guest." }),
  ).toBeVisible();
  const table = page
    .locator(".ui-card")
    .filter({
      has: page.getByRole("heading", { name: "Table 12", exact: true }),
    });
  await expect(table).toBeVisible();
  const oldUrl = await table.locator("a").getAttribute("href");
  expect(oldUrl).toContain("/q/");
  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download printable cards" }).click();
  const path = await (await dl).path();
  const cards = await readFile(path!, "utf8");
  expect(cards.match(/<article>/g)).toHaveLength(30);
  expect(cards).toContain("data:image/png;base64,");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: "docs/design/screenshots/venue-tables-en.png",
    fullPage: true,
  });
  await table.getByRole("button", { name: "Replace QR" }).click();
  await page
    .getByRole("dialog")
    .getByLabel("Reason", { exact: true })
    .fill("Replace printed card in browser rehearsal");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Confirm", exact: true })
    .click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect
    .poll(() => table.locator("a").getAttribute("href"))
    .not.toBe(oldUrl);
  const newUrl = await table.locator("a").getAttribute("href");
  const arrival = await context.newPage();
  await arrival.goto(oldUrl!.replace("localhost", "127.0.0.1"));
  await expect(
    arrival.getByRole("heading", { name: "This QR code is unavailable" }),
  ).toBeVisible();
  await arrival.goto(newUrl!.replace("localhost", "127.0.0.1"));
  await expect(
    arrival.getByText("Table confirmed", { exact: true }),
  ).toBeVisible();
  await expect(arrival.getByText("Table 12", { exact: true })).toBeVisible();
  expect(
    (await new AxeBuilder({ page: arrival }).analyze()).violations,
  ).toEqual([]);
  await arrival.getByRole("button", { name: "العربية" }).click();
  await expect(arrival.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(arrival.getByText("طاولة 12", { exact: true })).toBeVisible();
  await arrival.setViewportSize({ width: 320, height: 780 });
  expect(
    await arrival.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(
    (await new AxeBuilder({ page: arrival }).analyze()).violations,
  ).toEqual([]);
  await arrival.screenshot({
    path: "docs/design/screenshots/table-arrival-ar.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "العربية" }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.setViewportSize({ width: 320, height: 780 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "مناطق الجلوس", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "قاعة الحديقة" }),
  ).toBeVisible();
});
