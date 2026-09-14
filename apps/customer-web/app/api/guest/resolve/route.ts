import { NextRequest, NextResponse } from "next/server";
export async function POST(req: NextRequest) {
  const respond = (body: unknown, status = 200) =>
    NextResponse.json(body, {
      status,
      headers: { "Cache-Control": "no-store" },
    });
  const origin =
    process.env.HALL_WEB_ORIGIN ||
    (process.env.NODE_ENV !== "production" ? "http://localhost:3100" : "");
  if (
    !origin ||
    ![
      origin,
      ...(process.env.NODE_ENV !== "production"
        ? ["http://127.0.0.1:3100"]
        : []),
    ].includes(req.headers.get("origin") || "")
  )
    return respond({ code: "ORIGIN_NOT_ALLOWED" }, 403);
  const raw = await req.text();
  if (raw.length > 1024) return respond({ code: "INVALID_QR" }, 400);
  let token: string;
  try {
    token = JSON.parse(raw).token;
    if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token))
      throw new Error();
  } catch {
    return respond({ code: "QR_UNAVAILABLE" }, 404);
  }
  const backend =
    process.env.HALL_API_URL ||
    (process.env.NODE_ENV !== "production" ? "http://127.0.0.1:29100" : "");
  if (!backend) return respond({ code: "TEMPORARILY_UNAVAILABLE" }, 503);
  try {
    const response = await fetch(`${backend}/hall/guest/resolve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok)
      return respond(
        {
          code:
            response.status === 404
              ? "QR_UNAVAILABLE"
              : "TEMPORARILY_UNAVAILABLE",
        },
        response.status,
      );
    return respond(await response.json());
  } catch {
    return respond({ code: "TEMPORARILY_UNAVAILABLE" }, 503);
  }
}
