import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import { requirePermission } from "../../../../lib/staff-access";
import {
  readStripeBillingSettings,
  type StripeBillingCommand,
  type StripeBillingSettings,
} from "../../../../lib/payments/stripe-billing";
import { manageStripeBillingConfiguration } from "../../../../workflows/stripe-billing-configuration";

export async function GET(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse<StripeBillingSettings>,
) {
  await requirePermission(req, "platform.manage", {
    venueId: null,
    vendorId: null,
  });
  res.setHeader("Cache-Control", "no-store");
  res.json(
    await readStripeBillingSettings(
      req.scope,
      req.query?.mode === "live" ? "live" : "sandbox",
    ),
  );
}

export async function POST(
  req: AuthenticatedMedusaRequest<StripeBillingCommand>,
  res: MedusaResponse<{ version: number }>,
) {
  const { result } = await manageStripeBillingConfiguration(req.scope).run({
    throwOnError: true,
    input: {
      actorType: req.auth_context.actor_type,
      actorId: req.auth_context.actor_id,
      identityId: req.auth_context.auth_identity_id,
      mfaVerified: !!req.auth_context.app_metadata?.hall_mfa,
      data: req.validatedBody,
    },
  });
  res.setHeader("Cache-Control", "no-store");
  res.json(result);
}
