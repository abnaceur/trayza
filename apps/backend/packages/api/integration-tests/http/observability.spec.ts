import { medusaIntegrationTestRunner } from "@medusajs/test-utils";
import { observedJob, blockNativeStore } from "../../src/lib/observability";
jest.setTimeout(90000);
medusaIntegrationTestRunner({
  inApp: true,
  env: {
    HALL_MONITOR_TOKEN: "test-monitor-token-for-isolated-http-tests-only",
  },
  testSuite: ({ api, getContainer }) => {
    it("keeps readiness minimal, protects diagnostics and records successful and failed jobs", async () => {
      const ready = await api.get("/hall/status");
      expect(ready.data).toEqual({ status: "ready" });
      expect(ready.headers["x-request-id"]).toMatch(/^[a-f\d-]{36}$/);
      expect(
        (await api.get("/hall/monitor").catch((e) => e.response)).status,
      ).toBe(401);
      const container = getContainer();
      await observedJob(container, "test-worker", async () => {});
      await observedJob(container, "test-worker", async () => {
        throw new Error("private data must not be exposed");
      });
      const response = await api.get("/hall/monitor", {
        headers: {
          Authorization:
            "Bearer test-monitor-token-for-isolated-http-tests-only",
        },
      });
      expect(response.data.workers).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            name: "test-worker",
            failures: 1,
            last_succeeded_at: expect.any(String),
            last_failed_at: expect.any(String),
          }),
        ]),
      );
      expect(JSON.stringify(response.data)).not.toContain("private data");
      expect(response.data.requests.requests).toBeGreaterThan(0);
    });
    it("blocks the alternate native checkout surface in production", () => {
      const previous = process.env.NODE_ENV;
      process.env.NODE_ENV = "production";
      try {
        const res: any = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn(),
          },
          next = jest.fn();
        blockNativeStore({} as any, res, next);
        expect(res.status).toHaveBeenCalledWith(404);
        expect(next).not.toHaveBeenCalled();
      } finally {
        process.env.NODE_ENV = previous;
      }
    });
  },
});
