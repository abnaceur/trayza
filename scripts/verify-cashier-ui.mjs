import { chromium, request, expect } from "@playwright/test";
import { readFile, mkdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
const origin = "http://127.0.0.1:3100",
  dir = ".hall-secrets/cashier-checks";
await mkdir(dir, { recursive: true });
const credentials = JSON.parse(
  await readFile(".hall-secrets/eat-and-drink-accounts.json", "utf8"),
);
const tables = JSON.parse(
  await readFile(".hall-secrets/eat-and-drink-tables.json", "utf8"),
);
const staff = await request.newContext({
  baseURL: origin,
  extraHTTPHeaders: { Origin: origin },
});
let r = await staff.post("/api/staff/login", {
  data: { actor: "user", ...credentials.venue },
});
assert.equal(r.status(), 200, "Venue sign in");
r = await staff.post("/api/staff/cashier-save", {
  data: {
    action: "enable",
    venue_id: "hall_eat_and_drink",
    vendor_id: "hv_eat_and_drink",
    key: randomUUID(),
    reason: "Owner requested cashier payment and immediate kitchen preparation",
  },
});
assert.equal(r.status(), 200, await r.text());
const browser = await chromium.launch({ args: ["--no-sandbox"] });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(`${origin}/halls/eat-and-drink`);
  await expect(
    page.getByRole("heading", { name: "Eat & Drink", exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: `${dir}/public-mobile.png` });
  await page.locator("#menu").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${dir}/menu-cards-mobile.png` });
  await page.goto(`${origin}${tables.tables[0].path}`);
  await expect(
    page.getByText("Table confirmed", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Order here · Pay at the cashier", { exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: `${dir}/qr-mobile.png` });
  await page.locator("#order-menu").scrollIntoViewIfNeeded();
  const images = await page
    .locator(".guest-food-card img")
    .evaluateAll((xs) =>
      xs.map((x) => ({
        fit: getComputedStyle(x).objectFit,
        w: x.naturalWidth,
        h: x.naturalHeight,
      })),
    );
  assert.ok(images.length);
  assert.ok(images.every((i) => i.fit === "contain"));
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    "Mobile overflow",
  );
  await page.screenshot({ path: `${dir}/qr-cards-mobile.png` });
  await page
    .locator(".guest-food-card")
    .filter({
      has: page.getByRole("heading", { name: "FULL PLATTER", exact: true }),
    })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Add to basket/ })
    .click();
  await page.getByRole("button", { name: "Open basket, 1 items" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Review checkout" })
    .click();
  await page.getByRole("dialog").getByRole("checkbox").check();
  await page.screenshot({ path: `${dir}/checkout-mobile.png` });
  await page
    .getByRole("button", { name: "Place order · Pay at cashier" })
    .click();
  await expect(page).toHaveURL(/\/track\//, { timeout: 30000 });
  await expect(
    page.getByText(
      "Your order has been sent to the kitchen. Please pay at the cashier.",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Order summary · Payment due" }),
  ).toBeVisible();
  await page.screenshot({ path: `${dir}/tracking-unpaid.png` });
  const orderId = new URL(page.url()).pathname.split("/").pop();
  const cashier = await browser.newContext({
      storageState: await staff.storageState(),
      viewport: { width: 1440, height: 1000 },
    }),
    screen = await cashier.newPage();
  await screen.goto(`${origin}/cashier`);
  await expect(
    screen.getByRole("heading", { name: "Cashier", exact: true }),
  ).toBeVisible();
  r = await staff.post("/api/staff/cashier", {
    data: { venue_id: "hall_eat_and_drink", vendor_id: "hv_eat_and_drink" },
  });
  assert.equal(r.status(), 200);
  const order = (await r.json()).orders.find((o) => o.id === orderId);
  assert.ok(order);
  const card = screen
    .locator(".ui-card")
    .filter({
      has: screen.getByRole("heading", {
        name: `#${order.number}`,
        exact: true,
      }),
    });
  await card
    .getByRole("button", { name: "Collect payment", exact: true })
    .click();
  await screen.screenshot({ path: `${dir}/cashier-collect.png` });
  await screen
    .getByRole("button", { name: "Confirm payment received", exact: true })
    .click();
  await expect(screen.getByRole("dialog")).not.toBeVisible();
  await expect(
    page.getByText("Payment received at the cashier. Thank you!", {
      exact: true,
    }),
  ).toBeVisible({ timeout: 20000 });
  await page.screenshot({ path: `${dir}/tracking-paid.png` });
  console.log(
    "Cashier mobile checkout, unpaid kitchen order, staff collection, paid tracking and uncropped cards passed.",
  );
} finally {
  await browser.close();
  await staff.dispose();
}
