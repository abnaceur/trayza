import { test, expect } from "@playwright/test";

test.use({ trace: "off" });
test("customer mock payment reaches native vendor queue and pickup completion reaches tracking", async ({
  browser,
}) => {
  test.setTimeout(150000);
  const password = process.env.HALL_DEMO_PASSWORD;
  if (!password)
    throw new Error(
      "Run with the local backend env file; HALL_DEMO_PASSWORD is required.",
    );
  const customer = await browser.newContext({
    baseURL: "http://127.0.0.1:3100",
    viewport: { width: 390, height: 844 },
  });
  const seller = await browser.newContext();
  customer.setDefaultTimeout(15000);
  seller.setDefaultTimeout(15000);
  try {
    const page = await customer.newPage();
    expect(
      (
        await page.request.post("/api/staff/login", {
          headers: { Origin: "http://127.0.0.1:3100" },
          data: { actor: "user", email: "venue@hall.example", password },
        })
      ).status(),
    ).toBe(200);
    await page.goto("/venue");
    const table = page.locator(".ui-card").filter({
      has: page.getByRole("heading", { name: "Table 12", exact: true }),
    });
    const qr = (await table.locator("a").getAttribute("href"))!.replace(
      "localhost",
      "127.0.0.1",
    );
    await page.goto(`${qr}?item=hfi_ember_signature&quantity=2`);
    const item = page.getByRole("dialog");
    await expect(item).toBeVisible();
    await item.getByRole("radio", { name: /Regular/ }).check();
    await item.getByRole("button", { name: /Add to basket/ }).click();
    await expect(item).not.toBeVisible();
    await page.getByRole("button", { name: "Open basket, 2 items" }).click();
    const basket = page.getByRole("dialog");
    await basket
      .getByRole("radio", { name: "I’ll collect from each kitchen" })
      .click();
    await expect(
      basket.getByRole("radio", { name: "I’ll collect from each kitchen" }),
    ).toBeChecked();
    await basket.getByRole("button", { name: "Review checkout" }).click();
    await basket.getByRole("checkbox").check();
    await basket.getByRole("button", { name: "Continue to payment" }).click();
    await expect(page).toHaveURL(/\/payment\//);
    await page
      .getByRole("button", { name: "Complete training payment", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: /Order #.* is confirmed/ }),
    ).toBeVisible();
    await page.getByRole("button", { name: /Track.*receipt/i }).click();
    await expect(page).toHaveURL(/\/track\//);
    const number = (await page.locator(".tracking-intro").textContent())?.match(
      /#[A-Za-z0-9-]+/,
    )?.[0];
    expect(number).toBeTruthy();

    const vendor = await seller.newPage();
    console.info("Workflow: customer tracking established; signing in vendor");
    await vendor.goto("http://127.0.0.1:7101/seller/login");
    await vendor.locator('input[name="email"]').fill("ember@hall.example");
    await vendor.locator('input[name="password"]').fill(password);
    await vendor.getByRole("button", { name: "Log in", exact: true }).click();
    console.info("Workflow: selecting vendor store");
    await vendor.getByText("Ember Kitchen", { exact: true }).click();
    console.info("Workflow: opening food hall orders");
    await vendor
      .getByRole("link", { name: "Food hall orders", exact: true })
      .click();
    const ticket = vendor.getByTestId("food-order-ticket").filter({
      has: vendor.getByRole("heading", { name: number!, exact: true }),
    });
    await expect(ticket).toBeVisible({ timeout: 20000 });
    console.info("Workflow: paid kitchen ticket visible");
    await expect(ticket).toContainText("2 × Ember smash burger");
    for (const status of ["accepted", "preparing", "ready", "collected"]) {
      console.info(`Workflow: ${status}`);
      await ticket.getByTestId(`order-${status}`).click();
    }
    await expect(ticket).toContainText("COLLECTED");
    await expect(page.getByText("Complete", { exact: true })).toBeVisible({
      timeout: 20000,
    });
    expect(
      (
        await vendor.request.get(
          "http://127.0.0.1:29100/hall/operations/orders?venue_id=hall_reem_mall&vendor_id=hv_reem_punjab-grill",
        )
      ).status(),
    ).toBe(403);
  } finally {
    await customer.close();
    await seller.close();
  }
});

test("Reem menus use the operational catalog and closed items cannot create demo orders", async ({
  page,
}) => {
  const response = await page.request.get(
    "http://127.0.0.1:29100/hall/catalog/hall_reem_mall",
  );
  expect(response.status()).toBe(200);
  const catalog = await response.json();
  expect(catalog.table).toBeUndefined();
  expect(catalog.venue.id).toBe("hall_reem_mall");
  await page.goto("/halls/reem-mall/punjab-grill");
  const dishes = catalog.items.filter(
    (i: { vendor_id: string }) => i.vendor_id === "hv_reem_punjab-grill",
  );
  await expect(page.locator("article")).toHaveCount(dishes.length);
  await page
    .getByRole("button", { name: "View Papad Platter", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText(
    "currently unavailable for ordering",
  );
  await expect(
    page.getByRole("button", { name: /Add to demo basket/ }),
  ).toHaveCount(0);
});
