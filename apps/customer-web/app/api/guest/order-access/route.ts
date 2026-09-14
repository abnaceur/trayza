import { NextRequest } from "next/server";
import { guestProxy } from "../../../../lib/guest-proxy";
export async function POST(req: NextRequest) {
  return guestProxy(req, "order-access");
}
