import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const price = {
  id: "hbp_service_month",
  plan_code: "service",
  interval: "month",
  amount: 29900,
  features: ["menu", "ordering", "reporting"],
  ready: true,
};
const plan = {
  code: "service",
  name: "Service",
  name_ar: "الخدمة",
  description: "Connect your team",
  description_ar: "اربط فريقك",
  features: price.features,
  published: true,
  version: 1,
  prices: [price],
};
const account = {
  id: "hba_fixture",
  vendor_id: "vendor_fixture",
  status: "pending",
  trial_started_at: null,
  trial_end: null,
  paid_until: null,
  period_end: null,
  past_due_since: null,
  cancel_at_period_end: false,
  features: [],
  price: null,
  pending_price: null,
  sync_error: null,
  last_synced_at: null,
  location: { name: "Test restaurant", name_ar: "مطعم الاختبار" },
  invoices: [],
};
const initial = {
  mode: "sandbox",
  active_mode: "sandbox",
  admin: true,
  plans: [plan],
  offers: [],
  accounts: [account],
  locations: [
    { id: "vendor_new", name: "New restaurant", name_ar: "مطعم جديد" },
  ],
  commands: [],
  settings: { secret_configured: true, webhook_configured: true },
  pagination: { total: 1, limit: 24, offset: 0 },
};
async function mock(page: Page, data: any = initial) {
  await page.route("**/api/staff/billing", (r) => r.fulfill({ json: data }));
}
async function authenticate(page: Page) {
  await page
    .getByLabel("Reason for change", { exact: true })
    .fill("Restaurant is ready");
  await page
    .getByLabel("Your current password", { exact: true })
    .fill("fictional-password");
}

