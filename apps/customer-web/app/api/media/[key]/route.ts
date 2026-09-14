import { NextResponse } from "next/server";
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ key: string }> },
) {
  const { key } = await params;
  if (!/^[a-f0-9-]{36}\.webp$/.test(key))
    return new NextResponse(null, { status: 404 });
  const backend =
    process.env.HALL_API_URL ||
    (process.env.NODE_ENV !== "production" ? "http://127.0.0.1:29100" : "");
  if (!backend) return new NextResponse(null, { status: 503 });
  try {
    const r = await fetch(`${backend}/hall/media/${key}`, {
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok || r.headers.get("content-type") !== "image/webp")
      return new NextResponse(null, { status: 404 });
    return new NextResponse(await r.arrayBuffer(), {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse(null, { status: 503 });
  }
}
