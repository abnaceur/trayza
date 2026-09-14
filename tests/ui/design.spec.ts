import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("three-vendor basket enforces modifiers, survives refresh and retains values in Arabic", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/design");
  await page
    .getByRole("button", {
      name: "Add to basket: The Ember smash",
      exact: true,
    })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: /Add to basket/ }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "Choose a cooking preference",
  );
  await dialog.getByLabel("Well done", { exact: true }).check();
  await dialog.getByRole("button", { name: /Add to basket/ }).click();
  for (const item of ["Sunshine in a glass", "Pistachio cloud"]) {
    await page
      .getByRole("button", { name: `Add to basket: ${item}`, exact: true })
      .click();
    await dialog.getByRole("button", { name: /Add to basket/ }).click();
  }
  await expect(page.locator("aside .basket-group")).toHaveCount(3);
  await expect(page.locator("aside .total")).toContainText("90.00");
  await page.reload();
  await expect(page.locator("aside .basket-group")).toHaveCount(3);
  await page.getByRole("button", { name: "العربية", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("aside .total")).toContainText("90.00");
  await page.getByRole("button", { name: "English", exact: true }).click();
  await page
    .getByRole("button", { name: "Review checkout", exact: true })
    .click();
  await expect(
    dialog.getByRole("button", { name: "Continue to secure checkout" }),
  ).toBeDisabled();
  await expect(
    new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze()
      .then((r) => r.violations),
  ).resolves.toEqual([]);
  await dialog.getByRole("button", { name: "Preview order tracking" }).click();
  await expect(
    page.getByRole("heading", { name: "A little happiness is on its way" }),
  ).toBeVisible();
  await expect(page.getByText("Ready", { exact: true }).first()).toBeVisible();
});
for (const view of [
  "customer",
  "kitchen",
  "operator",
  "vendor",
  "runner",
  "payments",
  "settlement",
  "components",
]) {
  test(`${view}: English desktop and Arabic mobile are accessible and fit`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`/design?view=${view}`);
    await page.evaluate(() => document.fonts.ready);
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    await page.screenshot({
      path: `docs/design/screenshots/${view}-en-desktop.png`,
      fullPage: true,
    });
    await page.getByRole("button", { name: "العربية", exact: true }).click();
    await page.setViewportSize({ width: 320, height: 850 });
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBeTruthy();
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    await page.screenshot({
      path: `docs/design/screenshots/${view}-ar-mobile.png`,
      fullPage: true,
    });
  });
}
test("kitchen cannot advance offline and keeps vendor previews separate", async ({
  page,
}) => {
  await page.goto("/design?view=kitchen");
  await page.getByRole("button", { name: "Preview offline mode" }).click();
  await expect(
    page.getByRole("button", { name: "Accept order", exact: true }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Reconnect preview" }).click();
  await page.getByRole("button", { name: "Accept order", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Start preparing", exact: true }),
  ).toBeVisible();
  await page.getByLabel("Vendor", { exact: true }).selectOption("squeeze");
  await expect(
    page.getByRole("heading", { name: "1 × Sunshine in a glass" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: /1 × The Ember/ }),
  ).toHaveCount(0);
});
test("payment secret preview clears entered value and live activation remains unavailable", async ({
  page,
}) => {
  await page.goto("/design?view=payments");
  await page.getByLabel("Secret API key").fill("fictional-test-value");
  await page.getByRole("button", { name: "Save preview" }).click();
  await expect(page.getByLabel("Secret API key")).toHaveValue("");
  await expect(
    page.getByRole("button", { name: "Live activation unavailable" }),
  ).toBeDisabled();
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
    "fictional-test-value",
  );
});
test("keyboard dialog restores focus and mobile basket is reachable", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/design");
  await page
    .getByRole("button", {
      name: "Add to basket: Sunshine in a glass",
      exact: true,
    })
    .focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("button", {
      name: "Add to basket: Sunshine in a glass",
      exact: true,
    }),
  ).toBeFocused();
  await page.getByRole("button", { name: /View basket/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});