test("admin starts a 14-day trial with explicit confirmation and clears password", async ({
  page,
}) => {
  const data = structuredClone(initial);
  await mock(page, data);
  let payload: any;
  await page.route("**/api/staff/billing-save", (r) => {
    payload = r.request().postDataJSON();
    Object.assign(data.accounts[0], {
      status: "trialing",
      trial_started_at: new Date().toISOString(),
      trial_end: new Date(Date.now() + 14 * 86400000).toISOString(),
      price,
      features: price.features,
    });
    return r.fulfill({ json: { trial_started: true } });
  });
  await page.goto("/subscriptions");
  await authenticate(page);
  await page
    .getByRole("combobox", {
      name: "Choose a plan and billing period",
      exact: true,
    })
    .selectOption(price.id);
  await page
    .getByRole("button", { name: "Start 14-day trial", exact: true })
    .click();
  expect(payload).toBeUndefined();
  await expect(
    page.getByRole("region", { name: "Confirm billing action" }),
  ).toContainText("14-day trial");
  await page
    .getByRole("button", { name: "Confirm action", exact: true })
    .click();
  await expect(
    page.getByRole("status").filter({ hasText: "Saved." }),
  ).toBeVisible();
  expect(payload.command).toEqual({
    action: "trial",
    account_id: account.id,
    price_id: price.id,
  });
  expect(payload.mode).toBe("sandbox");
  await expect(
    page.getByLabel("Your current password", { exact: true }),
  ).toHaveValue("");
  await expect(
    page.getByRole("button", { name: "Start 14-day trial", exact: true }),
  ).toHaveCount(0);
  expect(
    await page.evaluate(() => JSON.stringify({ ...localStorage })),
  ).not.toContain("fictional-password");
});
test("owner sees their billing controls and retries uncertain Checkout using the same key", async ({
  page,
}) => {
  await mock(page, { ...initial, admin: false, settings: null });
  const requests: any[] = [];
  await page.route("**/api/staff/billing-save", (r) => {
    requests.push(r.request().postDataJSON());
    return r.fulfill({
      status: 409,
      json: { code: "BILLING_OPERATION_PENDING" },
    });
  });
  await page.goto("/subscriptions?account=hba_fixture");
  await expect(
    page.getByRole("button", { name: "Plans", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByLabel("Your current password", { exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("combobox", {
      name: "Choose a plan and billing period",
      exact: true,
    })
    .selectOption(price.id);
  await page
    .getByLabel("Promotion code (new subscription)", { exact: true })
    .fill("WELCOME");
  await page
    .getByRole("button", { name: "Subscribe with Stripe", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Confirm action", exact: true })
    .click();
  await expect(page.locator("main").getByRole("alert")).toContainText(
    "still being confirmed",
  );
  await page
    .getByRole("button", { name: "Confirm action", exact: true })
    .click();
  await expect.poll(() => requests.length).toBe(2);
  expect(requests[0].key).toBe(requests[1].key);
  expect(requests[0].password).toBeUndefined();
  expect(requests[0].command).toEqual({
    action: "checkout",
    account_id: account.id,
    price_id: price.id,
    promotion_code: "WELCOME",
  });
});
test("admin edits immutable prices and creates a restricted promotional code", async ({
  page,
}) => {
  await mock(page);
  const requests: any[] = [];
  await page.route("**/api/staff/billing-save", (r) => {
    requests.push(r.request().postDataJSON());
    return r.fulfill({ json: { saved: true } });
  });
  await page.goto("/subscriptions");
  await page.getByRole("button", { name: "Plans", exact: true }).click();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByLabel("Monthly price (AED)", { exact: true }).fill("349.95");
  await authenticate(page);
  await page.getByRole("button", { name: "Save plan", exact: true }).click();
  await expect.poll(() => requests.length).toBe(1);
  expect(requests[0].command).toMatchObject({
    action: "plan",
    code: "service",
    monthly: 34995,
    expected_version: 1,
  });
  await page
    .getByRole("button", { name: "Offers & coupons", exact: true })
    .click();
  await authenticate(page);
  await page.getByLabel("Promotion code", { exact: true }).fill("WELCOME");
  await page.getByLabel("English title", { exact: true }).fill("Welcome offer");
  await page.getByLabel("Arabic title", { exact: true }).fill("عرض الترحيب");
  await page
    .getByLabel("Starts (your local time)", { exact: true })
    .fill("2026-10-22T12:00");
  await page
    .getByLabel("Expires (your local time)", { exact: true })
    .fill("2026-12-31T12:00");
  await page.getByRole("checkbox", { name: "Service", exact: true }).check();
  await page
    .getByRole("checkbox", { name: "First purchase only", exact: true })
    .check();
  await page
    .getByRole("button", { name: "Create coupon", exact: true })
    .click();
  await expect.poll(() => requests.length).toBe(2);
  expect(requests[1].command).toMatchObject({
    action: "offer",
    kind: "percent",
    value: 20,
    plan_codes: ["service"],
    first_purchase: true,
    max_redemptions: 100,
  });
});
test("English and Arabic subscription screens are responsive and accessible", async ({
  page,
}) => {
  await mock(page);
  await page.goto("/subscriptions");
  await expect(
    page.getByRole("heading", { name: "Your subscriptions", exact: true }),
  ).toBeVisible();
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  expect(
    (await new AxeBuilder({ page }).include("main").analyze()).violations,
  ).toEqual([]);
  await page.getByRole("button", { name: "العربية", exact: true }).click();
  await expect(page.locator("main")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "الاشتراكات",
  );
  expect(
    (await new AxeBuilder({ page }).include("main").analyze()).violations,
  ).toEqual([]);
});
test("billing proxy rejects foreign origins and unauthenticated writes", async ({
  request,
}) => {
  expect(
    (
      await request.post("/api/staff/billing-save", {
        headers: { origin: "https://untrusted.example" },
        data: {},
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await request.post("/api/staff/billing-save", {
        headers: { origin: "http://127.0.0.1:3100" },
        data: {},
      })
    ).status(),
  ).toBe(401);
});
