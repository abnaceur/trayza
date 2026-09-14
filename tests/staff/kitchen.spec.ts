import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
test("three kitchens, guest tracking and one runner complete a paid training order with offline action recovery", async ({
  browser,
}) => {
  test.setTimeout(180000);
  const dir = await mkdtemp(join(tmpdir(), "hall-browser-")),
    output = join(dir, "order.json");
  let fixture: any;
  try {
    await promisify(execFile)(
      process.execPath,
      ["scripts/backend.mjs", "training"],
      {
        env: { ...process.env, HALL_TRAINING_OUTPUT: output },
        maxBuffer: 4 * 1024 * 1024,
      },
    );
    fixture = JSON.parse(await readFile(output, "utf8"));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  const guest = await browser.newContext({
      baseURL: "http://127.0.0.1:3100",
      viewport: { width: 390, height: 844 },
    }),
    track = await guest.newPage();
  await track.goto(
    `/track/${fixture.master_id}#token=${fixture.tracking_token}`,
  );
  await expect(
    track.getByText(`#${fixture.number}`, { exact: true }),
  ).toBeVisible();
  await expect(track.locator(".tracking-kitchens .ui-card")).toHaveCount(3);
  for (const slug of ["ember", "squeeze", "crumb"]) {
    const context = await browser.newContext({
        baseURL: "http://127.0.0.1:3100",
        viewport: { width: 1024, height: 768 },
      }),
      page = await context.newPage();
    try {
      expect(
        (
          await page.request.post("/api/staff/login", {
            headers: { Origin: "http://127.0.0.1:3100" },
            data: {
              actor: "member",
              email: `${slug}@hall.example`,
              password: process.env.HALL_DEMO_PASSWORD!,
            },
          })
        ).status(),
      ).toBe(200);
      await page.goto("/kitchen");
      const ticket = page
        .locator(".live-ticket")
        .filter({
          has: page.getByRole("heading", {
            name: `#${fixture.number}`,
            exact: true,
          }),
        });
      await expect(ticket).toBeVisible();
      if (slug === "ember") {
        await context.setOffline(true);
        await ticket
          .getByRole("button", { name: "Accept order", exact: true })
          .click();
        await expect(page.getByRole("status")).toContainText(
          "Waiting for server confirmation",
        );
        await expect(
          ticket.getByRole("button", { name: "Start preparing" }),
        ).not.toBeVisible();
        await context.setOffline(false);
      } else
        await ticket
          .getByRole("button", { name: "Accept order", exact: true })
          .click();
      await ticket
        .getByRole("button", { name: "Start preparing", exact: true })
        .click();
      await ticket
        .getByRole("button", { name: "Mark ready", exact: true })
        .click();
      await expect(ticket.getByText("Ready", { exact: true })).toBeVisible();
      if (slug === "ember") {
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual(
          [],
        );
        await page.getByRole("button", { name: "العربية" }).click();
        await page.setViewportSize({ width: 320, height: 780 });
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual(
          [],
        );
        await page.screenshot({
          path: "docs/design/screenshots/kitchen-live-ar.png",
          fullPage: true,
        });
      }
    } finally {
      await context.close();
    }
  }
  await expect(
    track.locator(".tracking-kitchens .ui-badge").filter({ hasText: "Ready" }),
  ).toHaveCount(3, { timeout: 15000 });
  const runner = await browser.newContext({
      baseURL: "http://127.0.0.1:3100",
      viewport: { width: 390, height: 844 },
    }),
    page = await runner.newPage();
  try {
    expect(
      (
        await page.request.post("/api/staff/login", {
          headers: { Origin: "http://127.0.0.1:3100" },
          data: {
            actor: "user",
            email: "runner@hall.example",
            password: process.env.HALL_DEMO_PASSWORD!,
          },
        })
      ).status(),
    ).toBe(200);
    await page.goto("/runner");
    const delivery = page
      .locator(".runner-grid .ui-card")
      .filter({ hasText: `#${fixture.number}` });
    await expect(delivery).toBeVisible();
    await delivery
      .getByRole("button", { name: "Claim 3 ready kitchens", exact: true })
      .click();
    await expect(
      delivery.getByText("Assigned to you", { exact: true }),
    ).toHaveCount(3);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await delivery
      .getByRole("button", { name: "Confirm delivered", exact: true })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Confirm", exact: true })
      .click();
    await expect(delivery).not.toBeVisible();
  } finally {
    await runner.close();
  }
  await expect(track.getByText("Complete", { exact: true })).toBeVisible({
    timeout: 15000,
  });
  await track.getByRole("button", { name: "العربية" }).click();
  await track.setViewportSize({ width: 320, height: 780 });
  expect(
    await track.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect((await new AxeBuilder({ page: track }).analyze()).violations).toEqual(
    [],
  );
  await track.screenshot({
    path: "docs/design/screenshots/order-tracking-ar.png",
    fullPage: true,
  });
  await guest.close();
});
