import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { chromium, request, expect as baseExpect } from "@playwright/test";
const expect = baseExpect.configure({ timeout: 30000 });

// Production checks never create orders or complete MFA on behalf of the owner.
const production = process.argv.includes("--production");
const cashier = process.argv.includes("--cashier");
if (cashier && process.argv.includes("--order")) throw new Error("Use verify-cashier-ui.mjs for the local cashier order flow");
if (production && process.argv.includes("--order")) throw new Error("Production order creation is forbidden by this verifier");
const origin = production ? "https://app.trayza.tech" : "http://127.0.0.1:3100";
const secrets = production ? "/opt/production/trayza/eat-and-drink/.hall-secrets" : ".hall-secrets";
const evidence = resolve(secrets, "eat-and-drink-checks");
const source = JSON.parse(
  await readFile("data/eat-and-drink/catalog.json", "utf8"),
);
const tables = JSON.parse(
  await readFile(resolve(secrets, "eat-and-drink-tables.json"), "utf8"),
);
const credentials = JSON.parse(
  await readFile(resolve(secrets, "eat-and-drink-accounts.json"), "utf8"),
);
if (production) assert.equal(tables.origin, origin);
const http = await request.newContext({
  baseURL: origin,
  extraHTTPHeaders: { Origin: origin },
});
// Production exposes guest access only through its same-origin web proxy.
const catalogResponse = production
  ? await fetch(`${origin}/api/guest/menu`, {
      method: "POST", headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({ token: tables.tables[0].token }),
    })
  : await fetch("http://127.0.0.1:29100/hall/catalog/hall_eat_and_drink");
assert.equal(catalogResponse.status, 200);
const catalog = await catalogResponse.json();
assert.equal(catalog.venue.id, source.venueId);
assert.equal(catalog.ordering_open, !production || cashier);
assert.equal(catalog.vendors.length, 1);
if (cashier) assert.equal(catalog.vendors[0].payment_method, "cashier");
assert.equal(catalog.vendors[0].accepting_orders, !production || cashier);
const expected = source.items.filter(
  (item) =>
    !item.name.startsWith("[") &&
    item.options.some((option) => option.priceFils !== null),
);
assert.equal(catalog.items.length, expected.length);
for (const item of expected) {
  const actual = catalog.items.find((record) => record.id === item.id);
  assert.ok(actual, item.id);
  assert.equal(actual.name, item.name);
  assert.equal(actual.name_ar, item.nameAr);
  assert.equal(actual.price_includes_vat, true);
  assert.ok(actual.price_fils > 0);
  assert.equal(
    actual.price_fils,
    Math.min(
      ...item.options
        .filter((option) => option.priceFils !== null)
        .map((option) => option.priceFils),
    ),
  );
  if (item.options.length > 1)
    for (const option of item.options) {
      const modifier = actual.modifiers.find(
        (group) => group.id === "printed_option",
      );
      assert.equal(modifier.min, 1);
      const choice = modifier.options.find((value) => value.id === option.id);
      assert.equal(choice.available, option.priceFils !== null);
      if (choice.available)
        assert.equal(actual.price_fils + choice.price_fils, option.priceFils);
    }
  assert.equal(actual.image, item.image ? `/api/media/${item.image}` : null);
}
for (const item of source.items.filter((item) => !expected.includes(item)))
  assert.ok(
    !catalog.items.some((record) => record.id === item.id),
    `Unverified entry ${item.number} is orderable`,
  );
