import { chromium, expect } from "@playwright/test";
import { readFile, writeFile, mkdir } from "node:fs/promises";
const root = "video/.work";
await mkdir(`${root}/raw`, { recursive: true, mode: 0o700 });
const adminCredential = JSON.parse(await readFile(".hall-secrets/stakeholder-video.json", "utf8"));
const vendorCredential = JSON.parse(await readFile(".hall-secrets/al-wahda-mall-accounts.json", "utf8")).find(x => x.email === "papa-johns@al-wahda-mall.hall.example");
const web = "http://127.0.0.1:3100", native = "http://127.0.0.1:7101";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const recordings = {}, scenes = [];
async function actor(name, mobile = false) {
  const viewport = mobile ? { width: 430, height: 840 } : { width: 1360, height: 850 };
  const context = await browser.newContext({ viewport, baseURL: web, recordVideo: { dir: `${root}/raw`, size: viewport } });
  await context.addInitScript(() => document.addEventListener("DOMContentLoaded", () => {
    const style = document.createElement("style"); style.textContent = "nextjs-portal{display:none!important} html{scroll-behavior:smooth}"; document.head.append(style);
  }));
  const page = await context.newPage(); page.setDefaultTimeout(20000);
  recordings[name] = { context, page, zero: Date.now(), mobile, video: page.video() };
  return page;
}
const admin = await actor("admin"), customer = await actor("customer", true), vendor = await actor("vendor");
async function pause(page, ms = 1100) { await page.waitForTimeout(ms); }
async function click(page, locator) { await locator.scrollIntoViewIfNeeded(); await locator.hover(); await pause(page, 500); await locator.click(); await pause(page, 650); }
async function scene(id, name, fn) {
  const r = recordings[name];
  const start = (Date.now() - r.zero) / 1000;
  await fn(r.page); await pause(r.page, 1600);
  await r.page.screenshot({ path: `${root}/${id}.png` });
  scenes.push({ id, actor: name, mobile: r.mobile, start, duration: (Date.now() - r.zero) / 1000 - start });
  await writeFile(`${root}/capture-progress.json`, JSON.stringify(scenes, null, 2));
  console.log(`Captured ${id}`);
}
let number, qrUrl, qrImage, tableName = `Demo Table ${new Date().toISOString().slice(11,19).replaceAll(":", "")}`;
try {
  const login = await admin.request.post(`${web}/api/staff/login`, { headers: { Origin: web }, data: { actor: "user", ...adminCredential } });
  if (login.status() !== 200) throw new Error(`Demo admin login failed (${login.status()})`);
  await admin.goto(`${web}/venue?venue_id=hall_al_wahda_mall`);
  await expect(admin.getByRole("button", { name: "Venue settings", exact: true })).toBeVisible();
  await scene("02-admin", "admin", async p => {
    await click(p, p.getByRole("button", { name: "Venue settings", exact: true }));
    await expect(p.getByRole("heading", { name: "Venue profile", exact: true })).toBeVisible(); await pause(p, 2200);
    await p.locator('input[name="reason"]').fill("Stakeholder development walkthrough: verify hall settings");
    await click(p, p.getByRole("button", { name: "Save venue settings", exact: true }));
    await expect(p.getByText("Changes saved.", { exact: true })).toBeVisible();
    await p.getByRole("heading", { name: "Venue profile", exact: true }).scrollIntoViewIfNeeded();
  });
  await scene("03-table", "admin", async p => {
    await click(p, p.getByRole("button", { name: "Tables & QR codes", exact: true }));
    await click(p, p.getByRole("button", { name: "Add table", exact: true }));
    const d = p.getByRole("dialog");
    await d.getByLabel("English label", { exact: true }).pressSequentially(tableName, { delay: 80 });
    await d.getByLabel("Arabic label", { exact: true }).fill("طاولة العرض");
    await d.getByLabel("Reason", { exact: true }).fill("Local stakeholder demonstration table");
    await click(p, d.getByRole("button", { name: "Save", exact: true }));
    await expect(d).not.toBeVisible();
    await p.getByLabel("Find a table", { exact: true }).fill(tableName);
  });
  await scene("04-qr", "admin", async p => {
    await click(p, p.getByRole("button", { name: "Create QR", exact: true }));
    const d = p.getByRole("dialog");
    await d.getByLabel("Reason", { exact: true }).fill("Create QR for stakeholder demo table");
    await click(p, d.getByRole("button", { name: "Confirm", exact: true })); await expect(d).not.toBeVisible();
    const card = p.locator(".ui-card").filter({ has: p.getByRole("heading", { name: tableName, exact: true }) });
    const image = card.locator("img.table-qr"); await expect(image).toBeVisible();
    qrImage = await image.getAttribute("src"); qrUrl = (await card.locator("a").first().getAttribute("href")).replace("localhost", "127.0.0.1");
  });
  await vendor.goto(`${native}/seller/login`);
  await vendor.locator('input[name="email"]').fill(vendorCredential.email);
  await vendor.locator('input[name="password"]').fill(vendorCredential.password);
  await vendor.getByRole("button", { name: "Log in", exact: true }).click();
  await vendor.getByText("Papa Johns — Al Wahda Mall", { exact: true }).click();
  await vendor.goto(`${native}/seller/food-menu`);
  await expect(vendor.getByRole("heading", { name: /Papa Johns.*menu items/ })).toBeVisible();
  await scene("05-vendor-menu", "vendor", async p => { await pause(p, 2200); await p.mouse.wheel(0, 340); await pause(p); await p.mouse.wheel(0, -340); });
  await scene("07-browse", "customer", async p => {
    await p.goto(qrUrl); await expect(p.getByRole("heading", { name: "What are you craving?" })).toBeVisible(); await pause(p, 1800);
    await click(p, p.getByRole("link", { name: "Start ordering" }));
  });
  await scene("08-filter", "customer", async p => {
    await click(p, p.getByRole("button", { name: "Categories & filters", exact: true }));
    await p.locator("#order-category-panel").getByRole("combobox").selectOption("hv_wahda_papa-johns"); await pause(p, 1600);
  });
  const catalog = await (await customer.request.get("http://127.0.0.1:29100/hall/catalog/hall_al_wahda_mall?vendor_id=hv_wahda_papa-johns")).json();
  const dish = catalog.items.find(i => i.available && /margherita/i.test(i.name) && !i.modifiers.length) || catalog.items.find(i => i.available && !i.modifiers.length);
  if (!dish) throw new Error("No available Papa Johns dish");
  await scene("09-dish", "customer", async p => {
    await p.getByRole("searchbox").fill(dish.name); await pause(p, 1300);
    await click(p, p.locator(".guest-food-card").first());
    await pause(p, 2300);
    await click(p, p.getByRole("dialog").getByRole("button", { name: /Add to basket/ }));
  });
  await scene("10-basket", "customer", async p => {
    await click(p, p.getByRole("button", { name: /Open basket, 1 item/ }));
    await p.getByRole("dialog").getByRole("radio", { name: `Bring it to ${tableName}` }).check();
    await pause(p, 2000);
  });
  await scene("11-checkout", "customer", async p => {
    const d = p.getByRole("dialog");
    await click(p, d.getByRole("button", { name: "Review checkout", exact: true }));
    await d.getByRole("checkbox").check(); await pause(p, 1400);
    await click(p, d.getByRole("button", { name: "Continue to payment", exact: true }));
    await expect(p).toHaveURL(/\/payment\//);
  });
  await scene("12-payment", "customer", async p => {
    await pause(p, 1800); await click(p, p.getByRole("button", { name: "Complete training payment", exact: true }));
    await expect(p.getByRole("heading", { name: /Order #.* is confirmed/ })).toBeVisible();
    number = (await p.getByRole("heading", { name: /Order #.* is confirmed/ }).innerText()).match(/#[A-Za-z0-9-]+/)[0];
  });
  await vendor.goto(`${native}/seller/food-orders`);
  const ticket = vendor.getByTestId("food-order-ticket").filter({ has: vendor.getByRole("heading", { name: number, exact: true }) });
  await expect(ticket).toBeVisible();
  await scene("13-receive", "vendor", async p => { await ticket.scrollIntoViewIfNeeded(); await pause(p, 2400); });
  await scene("14-prepare", "vendor", async p => {
    await click(p, ticket.getByTestId("order-accepted")); await pause(p, 1400);
    await click(p, ticket.getByTestId("order-preparing")); await pause(p, 1600);
  });
  await scene("15-ready", "vendor", async p => { await click(p, ticket.getByTestId("order-ready")); await pause(p, 1600); });
  await scene("16-delivery", "admin", async p => {
    await p.goto(`${web}/runner`);
    const order = p.locator(".ui-card").filter({ has: p.getByRole("heading", { name: tableName, exact: true }) });
    await expect(order).toBeVisible(); await click(p, order.getByRole("button", { name: "Claim 1 ready kitchens", exact: true }));
    await click(p, order.getByRole("button", { name: "Confirm delivered", exact: true }));
    await pause(p, 1400); await click(p, p.getByRole("dialog").getByRole("button", { name: "Confirm", exact: true }));
    await expect(order).not.toBeVisible();
  });
  await scene("17-tracking", "customer", async p => {
    await click(p, p.getByRole("button", { name: /Track.*receipt/i }));
    await expect(p.getByText("Complete", { exact: true })).toBeVisible(); await pause(p, 2000);
  });
  await scene("18-finance", "admin", async p => {
    await p.goto(`${web}/settlements?venue_id=hall_al_wahda_mall`);
    await expect(p.getByRole("heading", { name: "Every dirham, explained.", exact: true })).toBeVisible(); await pause(p, 2500);
    await p.getByRole("heading", { name: "Orders and refunds", exact: true }).scrollIntoViewIfNeeded(); await pause(p, 2000);
  });
  await writeFile(`${root}/demo-context.json`, JSON.stringify({ number, qrUrl, qrImage, tableName, dish: dish.name }, null, 2));
} finally {
  for (const [name, r] of Object.entries(recordings)) {
    await r.context.close(); r.path = await r.video.path();
    for (const scene of scenes.filter(s => s.actor === name)) scene.source = r.path;
  }
  await writeFile(`${root}/captures.json`, JSON.stringify(scenes, null, 2));
  await browser.close();
}
