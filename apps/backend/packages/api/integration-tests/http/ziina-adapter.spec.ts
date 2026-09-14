import { ziinaAdapter } from "../../src/lib/payments/ziina";

const config = { id: "config-a", merchant_id: "restaurant-a", mode: "test" as const };
const id = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
const payment = { id, account_id: config.merchant_id, amount: 1050, currency_code: "AED", status: "requires_payment_instrument", tip_amount: 0, redirect_url: "https://pay.ziina.com/test" };
const attempt = { id: "attempt-a", amount_fils: 1050 };

describe("staged Ziina adapter (mock HTTP only)", () => {
  it("uses the connected business account and minor units with test payments", async () => {
    const calls: any[] = [];
    const request = (async (url: any, init: any) => {
      calls.push({ url, init });
      return new Response(JSON.stringify(url.endsWith("/account")
        ? { account_id: config.merchant_id, account_type: "business", status: "active" }
        : payment), { status: 200 });
    }) as typeof fetch;
    const adapter = ziinaAdapter(config, "test-token", "test-secret", "https://ordering.example", request);
    expect(await adapter.createPaymentIntent(attempt)).toEqual({ external_id: id, checkout_url: payment.redirect_url, status: "pending" });
    const payload = JSON.parse(calls[1].init.body);
    expect(payload).toMatchObject({ amount: 1050, currency_code: "AED", test: true, allow_tips: false });
    expect(calls[0].init.headers.Authorization).toBe("Bearer test-token");
    expect(payload.success_url).toBe("https://ordering.example/payment/attempt-a");
  });
  it("does not create a payment for a different connected account", async () => {
    const request = jest.fn().mockResolvedValue(new Response(JSON.stringify({ account_id: "restaurant-b", account_type: "business", status: "active" })));
    const adapter = ziinaAdapter(config, "test-token", "test-secret", "https://ordering.example", request);
    await expect(adapter.createPaymentIntent(attempt)).rejects.toThrow("PROVIDER_MERCHANT_MISMATCH");
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("blocks live creation before making any network request", async () => {
    const request = jest.fn();
    const adapter = ziinaAdapter({ ...config, mode: "live" }, "token", "secret", "https://ordering.example", request);
    await expect(adapter.createPaymentIntent(attempt)).rejects.toThrow("ZIINA_LIVE_NOT_VALIDATED");
    expect(request).not.toHaveBeenCalled();
  });
});
