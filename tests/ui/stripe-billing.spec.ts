import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const initial = {
  mode: "sandbox",
  version: 0,
  key_id: "",
  secret_configured: false,
  webhook_configured: false,
  storage_ready: true,
  updated_at: null,
};
const secret = "sk_test_" + "a".repeat(32);
const webhook = "whsec_" + "b".repeat(32);

test("saves write-only credentials, clears sensitive inputs, and supports deliberate removal", async ({
  page,
}) => {
  let settings = { ...initial };
  const requests: any[] = [];
  await page.route("**/api/staff/stripe-billing", (route) =>
    route.fulfill({ json: settings }),
  );
  await page.route("**/api/staff/stripe-billing-save", (route) => {
    const body = route.request().postDataJSON();
    requests.push(body);
    settings = {
      ...settings,
      version: settings.version + 1,
      key_id: body.command.key_id || "",
      secret_configured: body.command.action === "save",
      webhook_configured: body.command.action === "save",
    };
    return route.fulfill({ json: { version: settings.version } });
  });
  await page.goto("/billing-settings");
  await page
    .getByLabel("Key ID (optional)", { exact: true })
    .fill("mk_fixture");
  await page.getByLabel("Sandbox secret key", { exact: true }).fill(secret);
  await page
    .getByLabel("Webhook signing secret (optional)", { exact: true })
    .fill(webhook);
  await page
    .getByLabel("Reason for change", { exact: true })
    .fill("Configure sandbox");
  await page
    .getByLabel("Your current password", { exact: true })
    .fill("fictional-password");
  await page
    .getByRole("button", { name: "Save sandbox settings", exact: true })
    .click();
  await expect(
    page.getByRole("status").filter({ hasText: "Settings saved" }),
  ).toContainText("Settings saved");
  await expect(
    page.getByLabel("Sandbox secret key", { exact: true }),
  ).toHaveValue("");
  await expect(
    page.getByLabel("Your current password", { exact: true }),
  ).toHaveValue("");
  await expect(
    page.getByLabel("Webhook signing secret (optional)", { exact: true }),
  ).toHaveValue("");
  expect(requests[0].command).toEqual({
    action: "save",
    key_id: "mk_fixture",
    secret,
    webhook_secret: webhook,
  });
  const local = await page.evaluate(() => JSON.stringify({ ...localStorage }));
  expect(local).not.toContain(secret);
  expect(local).not.toContain("fictional-password");
  await page
    .getByRole("button", { name: "Remove saved credentials", exact: true })
    .click();
  await expect(
    page.getByText("This does not revoke", { exact: false }),
  ).toBeVisible();
  await page
    .getByLabel("Reason for change", { exact: true })
    .fill("Remove old connection");
  await page
    .getByLabel("Your current password", { exact: true })
    .fill("fictional-password");
  await page
    .getByRole("button", { name: "Confirm removal", exact: true })
    .click();
  await expect(
    page.getByRole("status").filter({ hasText: "Settings saved" }),
  ).toContainText("Settings saved");
  expect(requests[1].command).toEqual({ action: "clear" });
});

test("retains retry identity after uncertainty and requires reload after a conflict", async ({
  page,
}) => {
  await page.route("**/api/staff/stripe-billing", (route) =>
    route.fulfill({ json: initial }),
  );
  const requests: any[] = [];
  await page.route("**/api/staff/stripe-billing-save", (route) => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({
      status: requests.length === 1 ? 503 : 409,
      json: { code: "FAILED" },
    });
  });
  await page.goto("/billing-settings");
  await page.getByLabel("Sandbox secret key", { exact: true }).fill(secret);
  await page
    .getByLabel("Reason for change", { exact: true })
    .fill("Configure sandbox");
  await page
    .getByLabel("Your current password", { exact: true })
    .fill("fictional-password");
  await page
    .getByRole("button", { name: "Save sandbox settings", exact: true })
    .click();
  await expect(page.locator("main").getByRole("alert")).toContainText(
    "could not confirm",
  );
  await page
    .getByRole("button", { name: "Save sandbox settings", exact: true })
    .click();
  await expect(page.locator("main").getByRole("alert")).toContainText(
    "Settings changed",
  );
  expect(requests[0].key).toBe(requests[1].key);
  await expect(
    page.getByRole("button", { name: "Save sandbox settings", exact: true }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Reload settings", exact: true })
    .click();
  await expect(
    page.getByLabel("Sandbox secret key", { exact: true }),
  ).toHaveValue("");
});

test("handles denied access, missing encryption, mobile layouts and Arabic accessibly", async ({
  page,
}) => {
  await page.route("**/api/staff/stripe-billing", (route) =>
    route.fulfill({ status: 403, json: {} }),
  );
  await page.goto("/billing-settings");
  await expect(page.locator("main").getByRole("alert")).toContainText(
    "platform administrator",
  );
  await expect(
    page.getByLabel("Sandbox secret key", { exact: true }),
  ).toHaveCount(0);
  await page.unroute("**/api/staff/stripe-billing");
  await page.route("**/api/staff/stripe-billing", (route) =>
    route.fulfill({ json: { ...initial, storage_ready: false } }),
  );
  await page
    .getByRole("button", { name: "Reload settings", exact: true })
    .click();
  await expect(page.locator("main").getByRole("alert")).toContainText(
    "Encrypted storage is unavailable",
  );
  await expect(
    page.getByRole("button", { name: "Save sandbox settings", exact: true }),
  ).toBeDisabled();
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  }
  expect(
    (await new AxeBuilder({ page }).include("main").analyze()).violations,
  ).toEqual([]);
  await page.getByRole("button", { name: "العربية", exact: true }).click();
  await expect(page.locator("main")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "إعدادات فوترة Stripe",
  );
  expect(
    (await new AxeBuilder({ page }).include("main").analyze()).violations,
  ).toEqual([]);
});

test("proxy rejects foreign origins and unauthenticated credential writes", async ({
  request,
}) => {
  const payload = { password: "fictional-password", secret };
  expect(
    (
      await request.post("/api/staff/stripe-billing-save", {
        headers: { origin: "https://untrusted.example" },
        data: payload,
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await request.post("/api/staff/stripe-billing-save", {
        headers: { origin: "http://127.0.0.1:3100" },
        data: payload,
      })
    ).status(),
  ).toBe(401);
});
