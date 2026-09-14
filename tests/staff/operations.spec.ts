import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("venue service desk searches orders, records settings and supports Arabic mobile operations", async ({
  page,
}) => {
  test.setTimeout(120000);
  expect(
    (
      await page.request.post("/api/staff/login", {
        headers: { Origin: "http://127.0.0.1:3100" },
        data: {
          actor: "user",
          email: "venue@hall.example",
          password: process.env.HALL_DEMO_PASSWORD!,
        },
      })
    ).status(),
  ).toBe(200);
  await page.goto("/operations");
  await expect(
    page.getByRole("heading", { name: "Keep every kitchen in sync." }),
  ).toBeVisible();
  await expect(
    page.getByText(
      "Open orders from all dates, plus orders paid on the selected service date.",
    ),
  ).toBeVisible();
  await page.getByLabel("Search order, table or kitchen").fill("not-an-order");
  await expect(
    page.getByRole("heading", { name: "No matching orders" }),
  ).toBeVisible();
  await page.getByLabel("Search order, table or kitchen").fill("");
  await page
    .getByRole("button", { name: "Health and requests", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Notification and timing settings" })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Acknowledgement threshold · seconds").fill("60");
  await dialog
    .getByLabel("Reason", { exact: true })
    .fill("Pilot service rehearsal settings");
  await dialog.getByRole("button", { name: "Confirm change" }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole("status")).toContainText("Change recorded");
  await page.getByRole("button", { name: "Vendors", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Add vendor", exact: true }),
  ).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page
    .getByRole("button", { name: "Pilot metrics", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Paid orders", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "العربية" }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: "docs/design/screenshots/operations-ar.png",
    fullPage: true,
  });
});
