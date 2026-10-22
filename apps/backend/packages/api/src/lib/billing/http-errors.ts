import {
  errorHandler,
  type MedusaErrorHandlerFunction,
} from "@medusajs/framework/http";
import { MedusaError } from "@medusajs/framework/utils";

const fallback = errorHandler();
/** Preserve only our fixed billing codes. Medusa otherwise replaces all 409
 * messages, which hides retry guidance and subscription upgrade prompts. */
export const billingErrorHandler: MedusaErrorHandlerFunction = (
  error,
  req,
  res,
  next,
) => {
  if (
    req.path.startsWith("/hall/") &&
    MedusaError.isMedusaError(error) &&
    /^(BILLING_|SIGNUP_|SUBSCRIPTION_)[A-Z_]{1,100}$/.test(error.message)
  ) {
    const status =
      error.type === MedusaError.Types.CONFLICT
        ? 409
        : error.type === MedusaError.Types.FORBIDDEN
          ? 403
          : error.type === MedusaError.Types.INVALID_DATA
            ? 400
            : null;
    if (status) {
      res.setHeader("Cache-Control", "no-store");
      res.status(status).json({ code: error.message, message: error.message });
      return;
    }
  }
  return fallback(error, req, res, next);
};
