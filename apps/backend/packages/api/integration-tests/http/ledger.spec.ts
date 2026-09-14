import { medusaIntegrationTestRunner } from "@medusajs/test-utils";
import { randomUUID } from "node:crypto";
import seed from "../../src/scripts/seed";
import { trainingOrder } from "../../src/scripts/lib/training-order";
import { accessDb } from "../../src/lib/staff-session";
import { defaultPaymentSettings } from "../../src/lib/payments/schema";
import { proportionalCumulative } from "../../src/lib/ledger-math";
import { backfillLedger } from "../../src/workflows/backfill-ledger";
jest.setTimeout(180000);
const date = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dubai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
medusaIntegrationTestRunner({
  inApp: true,
  env: { HALL_DISABLE_DASHBOARDS: "true" },
  testSuite: ({ api, getContainer }) => {
    const fixture = async (
      feeTreatment: "venue" | "proportional_vendor" = "venue",
      restaurant: "ember" | "crumb" = "ember",
      direct = false,
    ) => {
      const c = getContainer();
      await seed({ container: c } as any);
      const db = accessDb(c),
        login = async (email: string, actor = "user") => ({
          authorization: `Bearer ${(await api.post(`/auth/${actor}/emailpass`, { email, password: process.env.HALL_DEMO_PASSWORD! })).data.token}`,
        }),
        admin = await login("venue@hall.example"),
        vendor = await login("ember@hall.example", "member");
      const crumbId = (
        await db("hall_food_item").where({ id: "hfi_crumb_signature" }).first()
      ).vendor_id;
      const settings = {
        ...defaultPaymentSettings(),
        service_fee_fils: 105,
        provider_fee_treatment: feeTreatment,
        vendor_overrides: {
          [crumbId]: {
            commission_bps: 1500,
            commission_fixed_fils: 0,
            destination_id: "",
          },
        },
      };
      const body = {
        venue_id: "hall_courtyard",
        key: randomUUID(),
        password: process.env.HALL_DEMO_PASSWORD!,
        reason: "Ledger integration fixture",
        command: {
          action: "save",
          provider: "mock",
          mode: "test",
          merchant_id: "",
          expected_version: 0,
          settings,
          ...(direct ? {
            vendor_id: (await db("hall_food_item").where({ id: `hfi_${restaurant}_signature` }).first()).vendor_id,
            settings: { ...settings, merchant_of_record: "restaurant", settlement_mode: "restaurant", service_fee_fils: 0, commission_bps: 0, commission_fixed_fils: 0, vendor_overrides: {} },
          } : {}),
        },
      };
      const saved = (
        await api.post("/hall/operations/payments", body, { headers: admin })
      ).data;
      for (const action of ["validate", "activate"])
        await api.post(
          "/hall/operations/payments",
          { ...body, key: randomUUID(), command: { action, id: saved.id } },
          { headers: admin },
        );
      const paid = await trainingOrder(c, "table_delivery", undefined, restaurant);
      return { c, db, admin, vendor, paid, crumbId };
    };
    it("atomically books captured vendor liabilities, fees and commission, prevents journal tampering and scopes reports", async () => {
      const { c, db, admin, vendor, paid } = await fixture(),
        order = await db("hall_master_order")
          .where({ id: paid.master_id })
          .first(),
        journal = await db("hall_ledger_journal").first();
      expect(order.amount_fils).toBe(4305);
      expect(order.quote.service_fee_fils).toBe(105);
      expect(order.quote.service_fee_vat_fils).toBe(5);
      expect(
        journal.metadata.vendors.reduce(
          (n: number, v: any) => n + v.commission_fils,
          0,
        ),
      ).toBe(420);
      const entries = await db("hall_ledger_entry");
      expect(
        entries.reduce((n, e) => n + e.debit_fils - e.credit_fils, 0),
      ).toBe(0);
      await expect(
        db("hall_ledger_entry")
          .where({ id: entries[0].id })
          .update({ debit_fils: 1 }),
      ).rejects.toThrow("LEDGER_IMMUTABLE");
      await expect(
        db.transaction(async (trx) => {
          await trx("hall_ledger_journal").insert({
            id: "unbalanced",
            venue_id: order.venue_id,
            master_id: order.id,
            kind: "capture",
            event_key: "invalid",
            amount_fils: 1,
            metadata: "{}",
            occurred_at: new Date(),
            actor_key: "test",
          });
        }),
      ).rejects.toThrow("UNBALANCED_LEDGER_JOURNAL");
      await backfillLedger(c).run({ input: {} });
      expect(await db("hall_ledger_journal")).toHaveLength(1);
      const url = `/hall/operations/settlements?venue_id=hall_courtyard&date=${date()}`;
      expect(
        (await api.get(url, { headers: admin })).data.report.difference_fils,
      ).toBe(0);
      expect(
        (await api.get(url, { headers: vendor, validateStatus: () => true }))
          .status,
      ).toBe(403);
      const ember = journal.metadata.vendors.find(
          (v: any) => v.gross_fils === 4200,
        ),
        r = (await api.get(url + `&vendor_id=${ember.id}`, { headers: vendor }))
          .data.report;
      expect(r.vendors).toHaveLength(1);
      expect(r).not.toHaveProperty("captured_fils");
      expect(r.transactions[0].amount_fils).toBe(4200);
    });
    it("reverses cumulative partial refunds exactly and reconciles provider fee corrections with compensating entries", async () => {
      const { db, admin, paid, crumbId } = await fixture("venue", "crumb"),
        dessert = await db("hall_vendor_order")
          .where({ master_id: paid.master_id, vendor_id: crumbId })
          .first();
      for (const amount of [1, 1, 2798])
        await api.post(
          "/hall/operations/refunds",
          {
            master_id: paid.master_id,
            key: randomUUID(),
            reason: "Cumulative dessert refund",
            allocations: [
              {
                vendor_order_id: dessert.id,
                line_id: dessert.lines[0].line_id,
                amount_fils: amount,
              },
            ],
            service_fee_fils: 0,
          },
          { headers: admin },
        );
      const refunds = await db("hall_ledger_journal").where({ kind: "refund" });
      expect(refunds).toHaveLength(3);
      expect(
        refunds.reduce((n, j) => n + j.metadata.vendors[0].commission_fils, 0),
      ).toBe(420);
      expect(
        refunds.reduce((n, j) => n + j.metadata.vendors[0].vat_fils, 0),
      ).toBe(dessert.lines[0].vat_fils);
      for (const fee of [267, 200])
        await api.post(
          "/hall/operations/provider-statements",
          {
            master_id: paid.master_id,
            key: randomUUID(),
            captured_fils: 2905,
            refunded_fils: 2800,
            provider_fee_fils: fee,
            net_fils: 105 - fee,
            reference: `provider-fee-${fee}`,
            reason: "Provider statement reconciliation",
          },
          { headers: admin },
        );
      const report = (
        await api.get(
          `/hall/operations/settlements?venue_id=hall_courtyard&date=${date()}`,
          { headers: admin },
        )
      ).data.report;
      expect(report).toMatchObject({
        captured_fils: 2905,
        refunded_fils: 2800,
        venue_commission_fils: 0,
        venue_service_fee_fils: 105,
        venue_provider_fee_fils: 200,
        vendor_net_fils: 0,
        provider_net_fils: -95,
        difference_fils: 0,
      });
      expect(
        await db("hall_ledger_journal").where({ kind: "provider_fee" }),
      ).toHaveLength(2);
      expect(report.vendors.find((v: any) => v.id === crumbId)).toMatchObject({
        net_fils: 0,
        vat_fils: 0,
      });
    });
    it("allocates cumulative provider fees to vendors without losing a fil across corrections", async () => {
      const { admin, paid } = await fixture("proportional_vendor");
      for (const fee of [1, 2, 160, 159])
        await api.post(
          "/hall/operations/provider-statements",
          {
            master_id: paid.master_id,
            key: randomUUID(),
            captured_fils: 4305,
            refunded_fils: 0,
            provider_fee_fils: fee,
            net_fils: 4305 - fee,
            reference: `allocation-${fee}`,
            reason: "Allocate provider fees from statement",
          },
          { headers: admin },
        );
      const report = (
        await api.get(
          `/hall/operations/settlements?venue_id=hall_courtyard&date=${date()}`,
          { headers: admin },
        )
      ).data.report;
      expect(report).toMatchObject({
        vendor_net_fils: 3621,
        provider_net_fils: 4146,
        venue_provider_fee_fils: 0,
        difference_fils: 0,
      });
      expect(
        report.vendors.reduce(
          (n: number, v: any) => n + v.provider_fee_fils,
          0,
        ),
      ).toBe(159);
      expect(
        report.transactions
          .filter((j: any) => j.kind === "provider_fee")
          .map((j: any) => j.amount_fils)
          .sort((a: number, b: number) => a - b),
      ).toEqual([-1, 1, 1, 158]);
    });
    it("locks finished statements immutably and refuses to close the current Dubai service day", async () => {
      const { db, admin } = await fixture(),
        body = {
          venue_id: "hall_courtyard",
          date: date(),
          key: randomUUID(),
          reason: "Daily close rehearsal",
        };
      expect(
        (
          await api.post("/hall/operations/settlements", body, {
            headers: admin,
            validateStatus: () => true,
          })
        ).status,
      ).toBe(409);
      body.date = "2026-01-01";
      const r = (
        await api.post("/hall/operations/settlements", body, { headers: admin })
      ).data;
      expect(
        (
          await api.post("/hall/operations/settlements", body, {
            headers: admin,
          })
        ).data.id,
      ).toBe(r.id);
      await expect(
        db("hall_settlement_period")
          .where({ id: r.id })
          .update({ statement: "{}" }),
      ).rejects.toThrow("LEDGER_IMMUTABLE");
      for (const total of [1, 17, 103, 999]) {
        let sum = 0;
        for (let i = 0; i < 103; i++)
          sum +=
            proportionalCumulative(total, i + 1, 103) -
            proportionalCumulative(total, i, 103);
        expect(sum).toBe(total);
      }
    });
    it("reconciles direct restaurant captures, fees and refunds without mall liabilities", async () => {
      const { db, admin, paid } = await fixture("venue", "ember", true);
      const vendorOrder = await db("hall_vendor_order").where({ master_id: paid.master_id }).first();
      const config = await db("hall_payment_configuration").where({ active: true }).first();
      expect((await api.get("/hall/public/policies")).data.policy).toBeNull();
      const policy = (await api.get(`/hall/public/policies?configuration_id=${config.id}`)).data.policy;
      expect(policy.merchant).toBe(config.settings.merchant_legal_name);
      expect(policy).not.toHaveProperty("secret");
      expect((await api.get("/hall/public/policies?configuration_id=missing")).data.policy).toBeNull();
      const report = async () => (await api.get(`/hall/operations/settlements?venue_id=hall_courtyard&date=${date()}`, {headers: admin})).data.report;
      expect(await report()).toMatchObject({ vendor_net_fils: 0, provider_net_fils: 0, restaurant_direct_net_fils: 4200, restaurant_direct_difference_fils: 0, bank_settlement_verified: false });
      for (const fee of [100, 80]) await api.post("/hall/operations/provider-statements", {
        master_id: paid.master_id, key: randomUUID(), captured_fils: 4200, refunded_fils: 0,
        provider_fee_fils: fee, net_fils: 4200 - fee, reference: `direct-${fee}`, reason: "Direct merchant statement fixture",
      }, {headers: admin});
      await api.post("/hall/operations/refunds", {
        master_id: paid.master_id, key: randomUUID(), reason: "Direct merchant partial refund",
        allocations: [{vendor_order_id: vendorOrder.id, line_id: vendorOrder.lines[0].line_id, amount_fils: 1000}], service_fee_fils: 0,
      }, {headers: admin});
      expect(await report()).toMatchObject({ vendor_net_fils: 0, provider_net_fils: 0, restaurant_direct_net_fils: 3120, restaurant_direct_provider_net_fils: 3120, restaurant_direct_difference_fils: 0 });
      expect(await db("hall_ledger_entry").whereIn("account", ["vendor_payable", "provider_receivable", "venue_commission", "provider_fee_expense"])).toHaveLength(0);
    });
  },
});
