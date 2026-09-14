import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("venue routing monitor is accessible in Arabic and denies a vendor account", async ({
  page,
}) => {
  const login = async (email: string, actor: string) => {
    const r = await page.request.post("/api/staff/login", {
      headers: { Origin: "http://127.0.0.1:3100" },
      data: { actor, email, password: process.env.HALL_DEMO_PASSWORD! },
    });
    expect(r.status()).toBe(200);
  };
  await login("venue@hall.example", "user");
  await page.goto("/routing");
  await expect(
    page.getByRole("heading", {
      name: "All kitchen deliveries are up to date.",
    }),
  ).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("button", { name: "العربية" }).click();
  await page.setViewportSize({ width: 320, height: 780 });
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await login("ember@hall.example", "member");
  await page.reload();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(
    page.getByRole("heading", {
      name: "All kitchen deliveries are up to date.",
    }),
  ).not.toBeVisible();
});
