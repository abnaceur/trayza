import { test, expect } from "@playwright/test";

test("changing restaurant preserves the basket until replacement is confirmed", async ({
  page,
}) => {
  test.skip(
    !process.env.HALL_TEST_DEVELOPMENT_ORDERING,
    "Requires development ordering",
  );
  const venue = "hall_al_wahda_mall";
  const token = process.env[`HALL_TEST_QR_${venue}`];
  expect(token).toBeTruthy();
  const response = await page.request.get(
    `http://127.0.0.1:29100/hall/catalog/${venue}`,
  );
  const catalog = await response.json();
  const items = catalog.items.filter(
    (i: any) =>
      i.available &&
      !i.modifiers.length &&
      catalog.vendors.some(
        (v: any) => v.id === i.vendor_id && v.accepting_orders,
      ),
  );
  const first = items[0];
  const second = items.find((i: any) => i.vendor_id !== first.vendor_id);
  expect(second).toBeTruthy();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/q/${token}?item=${first.id}`);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Add to basket/ })
    .click();
  await expect(
    page.getByRole("button", { name: /Open basket, 1 item/ }),
  ).toBeVisible();
  const mixed = await page.evaluate(
    async ({ token, second }) => {
      const call = (body: unknown) =>
        fetch("/api/guest/cart", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
      const view = await (await call({ action: "read", token })).json();
      const response = await call({
        action: "replace",
        token,
        cart_id: view.cart.id,
        version: view.cart.version,
        key: crypto.randomUUID(),
        fulfillment: view.cart.fulfillment,
        items: [
          ...view.cart.items,
          {
            line_id: crypto.randomUUID(),
            item_id: second.id,
            quantity: 1,
            selected: {},
            notes: "",
          },
        ],
      });
      return { status: response.status, body: await response.json() };
    },
    { token, second },
  );
  expect(mixed.status).toBe(400);
  expect(mixed.body.code).toBe("SINGLE_RESTAURANT_REQUIRED");
  await page.goto(`/q/${token}?item=${second.id}`);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Add to basket/ })
    .click();
  const prompt = page.getByRole("dialog", {
    name: "Start a new restaurant order?",
  });
  await expect(prompt).toBeVisible();
  await prompt.getByRole("button", { name: "Keep my basket" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Add to basket/ })
    .click();
  await prompt
    .getByRole("button", { name: "Replace basket", exact: true })
    .click();
  await expect(prompt).not.toBeVisible();
  await page.getByRole("button", { name: /Open basket, 1 item/ }).click();
  await expect(page.getByRole("dialog")).toContainText(second.name);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
