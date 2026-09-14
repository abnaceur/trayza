import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
const origin = { Origin: "http://127.0.0.1:3100" };
async function inboxLink(email: string, kind: "invite" | "reset") {
  let message: { ID: string } | undefined;
  await expect
    .poll(
      async () => {
        execFileSync(process.execPath, ["scripts/backend.mjs", "mail"], {
          stdio: "pipe",
          timeout: 60000,
        });
        const inbox = await (
          await fetch("http://127.0.0.1:28025/api/v1/messages")
        ).json();
        message = inbox.messages.find(
          (m: any) =>
            m.To.some((to: any) => to.Address === email) &&
            (kind === "invite"
              ? m.Subject.includes("invitation")
              : m.Subject.includes("Reset")),
        );
        return !!message;
      },
      { timeout: 75000, intervals: [5000, 10000] },
    )
    .toBe(true);
  const detail = await (
    await fetch(`http://127.0.0.1:28025/api/v1/message/${message!.ID}`)
  ).json();
  const url = detail.Text.match(/http:\/\/localhost:3100\/staff#[^\s]+/)?.[0];
  if (!url) throw new Error("Expected local staff link");
  return url.replace("localhost", "127.0.0.1");
}
test("vendor invites a kitchen colleague, who accepts and resets their password through the real UI", async ({
  page,
  browser,
}) => {
  test.setTimeout(150000);
  const email = `browser-${randomUUID()}@hall.example`;
  const password = process.env.HALL_DEMO_PASSWORD!;
  const login = await page.request.post("/api/staff/login", {
    headers: origin,
    data: { actor: "member", email: "ember@hall.example", password },
  });
  expect(login.status()).toBe(200);
  await page.goto("/staff");
  await expect(
    page.getByRole("heading", { name: "Your team", exact: true }),
  ).toBeVisible();
  await page.getByLabel("Colleague’s email", { exact: true }).fill(email);
  await page
    .getByLabel("Role", { exact: true })
    .selectOption("kitchen_operator");
  await page
    .getByLabel("Reason for access", { exact: true })
    .fill("Pilot kitchen service");
  await page
    .getByRole("button", { name: "Send invitation", exact: true })
    .click();
  await expect(
    page.getByText("Invitation queued. Delivery status appears below.", {
      exact: true,
    }),
  ).toBeVisible();
  const inviteUrl = await inboxLink(email, "invite");
  const guest = await browser.newContext(),
    staff = await guest.newPage();
  await staff.goto(inviteUrl);
  await expect(
    staff.getByRole("heading", { name: "Complete your account setup" }),
  ).toBeVisible();
  expect(new URL(staff.url()).hash).toBe("");
  await staff
    .getByLabel("First name", { exact: true })
    .fill("Kitchen colleague");
  await staff.getByLabel("Password", { exact: true }).fill(password);
  await staff
    .getByRole("button", { name: "Confirm account", exact: true })
    .click();
  await expect(
    staff.getByRole("button", { name: "Sign in", exact: true }),
  ).toBeVisible();
  await staff.getByLabel("Email", { exact: true }).fill(email);
  await staff.getByLabel("Password", { exact: true }).fill(password);
  await staff.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    staff.getByRole("heading", { name: "Your staff account" }),
  ).toBeVisible();
  await expect(
    staff.getByText(/Your assigned workspaces.*Kitchen operator/),
  ).toBeVisible();
  await expect(
    staff.getByRole("heading", { name: "Your team", exact: true }),
  ).toHaveCount(0);
  const oldCookie = (await guest.cookies()).find(
    (c) => c.name === "hall_staff_token",
  )!;
  await staff.getByRole("button", { name: "Sign out", exact: true }).click();
  await staff.getByRole("button", { name: "Forgot password?" }).click();
  await staff.getByLabel("Email", { exact: true }).fill(email);
  await staff
    .getByRole("button", { name: "Send reset link", exact: true })
    .click();
  await expect(
    staff.getByText(
      "If the account exists, you will receive a temporary reset link.",
      { exact: true },
    ),
  ).toBeVisible();
  await staff.goto(await inboxLink(email, "reset"));
  await staff.getByRole("button", { name: "العربية", exact: true }).click();
  await staff.setViewportSize({ width: 320, height: 850 });
  expect(
    (
      await new AxeBuilder({ page: staff })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  expect(
    await staff.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await staff
    .getByLabel("كلمة المرور", { exact: true })
    .fill(`${password}-new`);
  await staff.getByRole("button", { name: "تأكيد", exact: true }).click();
  await expect(
    staff.getByRole("button", { name: "تسجيل الدخول", exact: true }),
  ).toBeVisible();
  // The browser cookie alone cannot resurrect the old backend session.
  const replay = await page.request.get(
    "http://127.0.0.1:29100/hall/staff/me",
    { headers: { Authorization: `Bearer ${oldCookie.value}` } },
  );
  expect(replay.status()).toBe(401);
  await page.reload();
  await expect(page.getByText(email, { exact: true }).first()).toBeVisible();
  await guest.close();
});
