import { createHash } from "node:crypto";
import { MedusaError } from "@medusajs/framework/utils";
import { accessDb } from "../staff-session";
export async function guestAttempt(
  container: any,
  credential: unknown,
  id: unknown,
) {
  if (
    typeof credential !== "string" ||
    typeof id !== "string" ||
    id.length > 100
  )
    throw new MedusaError(
      MedusaError.Types.UNAUTHORIZED,
      "GUEST_SESSION_REQUIRED",
    );
  const db = accessDb(container),
    s = await db("hall_guest_session")
      .where({
        token_hash: createHash("sha256").update(credential).digest("hex"),
      })
      .whereNull("deleted_at")
      .where("expires_at", ">", new Date())
      .first(),
    a =
      s &&
      (await db("hall_payment_attempt")
        .where({ id, session_id: s.id })
        .first());
  if (!a)
    throw new MedusaError(
      MedusaError.Types.UNAUTHORIZED,
      "GUEST_SESSION_REQUIRED",
    );
  return a;
}
