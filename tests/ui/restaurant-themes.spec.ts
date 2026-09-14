import { test, expect } from "@playwright/test";
import { qrPrintDocument } from "../../apps/customer-web/lib/qr-print";
import AxeBuilder from "@axe-core/playwright";
import { createRequire } from "node:module";
test.use({ trace: "off" });
test("vendor theme setup previews every theme in mobile and RTL and publishes to the customer", async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  const headers = { Origin: "http://127.0.0.1:3100" };
  expect(
    (
      await page.request.post("/api/staff/login", {
        headers,
        data: {
          actor: "member",
          email: "ember@hall.example",
          password: process.env.HALL_DEMO_PASSWORD,
        },
      })
    ).status(),
  ).toBe(200);
  const access = await (
    await page.request.post("/api/staff/access", { headers, data: {} })
  ).json();
  const vendor = access.vendors.find((v: { name: string }) =>
    /ember/i.test(v.name),
  );
  const scope = { venue_id: vendor.venue_id, vendor_id: vendor.id };
  const read = async () =>
    (
      await page.request.post("/api/staff/menu", { headers, data: scope })
    ).json();
  const original = await read();
  await page.goto("/menu-management");
  await page.getByRole("button", { name: "Appearance", exact: true }).click();
  const editor = page.getByRole("region", { name: "Restaurant appearance" });
  await expect(editor).toBeVisible();
  for (const name of ["Fresh", "Street", "Signature", "Café"]) {
    await editor.getByRole("radio", { name: new RegExp(name) }).check();
    for (const width of [320, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
  }
  await editor.getByRole("button", { name: "معاينة العربية" }).click();
  await expect(editor.locator(".appearance-preview")).toHaveAttribute(
    "dir",
    "rtl",
  );
  expect(
    (
      await new AxeBuilder({ page }).include(".appearance-editor").analyze()
    ).violations.filter((v) =>
      ["serious", "critical"].includes(v.impact || ""),
    ),
  ).toEqual([]);
  await editor
    .getByRole("button", { name: "Save theme draft", exact: true })
    .click();
  await expect
    .poll(async () => (await read()).profile.appearance_draft.theme)
    .toBe("cafe");
  expect((await read()).profile.appearance).toEqual(
    original.profile.appearance,
  );
  await editor.getByRole("checkbox").check();
  await editor
    .getByRole("button", { name: "Publish theme", exact: true })
    .click();
  await expect
    .poll(async () => (await read()).profile.appearance.theme)
    .toBe("cafe");
  const guest = await browser.newPage();
  try {
    await guest.goto(
      `http://127.0.0.1:3100/halls/${vendor.venue_id}/${vendor.id}`,
    );
    await expect(guest.locator('[data-layout="cafe"]')).toBeVisible();
    for (const width of [320, 390, 768, 1440]) {
      await guest.setViewportSize({ width, height: 900 });
      expect(
        await guest.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    await guest.screenshot({
      path: "docs/design/screenshots/restaurant-cafe-theme.png",
      fullPage: false,
    });
  } finally {
    await guest.close();
    const current = await read();
    await page.request.post("/api/staff/menu-save", {
      headers,
      data: {
        ...scope,
        key: crypto.randomUUID(),
        reason: "Restore demo theme after browser verification",
        command: {
          type: "appearance",
          version: current.profile.version,
          appearance: {
            theme: "fresh",
            accent_color: "#245b46",
            logo_id: null,
            cover_id: null,
            ...original.profile.appearance,
            theme_version: undefined,
          },
          publish: true,
          image_rights: true,
        },
      },
    });
  }
});
test("native vendor setup loads and uploads an owned cover image", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:7101/seller/login");
  await page.locator('input[name="email"]').fill("ember@hall.example");
  await page
    .locator('input[name="password"]')
    .fill(process.env.HALL_DEMO_PASSWORD!);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await page.getByText("Ember Kitchen", { exact: true }).click();
  // Older/incomplete asset records must not take down the entire vendor page.
  await page.route("**/hall/operations/menu?*", async (route) => {
    const response = await route.fetch();
    const menu = await response.json();
    await route.fulfill({ response, json: { ...menu, assets: [null, { id: "legacy-image", url: null }, ...(menu.assets || [])] } });
  });
  await page.getByRole("link", { name: "Food hall menu", exact: true }).click();
  const editor = page.getByRole("region", { name: "Restaurant appearance" });
  await expect(editor).toBeVisible();
  await expect(page.getByText("An unexpected error occurred while rendering this page.")).toHaveCount(0);
  await editor
    .getByLabel("Cover image", { exact: true })
    .setInputFiles("apps/customer-web/public/icons/hall-192.png");
  await expect(
    editor.locator(".appearance-preview header > img"),
  ).toBeVisible();
  await expect
    .poll(async () =>
      editor
        .locator(".appearance-preview header > img")
        .evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBeGreaterThan(0);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
test("QR print artwork escapes labels, preserves links and rejects unsafe image URLs", async ({
  page,
}) => {
  const cards = [
    {
      label: "Table <12>",
      labelAr: "طاولة ١٢",
      image: await createRequire(import.meta.url)("../../apps/backend/node_modules/qrcode").toDataURL("https://order.example/q/real-token", { margin: 4, width: 600 }),
      url: "https://order.example/q/real-token",
    },
  ];
  const html = qrPrintDocument({
    venue: "Mall & Hall",
    venueAr: "القاعة",
    format: "tent",
    cards,
  });
  expect(html).toContain("Mall &amp; Hall");
  expect(html).toContain("Table &lt;12&gt;");
  expect(html).toContain("https://order.example/q/real-token");
  await page.setContent(html);
  await expect(page.locator("article")).toHaveCount(2);
  await expect(page.getByText("Fold here", { exact: false })).toBeVisible();
  expect(
    await page
      .locator("article")
      .first()
      .evaluate((el) => el.scrollHeight <= el.clientHeight),
  ).toBe(true);
  expect(() =>
    qrPrintDocument({
      venue: "Mall",
      venueAr: "",
      format: "sticker",
      cards: [{ ...cards[0], url: "javascript:alert(1)" }],
    }),
  ).toThrow();
  await page.setContent(qrPrintDocument({ venue: "Al Reem Mall", venueAr: "الريم مول", format: "sticker", cards: [{ ...cards[0], label: "Table 12" }] }));
  expect(await page.locator("article").evaluate((el) => el.scrollHeight <= el.clientHeight)).toBe(true);
  await page.locator("article").screenshot({ path: "docs/design/screenshots/qr-theme-preview.png" });
});
