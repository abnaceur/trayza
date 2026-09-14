import { medusaIntegrationTestRunner } from "@medusajs/test-utils";
import provisionPilot from "../../src/scripts/provision-pilot";
import { accessDb } from "../../src/lib/staff-session";
jest.setTimeout(90000);
medusaIntegrationTestRunner({
  inApp: true,
  env: {
    HALL_BOOTSTRAP_EMAIL: "owner@venue.test",
    HALL_BOOTSTRAP_PASSWORD: "isolated-bootstrap-test-password-only",
    HALL_BOOTSTRAP_VENUE_NAME: "Test hall",
    HALL_BOOTSTRAP_VENUE_NAME_AR: "قاعة اختبار",
  },
  testSuite: ({ getContainer }) => {
    it("provisions one closed empty venue and one privileged assignment, safely replays and rejects a wrong existing password", async () => {
      const container = getContainer(),
        db = accessDb(container);
      await provisionPilot({ container, args: [] } as any);
      await provisionPilot({ container, args: [] } as any);
      expect(await db("hall_venue").count("* as count").first()).toMatchObject({
        count: "1",
      });
      expect(await db("hall_venue_profile").first()).toMatchObject({
        ordering_open: false,
        name_ar: "قاعة اختبار",
      });
      expect(
        await db("hall_assignment").where({ role: "platform_admin" }),
      ).toHaveLength(1);
      expect(await db("hall_vendor")).toHaveLength(0);
      const previous = process.env.HALL_BOOTSTRAP_PASSWORD;
      process.env.HALL_BOOTSTRAP_PASSWORD =
        "wrong-bootstrap-password-with-enough-length";
      try {
        await expect(
          provisionPilot({ container, args: [] } as any),
        ).rejects.toThrow("could not be verified");
      } finally {
        process.env.HALL_BOOTSTRAP_PASSWORD = previous;
      }
    });
  },
});
