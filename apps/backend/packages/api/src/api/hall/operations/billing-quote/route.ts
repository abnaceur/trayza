import { z } from "zod";
import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import {
  subscriptionQuote,
  quoteSelectionSchema,
} from "../../../../lib/billing/quote";
import { billingAccount } from "../../../../lib/billing/access";
import { activeBillingMode, billingMode } from "../../../../lib/billing/schema";
import { billingInvalid } from "../../../../lib/billing/stripe";

const schema = quoteSelectionSchema
  .extend({
    account_id: z
      .string()
      .regex(/^[a-zA-Z0-9_-]{1,100}$/)
      .optional(),
    mode: billingMode.optional(),
  })
  .strict();
export async function POST(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) throw billingInvalid("BILLING_QUOTE_INVALID");
  const { account_id, mode = activeBillingMode(), ...selection } = parsed.data;
  const account = account_id
    ? await billingAccount(
        req.scope,
        {
          actorType: req.auth_context.actor_type,
          actorId: req.auth_context.actor_id,
          mfaVerified: !!req.auth_context.app_metadata?.hall_mfa,
        },
        account_id,
        mode,
      )
    : null;
  const { quote } = await subscriptionQuote(
    req.scope,
    selection,
    mode,
    account?.stripe_customer_id,
  );
  res.setHeader("Cache-Control", "no-store");
  res.json(quote);
}
