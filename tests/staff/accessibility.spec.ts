import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const origin = "http://127.0.0.1:3100";
test("connected operator pages preserve Arabic, fit 320px and support keyboard navigation", async ({
  page,
}) => {
  test.setTimeout(180000);
  expect(
    (
      await page.request.post("/api/staff/login", {
        headers: { Origin: origin },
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
  await page.getByRole("button", { name: "العربية", exact: true }).click();
  for (const path of [
    "/operations",
    "/venue",
    "/menu-management",
    "/payments",
    "/settlements",
    "/routing",
  ]) {
    console.info("Reviewing", path);
    const operation = (
      {
        "/operations": "overview",
        "/venue": "venue",
        "/menu-management": "menu",
        "/payments": "payments",
        "/settlements": "settlements",
        "/routing": "routing",
      } as Record<string, string>
    )[path];
    const loaded = page.waitForResponse(
      (r) => new URL(r.url()).pathname === `/api/staff/${operation}` && r.ok(),
      { timeout: 20000 },
    );
    await page.setViewportSize({ width: 320, height: 844 });
    await page.goto(path);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await loaded;
    if(path === "/payments")await expect(page.locator("main").getByRole("alert")).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      path,
    ).toBe(true);
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
          .analyze()
      ).violations,
      path,
    ).toEqual([]);
    await page.screenshot({
      path: `docs/design/screenshots/review-${path.slice(1)}-ar-320.png`,
    });
    await page.keyboard.press("Tab");
    await expect(page.locator(".skip-link")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("main")).toBeFocused();
  }
  await page.goto("/policies?lang=ar");
  await expect(
    page.getByRole("heading", { name: "معلومات الطلب" }),
  ).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
