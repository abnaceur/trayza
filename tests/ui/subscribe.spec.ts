import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const plans = [
  {
    code: "menu",
    name: "Menu",
    name_ar: "القائمة",
    description: "Your digital menu",
    description_ar: "قائمتك الرقمية",
    features: ["menu"],
    prices: [
      { id: "menu-month", interval: "month", amount: 9900, features: ["menu"] },
      { id: "menu-year", interval: "year", amount: 99000, features: ["menu"] },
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
      {
        id: "service-month",
        interval: "month",
        amount: 29900,
        features: ["menu", "ordering", "reporting"],
      },
      {
        id: "service-year",
        interval: "year",
        amount: 299000,
        features: ["menu", "ordering", "reporting"],
      },
    ],
  },
];
const catalog = { mode: "sandbox", checkout_ready: true, plans, offers: [] };
test.beforeEach(async ({ page }) => {
  await page.route(/\/api\/staff\/(subscription-quote|billing-quote)$/, (r) => {
    const selection = r.request().postDataJSON();
    const price = plans
      .find((p) => p.code === selection.plan_code)
      ?.prices.find((p) => p.interval === selection.interval);
    if (!price) throw new Error("Unknown fixture price");
    return r.fulfill({
      json: {
        id: "a".repeat(64),
        price_id: price.id,
        amount: price.amount,
        discount: 0,
        total: price.amount,
        offer: null,
      },
    });
  });
});
const account = {
  id: "hba_test",
  vendor_id: "vendor_test",
  mode: "sandbox",
  status: "pending",
  features: [] as string[],
  price: null as any,
  period_end: null,
  location: { name: "Test restaurant", name_ar: "مطعم تجريبي" },
};
async function publicCatalog(page: Page) {
  await page.route("**/api/billing-plans", (r) => r.fulfill({ json: catalog }));
}
test("homepage subscriptions preserve the chosen plan and billing period", async ({
  page,
}) => {
  await publicCatalog(page);
  await page.goto("/");
  await expect(
    page.getByRole("link", { name: "Subscribe", exact: true }),
  ).toBeVisible();
  const link = page.getByRole("link", {
    name: "Subscribe to Menu",
    exact: true,
  });
  await expect(link).toHaveAttribute(
    "href",
    "/subscribe?plan=menu&interval=month",
  );
  await page.getByRole("button", { name: "Yearly", exact: true }).click();
  await expect(link).toHaveAttribute(
    "href",
    "/subscribe?plan=menu&interval=year",
  );
  await expect(
    page.getByText(
      "Ordering, kitchen workflows and operational reporting require Service.",
      { exact: true },
    ),
  ).toBeVisible();
});
test("new owner signs up, logs in and reaches Stripe with the chosen annual package", async ({
  page,
}) => {
  await publicCatalog(page);
  let signedIn = false;
  let signup: any, checkout: any;
  await page.route("**/api/staff/billing", (r) =>
    signedIn
      ? r.fulfill({ json: { ...catalog, accounts: [account], locations: [] } })
      : r.fulfill({ status: 401, json: {} }),
  );
  await page.route("**/api/staff/subscribe-register", (r) => {
    signup = r.request().postDataJSON();
    return r.fulfill({
      json: { account_id: account.id, mode: "sandbox", actor_type: "member" },
    });
  });
  await page.route("**/api/staff/login", (r) => {
    expect(r.request().postDataJSON().actor).toBe("member");
    signedIn = true;
    return r.fulfill({ json: { success: true } });
  });
  await page.route("**/api/staff/billing-save", (r) => {
    checkout = r.request().postDataJSON();
    return r.fulfill({
      json: { url: "https://checkout.stripe.com/c/pay/test_fixture" },
    });
  });
  await page.route("https://checkout.stripe.com/**", (r) =>
    r.fulfill({ body: "Stripe sandbox checkout" }),
  );
  await page.goto("/subscribe?plan=menu&interval=year");
  await expect(
    page.getByText(
      "Sandbox checkout — test payments only. No real money is charged.",
    ),
  ).toBeVisible();
  await page.getByLabel("Your name", { exact: true }).fill("Test Owner");
  await page
    .getByLabel("Restaurant name", { exact: true })
    .fill("Test restaurant");
  await page
    .getByLabel("Work email", { exact: true })
    .fill("fictional@example.com");
  await page
    .getByLabel("Create a password (at least 12 characters)", { exact: true })
    .fill("fictional-password-123");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account & continue" }).click();
  await expect(
    page.getByRole("heading", { name: "Review your subscription" }),
  ).toBeVisible();
  expect(signup.plan_code).toBe("menu");
  expect(signup.interval).toBe("year");
  await page
    .getByRole("button", { name: "Continue to secure Stripe checkout" })
    .click();
  await expect(page).toHaveURL(
    "https://checkout.stripe.com/c/pay/test_fixture",
  );
  expect(checkout.command).toMatchObject({
    action: "checkout",
    account_id: account.id,
    price_id: "menu-year",
  });
});
test("return URL cannot unlock features; confirmed server state does", async ({
  page,
}) => {
  await publicCatalog(page);
  const a = structuredClone(account);
  let checks = 0;
  await page.route("**/api/staff/billing", (r) =>
    r.fulfill({ json: { ...catalog, accounts: [a], locations: [] } }),
  );
  await page.route("**/api/staff/billing-save", (r) => {
    checks++;
    return r.fulfill({ json: { synced: true } });
  });
  await page.goto(
    "/subscribe?plan=menu&interval=month&account=hba_test&checkout=returned",
  );
  await expect(
    page.getByRole("heading", { name: "Confirming your payment" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Set up my menu" })).toHaveCount(
    0,
  );
  a.status = "active";
  a.features = ["menu"];
  a.price = { ...plans[0].prices[0], plan_code: "menu" };
  await page.getByRole("button", { name: "Check payment status" }).click();
  await expect(
    page.getByRole("heading", { name: "Subscription confirmed" }),
  ).toBeVisible();
  await expect(
    page.getByText("Operational reporting requires the Service plan.", {
      exact: true,
    }),
  ).toBeVisible();
  expect(checks).toBeGreaterThan(0);
});
test("cancelled checkout keeps retry available, and Arabic mobile signup is accessible", async ({
  page,
}) => {
  await publicCatalog(page);
  await page.route("**/api/staff/billing", (r) =>
    r.fulfill({ status: 401, json: {} }),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(
    "/subscribe?plan=service&interval=month&checkout=cancelled&lang=ar",
  );
  await expect(page.getByRole("main")).toHaveAttribute("dir", "rtl");
  await expect(
    page.getByText("تم إلغاء الدفع. يمكنك مراجعة باقتك والمحاولة مجدداً."),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  const audit = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  expect(audit.violations).toEqual([]);
});
test("missing webhook disables signup without losing package information", async ({
  page,
}) => {
  await page.route("**/api/billing-plans", (r) =>
    r.fulfill({ json: { ...catalog, checkout_ready: false } }),
  );
  await page.route("**/api/staff/billing", (r) =>
    r.fulfill({ status: 401, json: {} }),
  );
  await page.goto("/subscribe?plan=menu");
  await expect(
    page.getByRole("button", { name: "Create account & continue" }),
  ).toBeDisabled();
  await expect(
    page.getByText("English & Arabic digital menu", { exact: true }),
  ).toBeVisible();
});

test("existing owner sign-in preserves the subscription choice", async ({
  page,
}) => {
  await publicCatalog(page);
  let signedIn = false;
  await page.route("**/api/staff/me", (r) =>
    signedIn
      ? r.fulfill({ json: { user: { email: "owner@example.com" } } })
      : r.fulfill({ status: 401, json: {} }),
  );
  await page.route("**/api/staff/factors", (r) =>
    r.fulfill({ json: { mfa_factors: [] } }),
  );
  await page.route("**/api/staff/access", (r) =>
    r.fulfill({ json: { vendors: [], venues: [], assignments: [] } }),
  );
  await page.route("**/api/staff/login", (r) => {
    expect(r.request().postDataJSON().actor).toBe("member");
    signedIn = true;
    return r.fulfill({ json: { success: true } });
  });
  await page.route("**/api/staff/billing", (r) =>
    r.fulfill({ json: { ...catalog, accounts: [account], locations: [] } }),
  );
  const next = "/subscribe?plan=menu&interval=year&mode=sandbox";
  await page.goto(`/staff?actor=member&next=${encodeURIComponent(next)}`);
  await expect(page.getByLabel("Workspace", { exact: true })).toHaveValue(
    "member",
  );
  await page.getByLabel("Email", { exact: true }).fill("owner@example.com");
  await page.getByLabel("Password", { exact: true }).fill("fictional-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(next);
  await expect(
    page.getByRole("heading", { name: "Review your subscription" }),
  ).toBeVisible({ timeout: 20000 });
  await expect(
    page.getByRole("combobox", { name: "Plan", exact: true }),
  ).toHaveValue("menu");
  await expect(
    page.getByRole("combobox", { name: "Billing period", exact: true }),
  ).toHaveValue("year");
});

test("server discount survives signup, refresh, plan changes and cancelled checkout", async ({
  page,
}) => {
  await publicCatalog(page);
  let signedIn = false;
  let signup: any, checkout: any;
  await page.route("**/api/staff/billing", (r) =>
    signedIn
      ? r.fulfill({ json: { ...catalog, accounts: [account], locations: [] } })
      : r.fulfill({ status: 401, json: {} }),
  );
  await page.route(/\/api\/staff\/(subscription-quote|billing-quote)$/, (r) => {
    const body = r.request().postDataJSON();
    expect(body).not.toHaveProperty("amount");
    expect(body).not.toHaveProperty("discount");
    if (body.promotion_code === "EXPIRED")
      return r.fulfill({
        status: 400,
        json: { code: "BILLING_COUPON_UNAVAILABLE" },
      });
    const price = plans
      .find((p) => p.code === body.plan_code)!
      .prices.find((p) => p.interval === body.interval)!;
    return r.fulfill({
      json: {
        id: "b".repeat(64),
        price_id: price.id,
        amount: price.amount,
        discount: price.amount * 0.75,
        total: price.amount * 0.25,
        offer: {
          code: "TRAYZA75",
          duration: "forever",
          months: null,
          first_purchase: false,
        },
      },
    });
  });
  await page.route("**/api/staff/subscribe-register", (r) => {
    signup = r.request().postDataJSON();
    return r.fulfill({ json: { account_id: account.id, mode: "sandbox" } });
  });
  await page.route("**/api/staff/login", (r) => {
    signedIn = true;
    return r.fulfill({ json: { success: true } });
  });
  await page.route("**/api/staff/billing-save", (r) => {
    checkout = r.request().postDataJSON();
    return r.fulfill({
      json: { url: "https://checkout.stripe.com/c/pay/discounted" },
    });
  });
  await page.route("https://checkout.stripe.com/**", (r) =>
    r.fulfill({ body: "Stripe checkout" }),
  );
  await page.goto("/subscribe?plan=service&interval=month");
  await expect(page.locator("#subscription-billing")).toContainText(
    "AED 74.75",
  );
  await expect(page).toHaveURL(/promotion=TRAYZA75/);
  const signIn = page.getByRole("link", {
    name: "Sign in and continue",
    exact: true,
  });
  await expect(signIn).toHaveAttribute("href", /promotion%3DTRAYZA75/);
  await page.reload();
  await expect(page.getByLabel("Promotion code (optional)")).toHaveValue(
    "TRAYZA75",
  );
  await page
    .getByRole("combobox", { name: "Billing period", exact: true })
    .selectOption("year");
  await expect(page.locator("#subscription-billing")).toContainText(
    "AED 747.5",
  );
  await page
    .getByRole("combobox", { name: "Plan", exact: true })
    .selectOption("menu");
  await expect(page.locator("#subscription-billing")).toContainText(
    "AED 247.5",
  );
  await page
    .getByRole("combobox", { name: "Plan", exact: true })
    .selectOption("service");
  await page
    .getByRole("combobox", { name: "Billing period", exact: true })
    .selectOption("month");
  await page.getByLabel("Your name", { exact: true }).fill("Test owner");
  await page
    .getByLabel("Restaurant name", { exact: true })
    .fill("Test restaurant");
  await page
    .getByLabel("Work email", { exact: true })
    .fill("discount@example.com");
  await page
    .getByLabel("Create a password (at least 12 characters)")
    .fill("fictional-password-123");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account & continue" }).click();
  await expect(
    page.getByRole("heading", { name: "Review your subscription" }),
  ).toBeVisible();
  expect(signup).toMatchObject({
    promotion_code: "TRAYZA75",
    quote_id: "b".repeat(64),
  });
  await expect(page.locator("#subscription-billing")).toContainText(
    "AED 74.75",
  );
  await page
    .getByRole("button", { name: "Continue to secure Stripe checkout" })
    .click();
  await expect(page).toHaveURL("https://checkout.stripe.com/c/pay/discounted");
  expect(checkout.command).toMatchObject({
    promotion_code: "TRAYZA75",
    quote_id: "b".repeat(64),
  });
  expect(checkout.command).not.toHaveProperty("total");
  await page.goto(
    "/subscribe?plan=service&interval=month&promotion=TRAYZA75&checkout=cancelled",
  );
  await expect(page.locator("#subscription-billing")).toContainText(
    "AED 74.75",
  );
  await page.getByLabel("Promotion code (optional)").fill("EXPIRED");
  await expect(page.locator("#subscription-billing").getByRole("alert")).toContainText("This offer has expired");
  await expect(
    page.getByRole("button", { name: "Continue to secure Stripe checkout" }),
  ).toBeDisabled();
  await expect(page.locator("#subscription-billing")).not.toContainText(
    "AED 74.75",
  );
});
