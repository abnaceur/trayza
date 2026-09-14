import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("real staff login uses HTTP-only cookies, restores account and signs out", async ({
  page,
}) => {
  const login = await page.request.post("/api/staff/login", {
    headers: { Origin: "http://127.0.0.1:3100" },
    data: {
      actor: "user",
      email: "operator@hall.example",
      password: process.env.HALL_DEMO_PASSWORD,
    },
  });
  expect(login.status()).toBe(200);
  expect(Object.hasOwn(await login.json(), "token")).toBe(false);
  const cookie = (await page.context().cookies()).find(
    (c) => c.name === "hall_staff_token",
  );
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.sameSite).toBe("Strict");
  await page.goto("/staff");
  await expect(
    page.getByRole("heading", { name: "Your staff account" }),
  ).toBeVisible();
  await expect(
    page.getByText("operator@hall.example", { exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.cookie.includes("hall_staff_token")),
  ).toBe(false);
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([
    "hall-language",
  ]);
  expect(await page.evaluate(() => localStorage.getItem("hall-language"))).toBe(
    "en",
  );
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Your staff account" }),
  ).toBeVisible();
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Sign in", exact: true }),
  ).toBeVisible();
  expect(
    (await page.context().cookies()).some((c) => c.name === "hall_staff_token"),
  ).toBe(false);
  const me = await page.request.post("/api/staff/me", {
    headers: { Origin: "http://127.0.0.1:3100" },
    data: {},
  });
  expect(me.status()).toBe(401);
});
test("staff proxy rejects foreign origins and arbitrary upstream paths", async ({
  request,
}) => {
  const csrf = await request.post("/api/staff/login", {
    headers: { Origin: "https://example.invalid" },
    data: {
      actor: "user",
      email: "fictional@hall.example",
      password: "fictional",
    },
  });
  expect(csrf.status()).toBe(403);
  const arbitrary = await request.post("/api/staff/admin-orders", {
    headers: { Origin: "http://127.0.0.1:3100" },
    data: {},
  });
  expect(arbitrary.status()).toBe(404);
});
test("staff sign-in and challenge forms work in Arabic on a narrow screen", async ({
  page,
}) => {
  await page.route("**/api/staff/*", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const operation = path.split("/").pop();
    await route.fulfill({
      status: operation === "me" ? 401 : 200,
      contentType: "application/json",
      body: JSON.stringify(
        operation === "login"
          ? { mfa_required: true, mfa_challenge: { id: "test-challenge" } }
          : {},
      ),
    });
  });
  await page.setViewportSize({ width: 320, height: 850 });
  await page.goto("/staff");
  await page.getByRole("button", { name: "العربية", exact: true }).click();
  await page
    .getByLabel("البريد الإلكتروني", { exact: true })
    .fill("fictional@hall.example");
  await page
    .getByLabel("كلمة المرور", { exact: true })
    .fill("fictional-test-password");
  await page.getByRole("button", { name: "تسجيل الدخول", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "خطوة تحقق إضافية" }),
  ).toBeVisible();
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
});

test("unfinished MFA setup can be restarted and cancelled without trapping the user", async ({
  page,
}) => {
  let pending = "pending-old";
  await page.route("**/api/staff/*", async (route) => {
    const operation = new URL(route.request().url()).pathname.split("/").pop();
    let data: unknown = {};
    if (operation === "access")
      data = {
        assignments: [],
        venues: [],
        vendors: [],
        platform_verified: false,
      };
    if (operation === "me")
      data = { user: { email: "fictional@hall.example" } };
    if (operation === "factors")
      data = {
        mfa_factors: pending ? [{ id: pending, status: "pending" }] : [],
      };
    if (operation === "cancel-setup") pending = "";
    if (operation === "enroll") {
      pending = "pending-new";
      data = { mfa_factor: { id: pending }, secret: "FICTIONAL-SETUP-KEY" };
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(data),
    });
  });
  await page.goto("/staff");
  await page
    .getByRole("button", { name: "Restart authenticator setup", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Confirm", exact: true })
    .click();
  await expect(
    page.getByLabel("Authenticator setup key", { exact: true }),
  ).toHaveValue("FICTIONAL-SETUP-KEY");
  await page.getByRole("button", { name: "Cancel setup", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Confirm", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Set up authenticator", exact: true }),
  ).toBeVisible();
});
