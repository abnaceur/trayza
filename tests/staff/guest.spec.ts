import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("guest discovers three kitchens, selects modifiers, recovers a basket, reviews checkout and reconnects in Arabic", async ({
  page,
  context,
}) => {
  test.setTimeout(120000);
  const login = await page.request.post("/api/staff/login", {
    headers: { Origin: "http://127.0.0.1:3100" },
    data: {
      actor: "user",
      email: "venue@hall.example",
      password: process.env.HALL_DEMO_PASSWORD!,
    },
  });
  expect(login.status()).toBe(200);
  await page.goto("/venue");
  const table = page
    .locator(".ui-card")
    .filter({
      has: page.getByRole("heading", { name: "Table 12", exact: true }),
    });
  const url = await table.locator("a").getAttribute("href");
  await page.goto(url!.replace("localhost", "127.0.0.1"));
  await expect(
    page.getByText("Table confirmed", { exact: true }),
  ).toBeVisible();
  const catalog = await (
    await page.request.post("/api/guest/menu", {
      headers: { Origin: "http://127.0.0.1:3100" },
      data: { token: url!.split("/q/")[1] },
    })
  ).json();
  for (const id of ["ember", "squeeze", "crumb"]) {
    const item = catalog.items.find((i: any) => i.id === `hfi_${id}_signature`);
    await page
      .locator(".guest-food-card")
      .filter({
        has: page.getByRole("heading", { name: item.name, exact: true }),
      })
      .click();
    const dialog = page.getByRole("dialog");
    if (id === "ember") {
      await dialog.getByRole("button", { name: /Add to basket/ }).click();
      await expect(dialog.getByRole("alert")).toContainText("Choose");
      await dialog
        .getByLabel("Notes for the kitchen (optional)")
        .fill("No onions");
    }
    await dialog.getByRole("radio", { name: /Regular/ }).check();
    if (id === "ember")
      await dialog.getByRole("checkbox", { name: /cheese/i }).check();
    await dialog.getByRole("button", { name: /Add to basket/ }).click();
    await expect(dialog).not.toBeVisible();
  }
  await page.reload();
  await page.getByRole("button", { name: "Open basket, 3 items" }).click();
  const basket = page.getByRole("dialog");
  await expect(basket.locator(".basket-vendor")).toHaveCount(3);
  await expect(basket.getByText("Note: No onions")).toBeVisible();
  await expect(basket.locator(".ui-breakdown .total")).toContainText("92.00");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await basket.getByRole("button", { name: "Review checkout" }).click();
  await basket.getByRole("checkbox").check();
  await basket.getByRole("button", { name: "Continue to payment" }).click();
  await expect(page).toHaveURL(/\/payment\//);
  await page.getByRole("button", { name: "Simulate declined payment" }).click();
  await expect(
    page.getByRole("heading", { name: "Payment did not complete" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Review basket and retry" }).click();
  await page.getByRole("button", { name: "العربية" }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.setViewportSize({ width: 320, height: 780 });
  await expect(page.getByText("طاولة 12", { exact: true })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: "docs/design/screenshots/guest-menu-ar.png",
    fullPage: true,
  });
  await context.setOffline(true);
  await expect(
    page.getByRole("status").filter({ hasText: "أعد الاتصال" }),
  ).toBeVisible();
  await context.setOffline(false);
  await expect(
    page.getByRole("status").filter({ hasText: "أعد الاتصال" }),
  ).not.toBeVisible();
  await page.getByRole("button", { name: "فتح السلة، 3 منتجات" }).click();
  await expect(page.getByRole("dialog").locator(".basket-vendor")).toHaveCount(
    3,
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "مراجعة إتمام الطلب" })
    .click();
  await page.getByRole("dialog").getByRole("checkbox").check();
  await page.getByRole("button", { name: "المتابعة إلى الدفع" }).click();
  await expect(page).toHaveURL(/\/payment\//);
  await page.getByRole("button", { name: "إكمال الدفع التدريبي" }).click();
  await expect(
    page.getByRole("heading", { name: /تم تأكيد الطلب/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "متابعة الطلب والإيصال" }).click();
  await expect(page).toHaveURL(/\/track\//);
  await expect(
    page.getByRole("heading", { name: "قليل من الانتظار. كثير من النكهة." }),
  ).toBeVisible();
  await expect(page.getByText("شاشة تدريبية", { exact: false })).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  const cookies = await context.cookies();
  expect(cookies.find((c) => c.name === "hall_guest")).toMatchObject({
    httpOnly: true,
    sameSite: "Lax",
  });
});
