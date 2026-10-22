import { test, expect } from "@playwright/test";
import { readFileSync, statSync } from "node:fs";
test.use({ trace: "off" });

test("Al Wahda chain vendor logs in with its own menu and cannot access Reem", async ({
  page,
}) => {
  const path = ".hall-secrets/al-wahda-mall-accounts.json";
  const accounts = JSON.parse(readFileSync(path, "utf8"));
  expect(accounts).toHaveLength(42);
  expect(new Set(accounts.map((a: { email: string }) => a.email)).size).toBe(
    42,
  );
  expect(statSync(path).mode & 0o777).toBe(0o600);
  const account = accounts.find(
    (a: { email: string }) =>
      a.email === "papa-johns@al-wahda-mall.hall.example",
  );
  await page.goto("http://127.0.0.1:7101/seller/login");
  await page.locator('input[name="email"]').fill(account.email);
  await page.locator('input[name="password"]').fill(account.password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await page.getByText("Papa Johns — Al Wahda Mall", { exact: true }).click();
  await page.getByRole("link", { name: "Food hall menu", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: /Papa Johns.*menu items/ }),
  ).toBeVisible();
  const response = await page.request.get(
    "http://127.0.0.1:29100/hall/operations/menu?venue_id=hall_al_wahda_mall&vendor_id=hv_wahda_papa-johns",
  );
  expect(response.status()).toBe(200);
  const menu = await response.json();
  expect(menu.items).toHaveLength(24);
  expect(menu.pagination.total).toBeGreaterThan(50);
  expect(menu.profile.closed).toBe(true);
  const otherHall = await page.request.get(
    "http://127.0.0.1:29100/hall/operations/menu?venue_id=hall_reem_mall&vendor_id=hv_reem_papa-johns",
  );
  expect(otherHall.status()).toBe(403);
  const otherVendor = await page.request.get(
    "http://127.0.0.1:29100/hall/operations/menu?venue_id=hall_al_wahda_mall&vendor_id=hv_wahda_kamat",
  );
  expect(otherVendor.status()).toBe(403);
});
