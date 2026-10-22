import { NextResponse } from "next/server";
export async function GET() {
  const origin =
    process.env.HALL_API_URL ||
    (process.env.NODE_ENV !== "production" ? "http://127.0.0.1:29100" : null);
  try {
    if (!origin) throw new Error();
    const upstream = await fetch(
      new URL("/hall/public/billing-plans", origin),
      {
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(5000),
      },
    );
    if (!upstream.ok) throw new Error();
    return NextResponse.json(await upstream.json(), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json(
      { code: "PRICING_UNAVAILABLE" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
