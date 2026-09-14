export function httpsOrigin(value) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" || url.search || url.hash) throw new Error("HTTPS_ORIGIN_REQUIRED");
  return url.origin;
}
/** Read-only deployed probes. These do not certify wallets, banks, or a release. */
export async function deployedSmoke(web, api, request = fetch) {
  web = httpsOrigin(web); api = httpsOrigin(api);
  const checks = [];
  async function probe(name, url, validate, options = {}) {
    try {
      const r = await request(url, { redirect: "manual", signal: AbortSignal.timeout(15000), ...options });
      const passed = await validate(r);
      await r.body?.cancel().catch(() => {});
      checks.push({ name, passed });
    } catch { checks.push({ name, passed: false }); }
  }
  const ready = async r => {
    if (r.status !== 200 || !r.headers.get("content-type")?.includes("application/json")) return false;
    const reader = r.body?.getReader(); if (!reader) return false;
    let size = 0, body = ""; const decoder = new TextDecoder();
    try { while (true) { const part = await reader.read(); if (part.done) break; size += part.value.length; if (size > 4096) return false; body += decoder.decode(part.value, {stream:true}); } return JSON.parse(body + decoder.decode()).status === "ready"; }
    finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
  };
  await Promise.all([
    probe("customer_security_headers", `${web}/`, r => r.status === 200 &&
      /max-age=(\d+)/.test(r.headers.get("strict-transport-security") || "") &&
      Number(/max-age=(\d+)/.exec(r.headers.get("strict-transport-security"))?.[1]) >= 31536000 &&
      r.headers.get("x-content-type-options") === "nosniff" &&
      r.headers.get("referrer-policy") === "no-referrer" &&
      /frame-ancestors 'none'/.test(r.headers.get("content-security-policy") || "") &&
      !/unsafe-eval/.test(r.headers.get("content-security-policy") || "")),
    probe("customer_readiness", `${web}/api/health`, ready),
    probe("backend_readiness", `${api}/hall/status`, ready),
    probe("private_api_not_exposed", `${api}/hall/operations/payments?venue_id=probe`, r => r.status === 404),
    probe("native_store_not_exposed", `${api}/store/products`, r => r.status === 404),
    probe("unauthenticated_staff_denied", `${web}/api/staff/access`, r => r.status === 401 || r.status === 403, {method:"POST",headers:{"Content-Type":"application/json",Origin:web},body:"{}"}),
    probe("vendor_panel", `${web}/seller/login`, r => r.status === 200 && /no-store/.test(r.headers.get("cache-control") || "")),
    probe("admin_panel", `${web}/dashboard/login`, r => r.status === 200 && /no-store/.test(r.headers.get("cache-control") || "")),
  ]);
  checks.sort((a,b)=>a.name.localeCompare(b.name));
  return { passed: checks.every(c=>c.passed), checks, checked_at: new Date().toISOString(), notice:"Read-only deployment smoke checks, not payment acceptance or release sign-off." };
}
