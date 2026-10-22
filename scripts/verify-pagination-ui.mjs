import { chromium, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// All staff responses are simulated; this never creates or changes live records.
const origin = process.env.CHECK_ORIGIN || 'http://127.0.0.1:3100';
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const access = { actor_key: 'pagination-test', platform_verified: false, assignments: [{ role: 'venue_admin', venueId: 'test_venue' }], venues: [{ id: 'test_venue', name: 'Test hall' }], vendors: [{ id: 'test_vendor', venue_id: 'test_venue', name: 'Test kitchen', name_ar: 'مطبخ تجريبي' }] };
const items = Array.from({ length: 55 }, (_, i) => ({ id: `item_${i}`, version: 1, category_id: 'category', name: `Dish ${String(i).padStart(2, '0')}`, name_ar: `طبق ${String(i).padStart(2, '0')}`, description: '', description_ar: '', price_fils: 2000, vat_bps: 500, price_includes_vat: true, modifiers: [], available: true, active: true }));
const categories = Array.from({ length: 30 }, (_, i) => ({ id: `category_${i}`, name: `Category ${i}`, name_ar: `فئة ${i}`, active: true, version: 1 }));
try {
  for (const [lang, width] of [['en', 1440], ['en', 390], ['ar', 390]]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    await context.addInitScript(lang => localStorage.setItem('hall-language', lang), lang);
    const page = await context.newPage(), errors = [], queries = [];
    page.setDefaultTimeout(10000);
    page.on("console", msg => { if (msg.type() === "error") console.error(msg.text()); });
    page.on('pageerror', error => { errors.push(error.message); console.error(error.message); });
    const orders = Array.from({ length: 49 }, (_, i) => ({ id: `order_${i}`, number: `PAGE-${i}`, version: 1, status: 'READY', fulfillment: 'pickup', table_label: 'Table 1', table_label_ar: 'الطاولة ١', prep_minutes: 15, placed_at: new Date().toISOString(), payment_status: 'paid', lines: [{ line_id: `line_${i}`, quantity: 1, name: 'Test dish', name_ar: 'طبق تجريبي', modifiers: [] }] }));
    await page.route('**/api/staff/*', async route => {
      const op = route.request().url().split('/').pop(), body = route.request().postDataJSON() || {};
      let result = {};
      if (op === 'access') result = access;
      if (op === 'menu') {
        queries.push(body);
        const found = items.filter(i => `${i.name} ${i.name_ar}`.includes(body.q || ''));
        result = { profile: { version: 1, name: 'Test kitchen', name_ar: 'مطبخ تجريبي', closed: false, closed_dates: [], prep_minutes: 15 }, items: found.slice(body.offset || 0, (body.offset || 0) + (body.limit || 24)), categories, assets: [], imports: [], tax_policy: { allowed_vat_bps: [500] }, pagination: { total: found.length, limit: body.limit || 24, offset: body.offset || 0 } };
      }
      if (op === 'orders') {
        const found = orders.filter(o => body.status === 'completed' ? o.status === 'COLLECTED' : o.status !== 'COLLECTED');
        result = { orders: found.slice(body.offset || 0, (body.offset || 0) + 24), pagination: { total: found.length }, totals: { active: orders.filter(o => o.status !== 'COLLECTED').length, completed: orders.filter(o => o.status === 'COLLECTED').length } };
      }
      if (op === 'order-save') { const order = orders.find(o => o.id === body.id); order.status = body.command.status; order.version++; }
      if (op === 'routing' || op === 'devices') {
        const field = op === 'routing' ? 'events' : 'devices';
        const records = Array.from({ length: 55 }, (_, i) => ({ id: `${field}_${i}`, aggregate_id: `ticket_${String(i).padStart(3, '0')}`, status: 'pending', attempts: 1, created_at: new Date().toISOString(), label: `Tablet ${i}`, online: true, last_seen_at: new Date().toISOString() }));
        result = { [field]: records.slice(body.offset || 0, (body.offset || 0) + 24), pagination: { total: records.length } };
      }
      if (op === 'heartbeat') result = { acknowledgement_seconds: 60, late_seconds: 300 };
      await route.fulfill({ json: result });
    });
    await page.goto(`${origin}/menu-management`);
    console.log('menu loaded', lang, width);
    const nav = page.getByRole('navigation', { name: lang === 'ar' ? 'صفحات النتائج' : 'Results pagination', exact: true });
    const next = () => nav.getByRole('button', { name: lang === 'ar' ? 'التالي' : 'Next', exact: true });
    await expect(page.locator('.table-grid h2')).toHaveCount(24);
    await next().click();
    await expect(page.getByRole('heading', { name: lang === 'ar' ? 'طبق 24' : 'Dish 24', exact: true })).toBeVisible();
    await next().click();
    await expect(page.locator('.table-grid h2')).toHaveCount(7);
    await expect(next()).toBeDisabled();
    const search = page.locator('input[type="search"]');
    await search.fill('54');
    await expect(page.locator('.table-grid h2')).toHaveCount(1);
    await expect(nav).toContainText(lang === 'ar' ? 'الصفحة 1 من 1' : 'Page 1 of 1');
    await expect(search).toBeFocused();
    await search.fill('not a dish');
    await expect(page.locator('.table-grid h2')).toHaveCount(0);
    await expect(next()).toBeDisabled();
    await search.fill('');
    await expect(page.locator('.table-grid h2')).toHaveCount(24);
    await page.getByRole('button', { name: lang === 'ar' ? 'الفئات' : 'Categories', exact: true }).click();
    await expect(page.locator('.table-grid h2')).toHaveCount(24);
    await next().click();
    await expect(page.locator('.table-grid h2')).toHaveCount(6);
    if (!queries.some(q => q.offset === 48 && q.limit === 24)) throw new Error('Menu did not request bounded pages');
    await page.goto(`${origin}/kitchen`);
    await expect(page.getByRole('article')).toHaveCount(24);
    console.log('kitchen ready', await nav.count());
    await next().click();
    await expect(page.getByRole('article').first()).toHaveAccessibleName('#PAGE-24');
    await next().click();
    await expect(page.getByRole('article')).toHaveCount(1);
    await page.getByRole('article').getByRole('button', { name: lang === 'ar' ? 'تأكيد الاستلام' : 'Confirm collected', exact: true }).click();
    await expect(page.getByRole('article')).toHaveCount(24);
    await expect(nav).toContainText(lang === 'ar' ? 'الصفحة 2 من 2' : 'Page 2 of 2');
    // The separately paged quick menu must survive the kitchen heartbeat.
    const menuSearch = page.locator('input[type="search"]');
    await menuSearch.fill('54');
    await expect(page.locator('select option').filter({ hasText: lang === 'ar' ? 'طبق 54' : 'Dish 54' })).toHaveCount(1);
    await page.waitForTimeout(5500);
    await expect(page.locator('select option').filter({ hasText: lang === 'ar' ? 'طبق 00' : 'Dish 00' })).toHaveCount(0);
    if (!(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))) throw new Error('Horizontal overflow');
    const axe = await new AxeBuilder({ page }).analyze();
    if (axe.violations.length) throw new Error(JSON.stringify(axe.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) }))));
    if (errors.length) throw new Error(errors.join('\n'));
    await page.goto(`${origin}/routing`);
    const routingPages = page.getByRole('navigation', { name: lang === 'ar' ? 'صفحات النتائج' : 'Results pagination', exact: true });
    await expect(routingPages).toHaveCount(2);
    await routingPages.first().getByRole('button', { name: lang === 'ar' ? 'التالي' : 'Next', exact: true }).click();
    await expect(page.getByRole('heading', { name: /cket_024/ })).toBeVisible();
    await routingPages.first().getByRole('button', { name: lang === 'ar' ? 'التالي' : 'Next', exact: true }).click();
    await expect(page.getByRole('button', { name: lang === 'ar' ? 'إعادة توجيه الطلب' : 'Retry delivery', exact: true })).toHaveCount(7);
    await expect(page.getByRole('heading', { name: 'Tablet 0', exact: true })).toBeVisible();
    if (errors.length) throw new Error(errors.join('\n'));
    console.log(`${lang} ${width}px: menu/search/category pages, final-page recovery, heartbeat, independent remote lists, accessibility passed`);
    await context.close();
  }
} finally { await browser.close(); }
