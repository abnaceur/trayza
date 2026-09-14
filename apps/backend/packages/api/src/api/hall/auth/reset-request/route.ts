import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { z } from "@medusajs/framework/zod";
import { MedusaError } from "@medusajs/framework/utils";
import { issueStaffLink } from "../../../../workflows/staff-tokens";
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const parsed = z
    .object({
      email: z
        .string()
        .email()
        .max(254)
        .transform((s) => s.toLowerCase()),
      actor: z.enum(["user", "member"]),
    })
    .strict()
    .safeParse(req.body);
  if (!parsed.success)
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "INVALID_REQUEST");
  await issueStaffLink(req.scope).run({
    input: {
      kind: "reset",
      email: parsed.data.email,
      actorType: parsed.data.actor,
      actorId: "anonymous",
      mfaVerified: false,
      reason: "Password recovery requested",
    },
  });
  res.status(202).json({ accepted: true });
}
