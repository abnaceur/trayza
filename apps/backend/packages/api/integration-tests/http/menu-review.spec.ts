import { medusaIntegrationTestRunner } from "@medusajs/test-utils";
import { randomUUID } from "node:crypto";
import seed from "../../src/scripts/seed";
jest.setTimeout(180000);
medusaIntegrationTestRunner({ inApp: true, env: { HALL_REQUIRE_MENU_APPROVAL: "true" }, testSuite: ({ api, getContainer }) => {
  it("requires verified evidence and independent venue approval, then invalidates approval after content changes", async () => {
    await seed({ container: getContainer() } as any);
    const login = async (email: string, actor: string) => ({ authorization: `Bearer ${(await api.post(`/auth/${actor}/emailpass`, { email, password: process.env.HALL_DEMO_PASSWORD! })).data.token}` });
    const vendor = await login("ember@hall.example", "member"), manager = await login("venue@hall.example", "user");
    const access = (await api.get("/hall/staff/access", { headers: vendor })).data;
    const scope = { venue_id: access.vendors[0].venue_id, vendor_id: access.vendors[0].id };
    const query = new URLSearchParams(scope).toString();
    const read = async () => (await api.get(`/hall/operations/menu-review?${query}`, { headers: vendor })).data;
    const post = (body: any, headers = vendor) => api.post("/hall/operations/menu-review", { ...scope, key: randomUUID(), reason: "Integration review verification", ...body }, { headers, validateStatus: () => true });
    const draft = await read();
    const catalog = () => api.get(`/hall/catalog/${scope.venue_id}?vendor_id=${scope.vendor_id}`);
    expect((await catalog()).data.vendors[0].accepting_orders).toBe(false);
    expect((await post({ action: "submit", version: 0, content_hash: draft.snapshot.hash })).status).toBe(400);
    const submission = await post({ action: "submit", version: 0, content_hash: draft.snapshot.hash,
      evidence_reference: "Isolated test fixture approval; not a restaurant authorization",
      checklist: Object.fromEntries(draft.checks.map((check: string) => [check, true])),
    });
    expect(submission.status).toBe(200);
    const action = { action: "approve", version: submission.data.version, content_hash: draft.snapshot.hash };
    expect((await post(action)).status).toBe(403);
    expect((await post(action, manager)).status).toBe(200);
    expect((await catalog()).data.vendors[0].accepting_orders).toBe(true);
    const menu = (await api.get(`/hall/operations/menu?${query}`, { headers: vendor })).data;
    const category = menu.categories[0];
    await api.post("/hall/operations/menu", { ...scope, key: randomUUID(), reason: "Change reviewed menu content", command: {
      type: "category", id: category.id, version: category.version, name: `${category.name} updated`, name_ar: category.name_ar, position: category.position, active: category.active,
    } }, { headers: vendor });
    expect((await read()).review.status).toBe("draft");
    expect((await catalog()).data.vendors[0].accepting_orders).toBe(false);
    expect((await post(action, manager)).status).toBe(409);
  });
} });
