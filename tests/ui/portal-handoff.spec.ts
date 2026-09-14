import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFileSync } from "node:fs";
test.use({ trace: "off" });
test("vendor navigation is named and advanced menu shares only the authorized session", async ({
  page,
}) => {
  const account = JSON.parse(
    readFileSync(".hall-secrets/al-wahda-mall-accounts.json", "utf8"),
  ).find(
    (row: { email: string }) =>
      row.email === "papa-johns@al-wahda-mall.hall.example",
  );
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto("http://127.0.0.1:7101/seller/login");
  await page.locator('input[name="email"]').fill(account.email);
  await page.locator('input[name="password"]').fill(account.password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await page.getByText("Papa Johns — Al Wahda Mall", { exact: true }).click();
  await page.goto("http://127.0.0.1:7101/seller/food-menu");
  await expect(
    page.getByRole("heading", { name: /Papa Johns.*menu items/ }),
  ).toBeVisible();
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.filter((v) =>
      ["serious", "critical"].includes(v.impact || ""),
    ),
  ).toEqual([]);
  await page.getByRole("button", { name: "التبديل إلى العربية" }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  }
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.filter((v) =>
      ["serious", "critical"].includes(v.impact || ""),
    ),
  ).toEqual([]);
  await page.getByRole("button", { name: "Switch to English" }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await page.goto("/menu-management?vendor_id=hv_wahda_papa-johns");
  const result = await page.evaluate(async () => {
    const request = async (operation: string, data = {}) => {
      const response = await fetch(`/api/staff/${operation}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      return { status: response.status, data: await response.json() };
    };
    return {
      own: await request("access"),
      other: await request("menu", {
        venue_id: "hall_reem_mall",
        vendor_id: "hv_reem_papa-johns",
      }),
    };
  });
  expect(result.own.status).toBe(200);
  expect(
    result.own.data.vendors.map((vendor: { id: string }) => vendor.id),
  ).toEqual(["hv_wahda_papa-johns"]);
  expect(result.other.status).toBe(403);
});
