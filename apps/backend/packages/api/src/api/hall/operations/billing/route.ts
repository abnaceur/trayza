import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import {
  activeBillingMode,
  billingMode,
  type BillingCommand,
} from "../../../../lib/billing/schema";
import { readBilling } from "../../../../lib/billing/reads";
import { manageBilling } from "../../../../workflows/billing-command";
const actor = (req: AuthenticatedMedusaRequest) => ({
  actorType: req.auth_context.actor_type,
  actorId: req.auth_context.actor_id,
  identityId: req.auth_context.auth_identity_id,
  mfaVerified: !!req.auth_context.app_metadata?.hall_mfa,
});
export async function GET(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) {
  const mode = billingMode.safeParse(req.query.mode),
    offset = Math.max(0, Math.min(100000, Number(req.query.offset) || 0));
  res.setHeader("Cache-Control", "no-store");
  res.json(
    await readBilling(
      req.scope,
      actor(req),
      mode.success ? mode.data : activeBillingMode(),
      Math.floor(offset),
    ),
  );
}
export async function POST(
  req: AuthenticatedMedusaRequest<BillingCommand>,
  res: MedusaResponse,
) {
  const { result } = await manageBilling(req.scope).run({
    throwOnError: true,
    input: { actor: actor(req), data: req.validatedBody },
  });
  res.setHeader("Cache-Control", "no-store");
  res.json(result);
}
