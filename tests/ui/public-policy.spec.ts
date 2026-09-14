import { test, expect } from "@playwright/test";

for (const width of [360, 768, 1440]) {
  test(`Arabic arrival and unscoped policies remain clear at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/?lang=ar");
    await expect(page.getByRole("main")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("مقعد. مسح. وطعام لذيذ.");
    await expect(page.getByRole("link", { name: "English", exact: true })).toHaveAttribute("href", "/?lang=en");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByRole("link", { name: "معلومات الطلب والخصوصية", exact: true }).click();
    await expect(page.getByText("اختر مطعماً وافتح السياسات من سلتك", { exact: false })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
