import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const catalog = {
  mode: "sandbox",
  offers: [],
  plans: [
    {
      code: "menu",
      name: "Menu",
      name_ar: "القائمة",
      description: "Digital menu",
      description_ar: "قائمة رقمية",
      features: ["menu"],
      prices: [
        { interval: "month", amount: 9900 },
        { interval: "year", amount: 99000 },
      ],
    },
    {
      code: "service",
      name: "Service",
      name_ar: "الخدمة",
      description: "Connect your team",
      description_ar: "اربط فريقك",
      features: ["menu", "ordering", "reporting"],
      prices: [
        { interval: "month", amount: 29900 },
        { interval: "year", amount: 299000 },
      ],
    },
    {
      code: "groups",
      name: "Food Halls & Groups",
      name_ar: "قاعات الطعام والمجموعات",
      description: "Custom operation",
      description_ar: "خدمة مخصصة",
      features: ["menu", "ordering", "reporting"],
      prices: [],
    },
  ],
};

test.beforeEach(async ({ page }) => {
  await page.route("**/api/billing-plans", (route) =>
    route.fulfill({ json: catalog }),
  );
});

test("pricing, selected plan, consent and honest submission states", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Yearly", exact: true }).click();
  const service = page.locator("article").filter({
    has: page.getByRole("heading", { name: "Service", exact: true }),
  });
  await expect(service).toContainText("2,990");
  await expect(service).toContainText("/ year");
  await expect(
    page.getByRole("link", { name: "Subscribe to Service", exact: true }),
  ).toHaveAttribute("href", "/subscribe?plan=service&interval=year");
  await page.locator("#contact-plan").selectOption("service");
  await expect(page.getByLabel("Interested in", { exact: true })).toHaveValue(
    "service",
  );
  await expect(page.getByLabel("Billing preference")).toHaveValue("annual");
  await page.getByLabel("Your name", { exact: true }).fill("Test Owner");
  await page.getByLabel("Work email").fill("ui@hall.example");
  await page.getByLabel("Restaurant / business").fill("Test Restaurant");
  await page.getByRole("checkbox").check();
  let payload: Record<string, unknown> = {};
  await page.route("**/api/enquiries", (route) => {
    payload = route.request().postDataJSON();
    return route.fulfill({ status: 503, json: { accepted: false } });
  });
  await page
    .getByRole("button", { name: "Request my demo", exact: true })
    .click();
  await expect(page.locator("main").getByRole("alert")).toContainText(
    "couldn’t confirm",
  );
  await expect(page.getByLabel("Work email")).toHaveValue("ui@hall.example");
  const retryKey = payload.key;
  await page.unroute("**/api/enquiries");
  await page.route("**/api/enquiries", (route) => {
    payload = route.request().postDataJSON();
    return route.fulfill({ status: 202, json: { accepted: true } });
  });
  await page
    .getByRole("button", { name: "Request my demo", exact: true })
    .click();
  await expect(page.locator("main").getByRole("status")).toContainText(
    "No subscription has been started",
  );
  expect(payload).toMatchObject({
    key: retryKey,
    plan: "service",
    billing: "annual",
    consent: true,
    language: "en",
  });
});

for (const ar of [false, true])
  test(`eligible plan discount badges ${ar ? "Arabic" : "English"}`, async ({
    page,
  }) => {
    let published = true;
    await page.route("**/api/billing-plans", (route) =>
      route.fulfill({
        json: {
          ...catalog,
          offers: published
            ? [
                {
                  id: "offer75",
                  code: "TRAYZA75",
                  title: "75% off Menu and Service",
                  title_ar: "خصم 75% على القائمة والخدمة",
                  kind: "percent",
                  value: 75,
                  plan_codes: ["menu", "service"],
                  duration: "forever",
                  months: null,
                  first_purchase: false,
                },
              ]
            : [],
        },
      }),
    );
    await page.setViewportSize({ width: 360, height: 1000 });
    await page.goto(ar ? "/?lang=ar" : "/");
    const cards = page.locator("#pricing article");
    const badge = ar ? "خصم 75%" : "75% OFF";
    for (const name of ar ? ["القائمة", "الخدمة"] : ["Menu", "Service"]) {
      const card = cards.filter({
        has: page.getByRole("heading", { name, exact: true }),
      });
      await expect(card.getByText(badge, { exact: true })).toBeVisible();
      await expect(card).toContainText("TRAYZA75");
      await expect(card).toContainText(ar ? "كل فاتورة" : "Every invoice");
    }
    await expect(cards.last().getByText(badge, { exact: true })).toHaveCount(0);
    await page
      .getByRole("button", { name: ar ? "سنوي" : "Yearly", exact: true })
      .click();
    await expect(cards.getByText(badge, { exact: true })).toHaveCount(2);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(
      (
        await new AxeBuilder({ page })
          .include("#pricing")
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    await page
      .locator("#pricing")
      .screenshot({
        path: `test-results/offer-badges-${ar ? "ar" : "en"}.png`,
      });
    published = false;
    await page.reload();
    await expect(cards.first().getByRole("link")).toBeVisible();
    await expect(cards.getByText(badge, { exact: true })).toHaveCount(0);
  });

test("guest demo completes locally without creating a real order", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") requests.push(r.url());
  });
  await page.goto("/demo");
  await page
    .getByRole("button", { name: "Add Signature burger", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Send demo order · AED 38", exact: true })
    .click();
  await expect(page.getByText("Order received", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Start preparing", exact: true })
    .click();
  await page.getByRole("button", { name: "Mark ready", exact: true }).click();
  await expect(
    page.getByText("Ready for table 08", { exact: true }),
  ).toBeVisible();
  expect(requests.filter((url) => url.includes("/api/"))).toEqual([]);
  await page.getByRole("button", { name: "Reset demo", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Send demo order · AED 0", exact: true }),
  ).toBeDisabled();
});

for (const ar of [false, true])
  test(`responsive and accessible ${ar ? "Arabic" : "English"} landing`, async ({
    page,
  }) => {
    for (const width of [360, 768, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(ar ? "/?lang=ar" : "/");
      await expect(page.locator("main")).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      expect(
        (
          await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
            .analyze()
        ).violations,
      ).toEqual([]);
      await page.screenshot({
        path: `test-results/marketing-${ar ? "ar" : "en"}-${width}.png`,
        fullPage: true,
      });
    }
    if (ar) {
      await expect(
        page.getByRole("link", { name: "اشترك في باقة القائمة", exact: true }),
      ).toHaveAttribute("href", "/subscribe?plan=menu&interval=month&lang=ar");
      await expect(page.locator("[dir=rtl]").first()).toBeVisible();
    }
  });

test("public enquiry proxy rejects cross-origin and oversized requests", async ({
  request,
}) => {
  expect(
    (
      await request.post("/api/enquiries", {
        data: {},
        headers: { Origin: "https://untrusted.example" },
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await request.post("/api/enquiries", {
        data: { message: "x".repeat(13000) },
        headers: { Origin: "http://127.0.0.1:3100" },
      })
    ).status(),
  ).toBe(413);
});
