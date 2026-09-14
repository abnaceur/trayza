import { test, expect } from "@playwright/test";
test("CSP uses a fresh nonce, blocks framing and bounds staff input", async ({
  page,
  request,
}) => {
  const response = await page.goto("/staff");
  const headers = response!.headers();
  expect(headers["content-security-policy"]).toContain(
    "frame-ancestors 'none'",
  );
  const nonce = headers["content-security-policy"].match(/'nonce-([^']+)'/)![1];
  expect(nonce.length).toBeGreaterThan(20);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(
    await page
      .locator("script[nonce]")
      .first()
      .evaluate((el: HTMLScriptElement) => el.nonce),
  ).toBe(nonce);
  const second = await request.get("/staff");
  expect(second.headers()["content-security-policy"]).not.toContain(nonce);
  const oversized = await request.post("/api/staff/login", {
    headers: { Origin: "http://127.0.0.1:3100" },
    data: { padding: "x".repeat(20000) },
  });
  expect(oversized.status()).toBe(413);
});
