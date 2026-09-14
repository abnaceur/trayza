import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
const origin = process.env.HALL_LOAD_ORIGIN || "http://127.0.0.1:3100",
  u = new URL(origin);
if (
  !["127.0.0.1", "localhost"].includes(u.hostname) ||
  process.env.NODE_ENV === "production"
)
  throw new Error("This mock load rehearsal is local only");
if (!process.env.HALL_DEMO_PASSWORD)
  throw new Error("Load the isolated demo environment");
const durations = [],
  failures = [],
  orders = [];
let requests = 0;
function client() {
  let cookies = new Map();
  return async (path, body) => {
    const start = performance.now();
    try {
      const response = await fetch(origin + path, {
        method: "POST",
        headers: {
          Origin: origin,
          "Content-Type": "application/json",
          Cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join("; "),
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(20000),
      });
      for (const cookie of response.headers.getSetCookie()) {
        const pair = cookie.split(";")[0],
          index = pair.indexOf("=");
        cookies.set(pair.slice(0, index), pair.slice(index + 1));
      }
      requests++;
      durations.push(performance.now() - start);
      const data = await response.json();
      if (!response.ok)
        throw new Error(`${path}:${response.status}:${data.code || "error"}`);
      return data;
    } catch (e) {
      failures.push(String(e.message));
      throw e;
    }
  };
}
const admin = client();
await admin("/api/staff/login", {
  actor: "user",
  email: "venue@hall.example",
  password: process.env.HALL_DEMO_PASSWORD,
});
const venue = await admin("/api/staff/venue", { venue_id: "hall_courtyard" }),
  qr = venue.qr.find(
    (q) => q.table_id === "table_courtyard_12" && !q.revoked_at,
  );
if (!qr) throw new Error("Table 12 QR missing");
const token = new URL(qr.url).pathname.split("/q/")[1];
const sample = await admin("/api/guest/menu", { token });
if (sample.items.length < 500)
  throw new Error("Seed at least 500 catalog items before load rehearsal");
const staff = [];
for (const slug of ["ember", "squeeze", "crumb", "rice"]) {
  const call = client();
  await call("/api/staff/login", {
    actor: "member",
    email: `${slug}@hall.example`,
    password: process.env.HALL_DEMO_PASSWORD,
  });
  const access = await call("/api/staff/access", {});
  staff.push({ call, vendor: access.vendors[0].id });
}
const guests = Array.from({ length: 100 }, () => client());
// Warm all 100 distinct guest sessions before the timed service window.
await Promise.all(
  guests.map((call) => call("/api/guest/cart", { action: "read", token })),
);
const start = Date.now(),
  end = start + 60000;
const polling = Array.from({ length: 100 }, (_, i) =>
  (async () => {
    while (Date.now() < end) {
      try {
        await staff[i % 4].call("/api/staff/orders", {
          venue_id: "hall_courtyard",
          vendor_id: staff[i % 4].vendor,
        });
      } catch {}
      await sleep(5000);
    }
  })(),
);
const browsing = guests.map((call, i) =>
  (async () => {
    await sleep(i * 20);
    while (Date.now() < end) {
      try {
        await call("/api/guest/menu", { token });
      } catch {}
      await sleep(10000);
    }
  })(),
);
const checkouts = Array.from({ length: 20 }, (_, i) =>
  (async () => {
    await sleep(i * 3000);
    const call = guests[i];
    try {
      let view = await call("/api/guest/cart", { action: "read", token });
      view = await call("/api/guest/cart", {
        action: "replace",
        token,
        key: randomUUID(),
        cart_id: view.cart.id,
        version: view.cart.version,
        fulfillment: "table_delivery",
        items: ["ember", "squeeze", "crumb"].map((slug) => ({
          line_id: randomUUID(),
          item_id: `hfi_${slug}_signature`,
          quantity: 1,
          selected: { size: ["regular"] },
          notes: "",
        })),
      });
      view = await call("/api/guest/cart", {
        action: "prepare",
        token,
        key: randomUUID(),
        cart_id: view.cart.id,
        version: view.cart.version,
        quote_hash: view.cart.quote.quote_hash,
        contact: { name: "Load rehearsal", phone: "", email: "" },
        locale: "en",
        accept_terms: true,
      });
      const command = {
        token,
        key: randomUUID(),
        cart_id: view.cart.id,
        version: view.cart.version,
        quote_hash: view.cart.quote.quote_hash,
      };
      const attempt = await call("/api/guest/checkout", command),
        replay = await call("/api/guest/checkout", command);
      if (attempt.id !== replay.id)
        throw new Error("Duplicate checkout identity");
      const paid = await call("/api/guest/payment", {
          attempt_id: attempt.id,
          mock_outcome: "captured",
        }),
        again = await call("/api/guest/payment", {
          attempt_id: attempt.id,
          mock_outcome: "captured",
        });
      if (paid.order_id !== again.order_id || !paid.order_id)
        throw new Error("Duplicate or missing master order");
      orders.push({ attempt_id: attempt.id, master_id: paid.order_id });
    } catch (e) {
      if (!failures.includes(e.message)) failures.push(e.message);
    }
  })(),
);
await Promise.all([...polling, ...browsing, ...checkouts]);
durations.sort((a, b) => a - b);
const result = {
  scenario: {
    guest_sessions: 100,
    kitchen_polling_clients: 100,
    checkout_attempts_per_minute: 20,
    catalog_items: sample.items.length,
  },
  duration_ms: Date.now() - start,
  requests,
  successful_checkouts: orders.length,
  request_p50_ms: Math.round(
    durations[Math.floor(durations.length * 0.5)] || 0,
  ),
  request_p95_ms: Math.round(
    durations[Math.floor(durations.length * 0.95)] || 0,
  ),
  failures,
  orders,
};
await writeFile(
  process.env.HALL_LOAD_REPORT || "/tmp/hall-load-report.json",
  JSON.stringify(result, null, 2) + "\n",
  { mode: 0o600 },
);
console.log(JSON.stringify({ ...result, orders: undefined }));
if (failures.length || orders.length !== 20) process.exitCode = 1;
