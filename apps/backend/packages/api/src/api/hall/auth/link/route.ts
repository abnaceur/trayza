import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { z } from "@medusajs/framework/zod";
import { MedusaError } from "@medusajs/framework/utils";
import { consumeStaffLink } from "../../../../workflows/staff-tokens";
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const parsed = z
    .object({
      kind: z.enum(["invite", "reset"]),
      token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
      password: z.string().min(12).max(128),
      firstName: z.string().trim().max(100).optional(),
    })
    .strict()
    .safeParse(req.body);
  if (!parsed.success)
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "INVALID_REQUEST");
  const { result } = await consumeStaffLink(req.scope).run({
    input: parsed.data,
  });
  res.json(result);
}
