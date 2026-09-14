import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
test("vendor creates a bilingual item with modifiers and image, marks it sold out and reviews Arabic mobile", async ({
  page,
}) => {
  test.setTimeout(120000);
  const login = await page.request.post("/api/staff/login", {
    headers: { Origin: "http://127.0.0.1:3100" },
    data: {
      actor: "member",
      email: "ember@hall.example",
      password: process.env.HALL_DEMO_PASSWORD!,
    },
  });
  expect(login.status()).toBe(200);
  await page.goto("/menu-management");
  await expect(
    page.getByRole("heading", { name: "Ready for a good service." }),
  ).toBeVisible();
  await expect(
    page.getByLabel("Kitchen", { exact: true }).locator("option"),
  ).toHaveCount(1);
  await page
    .getByRole("button", { name: "Add menu item", exact: true })
    .click();
  const modal = page.getByRole("dialog"),
    name = `Browser special ${randomUUID().slice(0, 6)}`;
  await modal.getByLabel("Item name (English)", { exact: true }).fill(name);
  await modal
    .getByLabel("Item name (Arabic)", { exact: true })
    .fill("طبق تجريبي جديد");
  await modal.getByLabel("Price (AED)", { exact: true }).fill("25.50");
  await modal
    .getByLabel("Upload image (JPEG, PNG, WebP)", { exact: true })
    .setInputFiles("apps/customer-web/public/images/shared-table.png");
  await expect(modal.getByAltText("Cropped image preview")).toBeVisible({
    timeout: 30000,
  });
  await modal.getByRole("button", { name: "Add modifier group" }).click();
  await modal
    .getByLabel("Group name (English)", { exact: true })
    .fill("Spice level");
  await modal
    .getByLabel("Group name (Arabic)", { exact: true })
    .fill("درجة الحرارة");
  await modal.getByLabel("Minimum selections").fill("1");
  await modal.getByLabel("Option 1 (English)", { exact: true }).fill("Mild");
  await modal.getByLabel("Option 1 (Arabic)", { exact: true }).fill("خفيف");
  await modal.getByRole("checkbox", { name: "Milk", exact: true }).check();
  await modal
    .getByRole("checkbox", { name: "Vegetarian", exact: true })
    .check();
  await modal
    .getByLabel("Reason for changes")
    .fill("Browser menu creation verification");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  const savedResponse = page.waitForResponse((r) =>
    r.url().endsWith("/api/staff/menu-save"),
  );
  await modal.getByRole("button", { name: "Save item", exact: true }).click();
  expect((await savedResponse).status()).toBe(200);
  await expect(modal).not.toBeVisible();
  const card = page
    .locator(".ui-card")
    .filter({ has: page.getByRole("heading", { name, exact: true }) });
  await expect(card).toBeVisible();
  await expect(card.getByText("1 modifier groups")).toBeVisible();
  await expect(card.locator(".menu-card-image img")).toBeVisible();
  await card.getByRole("button", { name: "Edit item" }).click();
  await expect(
    modal.getByLabel("Item name (English)", { exact: true }),
  ).toHaveValue(name);
  await expect(modal.getByLabel("Minimum selections")).toHaveValue("1");
  await modal.getByRole("button", { name: "Close", exact: true }).click();
  await card.getByRole("button", { name: "Mark sold out" }).click();
  await modal
    .getByLabel("Reason", { exact: true })
    .fill("Sold out during browser rehearsal");
  await modal.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(modal).not.toBeVisible();
  await expect(card.getByText("Sold out", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "العربية" }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.setViewportSize({ width: 320, height: 780 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: "docs/design/screenshots/vendor-menu-ar.png",
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "الخدمة والتوفر", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "التحكم بوتيرة العمل" }),
  ).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("button", {name:"English",exact:true}).click();
  await page.getByRole("button", {name:"Kitchen profile",exact:true}).click();
  await page.getByLabel("Closed date (Dubai)", {exact:true}).fill("2030-01-01");
  await page.getByRole("button", {name:"Add closed date",exact:true}).click();
  await page.getByLabel("Reason for changes",{exact:true}).fill("Verify dated closure persistence");
  const profileSaved=page.waitForResponse(r=>r.url().endsWith("/api/staff/menu-save"));
  await page.getByRole("button",{name:"Save kitchen profile",exact:true}).click();expect((await profileSaved).status()).toBe(200);
  await page.reload();await page.getByRole("button",{name:"Kitchen profile",exact:true}).click();await expect(page.getByText("2030-01-01",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Remove date",exact:true}).click();await page.getByLabel("Reason for changes",{exact:true}).fill("Restore browser rehearsal calendar");
  const restored=page.waitForResponse(r=>r.url().endsWith("/api/staff/menu-save"));await page.getByRole("button",{name:"Save kitchen profile",exact:true}).click();expect((await restored).status()).toBe(200);
});
