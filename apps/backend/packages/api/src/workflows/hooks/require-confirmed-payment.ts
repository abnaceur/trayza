import { completeCartWithSplitOrdersWorkflow } from "@mercurjs/core/workflows";
import { StepResponse } from "@medusajs/framework/workflows-sdk";
import {
  ContainerRegistrationKeys,
  MathBN,
  MedusaError,
} from "@medusajs/framework/utils";

// The upstream workflow creates its child records before authorizing payment.
// Require a server-recorded capture at its first validation hook, before writes.
completeCartWithSplitOrdersWorkflow.hooks.validate(
  async ({ input }, { container }) => {
    const cartId = input.cart_id;
    const query = container.resolve(ContainerRegistrationKeys.QUERY);
    const {
      data: [cart],
    } = await query.graph({
      entity: "cart",
      filters: { id: cartId },
      fields: [
        "id",
        "currency_code",
        "total",
        "raw_total",
        "payment_collection.id",
        "payment_collection.currency_code",
        "payment_collection.raw_captured_amount",
        "payment_collection.captured_amount",
      ],
    });
    // Query projections include computed money fields absent from the base Cart model.
    const projection = cart as unknown as
      | {
          currency_code: string;
          raw_total?: { value?: unknown };
          total?: unknown;
          payment_collection?: {
            currency_code: string;
            raw_captured_amount?: { value?: unknown };
            captured_amount?: unknown;
          };
        }
      | undefined;
    const collection = projection?.payment_collection;
    const decimal = (value: unknown) =>
      (typeof value === "string" || typeof value === "number") &&
      /^\d+(?:\.\d+)?$/.test(String(value))
        ? String(value)
        : undefined;
    const captured = decimal(
      collection?.raw_captured_amount?.value ?? collection?.captured_amount,
    );
    const total = decimal(projection?.raw_total?.value ?? projection?.total);
    if (
      !collection ||
      !captured ||
      !total ||
      collection.currency_code !== projection?.currency_code ||
      !MathBN.eq(captured, total) ||
      MathBN.lte(total, 0)
    ) {
      throw new MedusaError(
        MedusaError.Types.NOT_ALLOWED,
        "PAYMENT_NOT_CONFIRMED: a matching captured payment is required before creating kitchen orders",
      );
    }
    return new StepResponse(undefined);
  },
);
