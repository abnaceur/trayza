import { billingErrorHandler } from "../lib/billing/http-errors";
import {
  observeRequest,
  requireMonitor,
  blockNativeStore,
} from "../lib/observability";
import { guestRateLimit } from "../lib/guest-rate-limit";
import { defineMiddlewares, authenticate, validateAndTransformBody } from "@medusajs/framework/http";
import { stripeBillingCommandSchema } from "../lib/payments/stripe-billing";
import { billingCommandSchema } from "../lib/billing/schema";
import { requireStaffMfa, requireMfaManagementSession } from "../lib/staff-mfa";
import {
  staffRateLimit,
  blockNativeStaffLifecycle,
} from "../lib/staff-rate-limit";
import { restrictNativeStaff } from "../lib/staff-access";
import { requireStaffSession } from "../lib/staff-session";
import { requireVendorProduct } from "./guards/vendor-product";
import { vendorMenuCors } from "../lib/vendor-menu-cors";

export default defineMiddlewares({
  errorHandler: billingErrorHandler,
  routes: [
    { matcher: "/hall/public/enquiries", method: ["POST"], bodyParser: { sizeLimit: "12kb" }, middlewares: [guestRateLimit] },
    { matcher: "/hall/auth/subscribe-register", method: ["POST"], bodyParser: { sizeLimit: "8kb" } },
    { matcher: "/hall/auth/billing-quote", method: ["POST"], bodyParser: { sizeLimit: "2kb" } },
    { matcher: "/hall/operations/billing-quote", method: ["POST"], bodyParser: { sizeLimit: "2kb" }, middlewares: [staffRateLimit] },
    { matcher: "/hall/staff/access", middlewares: [vendorMenuCors] },
    { matcher: "/hall/operations/menu", middlewares: [vendorMenuCors] },
    { matcher: "/hall/operations/menu-image", middlewares: [vendorMenuCors] },
    { matcher: "/hall/operations/orders", middlewares: [vendorMenuCors] },
    { matcher: "/hall/operations/halls", middlewares: [vendorMenuCors] },
    { matcher: "/hall/operations/menu-review", middlewares: [vendorMenuCors] },
    { matcher: "/hall/*", middlewares: [observeRequest] },
    { matcher: "/hall/billing/webhooks/*", method: ["POST"], bodyParser: { sizeLimit: "256kb", preserveRawBody: true } },
    { matcher: "/hall/monitor", middlewares: [requireMonitor] },
    { matcher: "/store/*", middlewares: [blockNativeStore] },
    {
      matcher: "/hall/payments/webhooks/*",
      method: ["POST"],
      bodyParser: { sizeLimit: "256kb", preserveRawBody: true },
    },
    {
      matcher: "/hall/guest/cart",
      method: ["POST"],
      bodyParser: { sizeLimit: "1mb" },
    },
    {
      matcher: "/hall/operations/menu-image",
      method: ["POST"],
      bodyParser: { sizeLimit: "5mb" },
    },
    {
      matcher: "/hall/guest/*",
      method: ["POST"],
      middlewares: [guestRateLimit],
    },
    {
      matcher: "/hall/operations/*",
      middlewares: [
        authenticate(["user", "member"], ["session", "bearer"]),
        requireStaffSession,
        requireStaffMfa,
      ],
    },
    {
      matcher: "/hall/operations/stripe-billing",
      method: ["POST"],
      bodyParser: { sizeLimit: "8kb" },
      middlewares: [staffRateLimit, validateAndTransformBody(stripeBillingCommandSchema)],
    },
    { matcher: "/hall/operations/billing", method: ["POST"], bodyParser: { sizeLimit: "16kb" }, middlewares: [staffRateLimit, validateAndTransformBody(billingCommandSchema)] },
    {
      matcher: "/hall/staff/invitations/*",
      middlewares: [
        authenticate(["user", "member"], ["session", "bearer"]),
        requireStaffSession,
        requireStaffMfa,
      ],
    },
    {
      matcher: "/auth/:actor_type/:auth_provider",
      method: ["POST"],
      middlewares: [staffRateLimit],
    },
    {
      matcher: "/auth/:actor_type/:auth_provider/*",
      middlewares: [blockNativeStaffLifecycle],
    },
    {
      matcher: "/hall/auth/*",
      method: ["POST"],
      middlewares: [staffRateLimit],
    },
    {
      matcher: "/hall/staff/invitations",
      middlewares: [
        authenticate(["user", "member"], ["session", "bearer"]),
        requireStaffSession,
        requireStaffMfa,
      ],
    },
    {
      matcher: "/hall/staff/access",
      middlewares: [
        authenticate(["user", "member"], ["session", "bearer"]),
        requireStaffSession,
        requireStaffMfa,
      ],
    },
    {
      matcher: "/hall/staff/assignments",
      middlewares: [
        authenticate(["user", "member"], ["session", "bearer"]),
        requireStaffSession,
        requireStaffMfa,
      ],
    },
    {
      matcher: "/hall/staff/assignments/*",
      middlewares: [
        authenticate(["user", "member"], ["session", "bearer"]),
        requireStaffSession,
        requireStaffMfa,
      ],
    },
    {
      matcher: "/hall/staff/logout",
      middlewares: [
        requireStaffSession,
        (req, res, next) =>
          (req.body as { all?: boolean })?.all === true
            ? requireMfaManagementSession(req, res, next)
            : next(),
      ],
    },
    {
      matcher: "/hall/staff/me",
      method: ["GET"],
      middlewares: [
        authenticate(["user", "member"], ["session", "bearer"]),
        requireStaffSession,
      ],
    },
    {
      matcher: "/admin/*",
      middlewares: [requireStaffMfa, restrictNativeStaff],
    },
    {
      matcher: "/vendor/*",
      middlewares: [requireStaffMfa, restrictNativeStaff],
    },
    {
      matcher: "/auth/mfa/factors",
      middlewares: [requireMfaManagementSession],
    },
    {
      matcher: "/auth/mfa/factors/:id",
      middlewares: [requireMfaManagementSession],
    },
    {
      matcher: "/auth/mfa/factors/:id/verify",
      middlewares: [requireMfaManagementSession],
    },
    {
      matcher: "/auth/mfa/recovery-codes",
      middlewares: [requireMfaManagementSession],
    },
    {
      matcher: "/auth/token/refresh",
      middlewares: [requireMfaManagementSession],
    },
    {
      matcher: "/auth/session",
      method: ["POST"],
      middlewares: [requireMfaManagementSession],
    },
    { matcher: "/vendor/products/:id", middlewares: [requireVendorProduct] },
    { matcher: "/vendor/products/:id/*", middlewares: [requireVendorProduct] },
  ],
});