for (const asset of source.assets) {
  const response = await http.get(`/api/media/${asset.storageKey}`);
  assert.equal(response.status(), 200, asset.id);
  assert.equal(
    createHash("sha256")
      .update(await response.body())
      .digest("hex"),
    asset.sha256,
  );
}
assert.equal(tables.tables.length, 12);
assert.equal(new Set(tables.tables.map((table) => table.token)).size, 12);
for (const table of tables.tables) {
  const response = await http.post("/api/guest/resolve", {
    data: { token: table.token },
  });
  assert.equal(response.status(), 200);
  const resolved = await response.json();
  assert.equal(resolved.table.label, table.table);
  assert.equal(resolved.venue.name, source.name);
  assert.equal(resolved.ordering_open, !production || cashier);
}
console.log(
  `Verified ${expected.length} item prices/options, ${source.assets.length} image checksums and 12 QR table mappings.`,
);
const browser = await chromium.launch({ args: ["--no-sandbox"] });
await mkdir(evidence, { recursive: true });
try {
  for (const [role, credential] of Object.entries(credentials)) {
    const staff = await request.newContext({
      baseURL: origin,
      extraHTTPHeaders: { Origin: origin },
    });
    const login = await staff.post("/api/staff/login", {
      data: { actor: role === "restaurant" ? "member" : "user", ...credential },
    });
    assert.equal(login.status(), 200, `${role} login failed`);
    assert.equal(
      (await staff.post("/api/staff/me", { data: {} })).status(),
      200,
      `${role} session failed`,
    );
    if (production) {
      const access = await staff.post("/api/staff/access", {data: {}});
      assert.equal(access.status(), 200, "Owner operational access failed");
      const permissions = await access.json();
      assert.ok(JSON.stringify(permissions).includes(role === "restaurant" ? "vendor_admin" : "platform_admin"));
    }
    await staff.post("/api/staff/logout", { data: {} });
    await staff.dispose();
  }
  console.log(production ? "Verified owner restaurant/platform logins and access scopes." : "Verified restaurant, venue, kitchen and runner logins.");
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  assert.equal(
    (await page.goto(`${origin}/halls/eat-and-drink`)).status(),
    200,
  );
  await expect(
    page.getByRole("heading", { name: "Eat & Drink", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Original menu PDF/ }),
  ).toBeVisible();
  await page.screenshot({
    path: resolve(evidence, "menu-desktop.png"),
  });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    "Mobile overflow",
  );
  await page.screenshot({
    path: resolve(evidence, "menu-mobile.png"),
  });
  const pdf = await http.get("/menus/eat-and-drink.pdf");
  assert.equal(
    createHash("sha256")
      .update(await pdf.body())
      .digest("hex"),
    source.sourceSha256,
  );
  console.log("Verified desktop/mobile menu and exact original PDF.");
  if (production) {
    await page.goto(`${origin}${tables.tables[0].path}`);
    await expect(page.getByText("Table confirmed", { exact: true })).toBeVisible();
    await expect(page.getByText(cashier ? "Order here · Pay at the cashier" : "Ordering is currently paused. You can still browse the menus.", { exact: true })).toBeVisible();
    await page.screenshot({path: resolve(evidence, "qr-table-01.png")});
    console.log(cashier ? "Verified public QR arrival offers cashier ordering." : "Verified public table QR arrival clearly shows ordering paused.");
  }
  if (process.argv.includes("--order")) {
    await page.goto(`${origin}${tables.tables[0].path}`);
    await expect(
      page.getByText("Table confirmed", { exact: true }),
    ).toBeVisible();
    await page
      .locator(".guest-food-card")
      .filter({
        has: page.getByRole("heading", { name: "FULL PLATTER", exact: true }),
      })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /Add to basket/ })
      .click();
    await page.getByRole("button", { name: "Open basket, 1 items" }).click();
    await expect(
      page.getByRole("dialog").locator(".ui-breakdown .total"),
    ).toContainText("160.00");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Review checkout" })
      .click();
    await page.getByRole("dialog").getByRole("checkbox").check();
    await page.getByRole("button", { name: "Continue to payment" }).click();
    await expect(page).toHaveURL(/\/payment\//);
    await page
      .getByRole("button", { name: "Complete training payment" })
      .click();
    const confirmation = page.getByRole("heading", {
      name: /Order #\d+ is confirmed/,
    });
    await expect(confirmation).toBeVisible({ timeout: 15000 });
    const number = (await confirmation.textContent()).match(/#\d+/)[0];
    await page
      .getByRole("button", { name: "Track your order and receipt" })
      .click();
    await expect(page).toHaveURL(/\/track\//);
    await page.screenshot({
      path: resolve(evidence, "order.png"),
    });
    console.log(
      "Verified QR scan → basket → AED 160.00 mock payment → order tracking.",
    );
    const kitchen = await browser.newContext({ baseURL: origin });
    assert.equal(
      (
        await kitchen.request.post("/api/staff/login", {
          headers: { Origin: origin },
          data: { actor: "user", ...credentials.kitchen },
        })
      ).status(),
      200,
    );
    const kitchenPage = await kitchen.newPage();
    await kitchenPage.goto("/kitchen");
    const ticket = kitchenPage
      .locator(".live-ticket")
      .filter({
        has: kitchenPage.getByRole("heading", { name: number, exact: true }),
      });
    await expect(ticket).toBeVisible({ timeout: 15000 });
    for (const name of ["Accept order", "Start preparing", "Mark ready"])
      await ticket.getByRole("button", { name, exact: true }).click();
    await expect(ticket.getByText("Ready", { exact: true })).toBeVisible();
    const runner = await browser.newContext({ baseURL: origin });
    assert.equal(
      (
        await runner.request.post("/api/staff/login", {
          headers: { Origin: origin },
          data: { actor: "user", ...credentials.runner },
        })
      ).status(),
      200,
    );
    const runnerPage = await runner.newPage();
    await runnerPage.goto("/runner");
    const delivery = runnerPage
      .locator(".runner-grid .ui-card")
      .filter({ hasText: number });
    await expect(delivery).toBeVisible({ timeout: 15000 });
    await delivery
      .getByRole("button", { name: /Claim 1 ready kitchen/ })
      .click();
    await delivery
      .getByRole("button", { name: "Confirm delivered", exact: true })
      .click();
    await runnerPage
      .getByRole("dialog")
      .getByRole("button", { name: "Confirm", exact: true })
      .click();
    await expect(page.getByText("Complete", { exact: true })).toBeVisible({
      timeout: 15000,
    });
    await kitchen.close();
    await runner.close();
    console.log(
      "Verified kitchen acceptance/preparation/ready → runner delivery → completed guest tracking.",
    );
  }
} finally {
  await browser.close();
  await http.dispose();
}
