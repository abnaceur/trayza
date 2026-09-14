import { medusaIntegrationTestRunner } from "@medusajs/test-utils";
import { randomUUID } from "node:crypto";
import { Modules } from "@medusajs/framework/utils";
import seed from "../../src/scripts/seed";
import { trainingOrder } from "../../src/scripts/lib/training-order";
import { accessDb } from "../../src/lib/staff-session";
import { defaultPaymentSettings } from "../../src/lib/payments/schema";
import { HALL_ACCESS } from "../../src/modules/hall-access";
import HallAccessService from "../../src/modules/hall-access/service";
jest.setTimeout(180000);
medusaIntegrationTestRunner({
  inApp: true,
  env: { HALL_DISABLE_DASHBOARDS: "true" },
  testSuite: ({ api, getContainer }) => {
    it("requires matching live evidence, independent review, idempotency and immutable records", async () => {
      const c = getContainer();
      await seed({ container: c } as any);
      const db = accessDb(c),
        paid = await trainingOrder(c);
      const login = async (email: string, actor = "user") => ({
        authorization: `Bearer ${(await api.post(`/auth/${actor}/emailpass`, { email, password: process.env.HALL_DEMO_PASSWORD! })).data.token}`,
      });
      const admin = await login("venue@hall.example"),
        vendor = await login("ember@hall.example", "member");
      const email = `reviewer-${randomUUID()}@hall.example`,
        user = await c.resolve(Modules.USER).createUsers({ email }),
        auth = c.resolve(Modules.AUTH);
      const identity = await auth.register("emailpass", {
        body: { email, password: process.env.HALL_DEMO_PASSWORD! },
      });
      await auth.updateAuthIdentities({
        id: identity.authIdentity!.id,
        app_metadata: { user_id: user.id },
      });
      await c
        .resolve<HallAccessService>(HALL_ACCESS)
        .createHallAssignments({
          actor_type: "user",
          actor_id: user.id,
          role: "venue_admin",
          venue_id: "hall_courtyard",
          created_by: "test",
        });
      const reviewer = await login(email);
      // Synthetic evidence exists only in this isolated test database; no provider calls or live activation.
      await db("hall_payment_configuration").insert({
        id: "bank-config",
        venue_id: "hall_courtyard",
        version: 1,
        provider: "tap",
        mode: "live",
        active: false,
        merchant_id: "synthetic",
        secret_reference: "HALL_TAP_SECRET_SYNTHETIC_BANK_TEST",
        secret_fingerprint: "synthetic-test-only",
        settings: JSON.stringify(defaultPaymentSettings()),
        checks: "{}",
        created_by: "test",
      });
      const order = await db("hall_master_order")
        .where({ id: paid.master_id })
        .first();
      await db("hall_provider_statement").insert({
        id: "bank-statement",
        venue_id: "hall_courtyard",
        master_id: order.id,
        provider: "tap",
        configuration_id: "bank-config",
        external_id: "synthetic",
        captured_fils: order.amount_fils,
        refunded_fils: 0,
        provider_fee_fils: 100,
        net_fils: order.amount_fils - 100,
        reference: "synthetic-statement",
        observed_at: new Date(),
        recorded_by: "test",
        reason: "Synthetic bank verification test",
        command_key: randomUUID(),
        request_hash: "test",
      });
      const body = {
        venue_id: "hall_courtyard",
        key: randomUUID(),
        password: process.env.HALL_DEMO_PASSWORD!,
        reason: "Synthetic bank evidence only",
        command: {
          action: "record",
          configuration_id: "bank-config",
          statement_ids: ["bank-statement"],
          amount_fils: order.amount_fils - 100,
          reference: "synthetic-bank",
          evidence_reference: "restricted-store/test-only",
          evidence_sha256: "a".repeat(64),
          paid_at: new Date(Date.now() - 1000).toISOString(),
        },
      };
      const send = (data: any, headers = admin) =>
        api.post("/hall/operations/bank-settlements", data, {
          headers,
          validateStatus: () => true,
        });
      expect((await send(body, vendor)).status).toBe(403);
      expect(
        (await send({ ...body, command: { ...body.command, amount_fils: 1 } }))
          .status,
      ).toBe(409);
      const recorded = await send(body);
      expect(recorded.status).toBe(200);
      expect(recorded.data.status).toBe("pending");
      expect((await send(body)).data.id).toBe(recorded.data.id);
      expect((await send({ ...body, key: randomUUID() })).status).toBe(409);
      const review = {
        ...body,
        key: randomUUID(),
        command: {
          action: "review",
          id: recorded.data.id,
          decision: "verified",
        },
      };
      expect((await send(review)).status).toBe(409);
      expect((await send(review, reviewer)).status).toBe(200);
      expect((await send(review, reviewer)).data.status).toBe("verified");
      expect(
        (
          await send(
            {
              ...review,
              key: randomUUID(),
              command: { ...review.command, decision: "rejected" },
            },
            reviewer,
          )
        ).status,
      ).toBe(200);
      await expect(
        db("hall_bank_settlement")
          .where({ id: recorded.data.id })
          .update({ amount_fils: 1 }),
      ).rejects.toThrow("BANK_EVIDENCE_IMMUTABLE");
      expect(
        await db("hall_payment_audit").where(
          "event",
          "like",
          "bank_settlement.%",
        ),
      ).toHaveLength(3);
    });
  },
});
