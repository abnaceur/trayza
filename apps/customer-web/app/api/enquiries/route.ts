import { NextRequest, NextResponse } from "next/server";
import { boundedBody } from "../../../lib/bounded-body";
const respond = (accepted: boolean, status: number) =>
  NextResponse.json(
    { accepted },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
        ...(status === 429 ? { "Retry-After": "900" } : {}),
      },
    },
  );
export async function POST(request: NextRequest) {
  const configured = [
    process.env.HALL_WEB_ORIGIN,
    process.env.HALL_MARKETING_ORIGIN,
  ].filter(Boolean);
  const origins = [
    ...configured,
    ...(process.env.NODE_ENV !== "production"
      ? ["http://localhost:3100", "http://127.0.0.1:3100"]
      : []),
  ];
  if (!origins.includes(request.headers.get("origin") || ""))
    return respond(false, 403);
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return respond(false, 415);
  let body: unknown;
  try {
    body = JSON.parse(await boundedBody(request, 12000));
  } catch (error) {
    return respond(
      false,
      (error as Error).message === "REQUEST_TOO_LARGE" ? 413 : 400,
    );
  }
  const backend =
    process.env.HALL_API_URL ||
    (process.env.NODE_ENV !== "production" ? "http://127.0.0.1:29100" : "");
  if (!backend) return respond(false, 503);
  try {
    const response = await fetch(`${backend}/hall/public/enquiries`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok)
      return respond(
        false,
        [400, 409, 429].includes(response.status) ? response.status : 503,
      );
    const result = await response.json();
    return respond(
      result.accepted === true,
      result.accepted === true ? 202 : 503,
    );
  } catch {
    return respond(false, 503);
  }
}
