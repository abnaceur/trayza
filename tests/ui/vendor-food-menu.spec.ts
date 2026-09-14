import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";

// Local generated demo credentials only; never record login payloads in traces.
test.use({ trace: "off" });
test("Punjab Grill sees its hall menu in the vendor portal with isolated access", async ({
  page,
}) => {
  const accounts = JSON.parse(
    readFileSync(".hall-secrets/reem-mall-accounts.json", "utf8"),
  );
  const account = accounts.find(
    (a: { email: string }) => a.email === "punjab-grill@reem-mall.hall.example",
  );
  await page.goto("http://127.0.0.1:7101/seller/login");
  await page.locator('input[name="email"]').fill(account.email);
  await page.locator('input[name="password"]').fill(account.password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await page.getByText("Punjab Grill", { exact: true }).click();
  await page.getByRole("link", { name: "Food hall menu", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Punjab Grill · 6 menu items" }),
  ).toBeVisible();
  await expect(page.getByText("Papad Platter", { exact: true })).toBeVisible();
  await expect(page.getByText("Kitchen closed", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("checkbox", { name: "Self-pickup", exact: true }),
  ).toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: "Delivery to the table", exact: true }),
  ).toBeChecked();
  await page
    .getByRole("button", { name: "Edit Papad Platter", exact: true })
    .click();
  await expect(page.getByLabel("Price (AED)", { exact: true })).toHaveValue(
    "38.00",
  );
  // An audited no-op save verifies write integration without changing menu facts.
  await page
    .getByLabel("Reason for change", { exact: true })
    .fill("Verify vendor portal menu integration without changing values");
  const response = page.waitForResponse(
    (r) =>
      r.url().includes("/hall/operations/menu") &&
      r.request().method() === "POST",
  );
  await page
    .getByRole("button", { name: "Save menu item", exact: true })
    .click();
  expect((await response).status()).toBe(200);
  const latestMenu = await (
    await page.request.get(
      "http://127.0.0.1:29100/hall/operations/menu?venue_id=hall_reem_mall&vendor_id=hv_reem_punjab-grill",
    )
  ).json();
  const publicMenu = await (
    await page.request.get("http://127.0.0.1:29100/hall/catalog/hall_reem_mall")
  ).json();
  const savedDish = latestMenu.items.find(
    (i: { name: string }) => i.name === "Papad Platter",
  );
  expect(
    publicMenu.items.find((i: { id: string }) => i.id === savedDish.id),
  ).toMatchObject({
    name: savedDish.name,
    price_fils: savedDish.price_fils,
    available: savedDish.available,
    version: savedDish.version,
  });
  await expect(
    page.getByRole("heading", { name: "Edit menu item", exact: true }),
  ).not.toBeVisible();
  const forbidden = await page.request.get(
    "http://127.0.0.1:29100/hall/operations/menu?venue_id=hall_reem_mall&vendor_id=hv_reem_amina",
  );
  expect(forbidden.status()).toBe(403);
  const forbiddenWrite = await page.request.post(
    "http://127.0.0.1:29100/hall/operations/menu",
    {
      data: {
        venue_id: "hall_reem_mall",
        vendor_id: "hv_reem_amina",
        key: crypto.randomUUID(),
        reason: "Verify cross-vendor write is rejected",
        command: {
          type: "availability",
          id: "unowned_item",
          version: 1,
          available: true,
        },
      },
    },
  );
  expect(forbiddenWrite.status()).toBe(403);
  await page
    .getByLabel("Reason for service change", { exact: true })
    .fill("Verify service options without changing values");
  const serviceResponse = page.waitForResponse(
    (r) =>
      r.url().includes("/hall/operations/menu") &&
      r.request().method() === "POST",
  );
  await page
    .getByRole("button", { name: "Save service options", exact: true })
    .click();
  expect((await serviceResponse).status()).toBe(200);
  const invalidOrigin = await page.request.get(
    "http://127.0.0.1:29100/hall/staff/access",
    { headers: { Origin: "https://untrusted.example" } },
  );
  expect(invalidOrigin.status()).toBe(403);
  expect(
    invalidOrigin.headers()["access-control-allow-origin"],
  ).toBeUndefined();
  await page.goto("http://127.0.0.1:7101/seller/products");
  await expect(
    page.getByRole("link", { name: "Open food hall menu", exact: true }),
  ).toBeVisible();
});
