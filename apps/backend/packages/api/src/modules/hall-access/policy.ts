export type StaffRole =
  | "platform_admin"
  | "venue_admin"
  | "vendor_admin"
  | "kitchen_operator"
  | "floor_runner"
  | "support_auditor";
export type Permission =
  | "platform.manage"
  | "billing.manage"
  | "venue.manage"
  | "staff.manage"
  | "tables.manage"
  | "menu.read"
  | "menu.manage"
  | "kitchen.read"
  | "kitchen.update"
  | "fulfillment.read"
  | "fulfillment.claim"
  | "fulfillment.deliver"
  | "orders.read"
  | "orders.correct"
  | "refund.request"
  | "refund.process"
  | "cashier.collect"
  | "payments.configure"
  | "payments.setup"
  | "settlement.read"
  | "settlement.close"
  | "audit.read";
export type Assignment = Readonly<{
  role: StaffRole;
  venueId: string | null;
  vendorId: string | null;
  expiresAt: number | null;
}>;
export type Principal = Readonly<{
  id: string;
  active: boolean;
  mfaVerified: boolean;
  assignments: readonly Assignment[];
}>;
export type ResourceScope = Readonly<{
  venueId: string | null;
  vendorId: string | null;
}>;
const grants: Record<StaffRole, readonly Permission[]> = {
  platform_admin: [
    "billing.manage",
    "platform.manage",
    "venue.manage",
    "staff.manage",
    "tables.manage",
    "menu.read",
    "menu.manage",
    "kitchen.read",
    "kitchen.update",
    "fulfillment.read",
    "fulfillment.claim",
    "fulfillment.deliver",
    "orders.read",
    "orders.correct",
    "refund.request",
    "refund.process",
    "payments.configure",
    "cashier.collect",
    "settlement.read",
    "settlement.close",
    "audit.read",
  ],
  venue_admin: [
    "venue.manage",
    "staff.manage",
    "tables.manage",
    "menu.read",
    "menu.manage",
    "kitchen.read",
    "kitchen.update",
    "fulfillment.read",
    "fulfillment.claim",
    "fulfillment.deliver",
    "orders.read",
    "orders.correct",
    "refund.request",
    "refund.process",
    "payments.configure",
    "cashier.collect",
    "settlement.read",
    "settlement.close",
    "audit.read",
  ],
  vendor_admin: [
    "billing.manage",
    "payments.setup",
    "cashier.collect",
    "staff.manage",
    "menu.read",
    "menu.manage",
    "kitchen.read",
    "kitchen.update",
    "orders.read",
    "refund.request",
    "settlement.read",
  ],
  kitchen_operator: ["kitchen.read", "kitchen.update", "refund.request"],
  floor_runner: [
    "fulfillment.read",
    "fulfillment.claim",
    "fulfillment.deliver",
  ],
  support_auditor: ["orders.read", "audit.read"],
};
/** A requested identifier never grants scope; only persisted server-side assignments do. */
export function canAccess(
  principal: Principal | null,
  permission: Permission,
  scope: ResourceScope,
  now = Date.now(),
): boolean {
  if (!principal?.active || !principal.id || !Number.isFinite(now))
    return false;
  return principal.assignments.some((a) => {
    if (
      !Object.prototype.hasOwnProperty.call(grants, a.role) ||
      !grants[a.role].includes(permission)
    )
      return false;
    if (
      a.expiresAt !== null &&
      (!Number.isFinite(a.expiresAt) || a.expiresAt <= now)
    )
      return false;
    if (a.role === "platform_admin")
      return a.venueId === null && a.vendorId === null && principal.mfaVerified;
    if (!a.venueId || a.venueId !== scope.venueId) return false;
    if (a.role === "support_auditor" && a.expiresAt === null) return false;
    if (["vendor_admin", "kitchen_operator"].includes(a.role))
      return !!a.vendorId && a.vendorId === scope.vendorId;
    return a.vendorId === null;
  });
}
/** An inviter cannot create a role with broader scope or authority than their own. */
export function canAssign(
  principal: Principal | null,
  target: Assignment,
  now = Date.now(),
): boolean {
  if (
    !principal?.active ||
    !Object.prototype.hasOwnProperty.call(grants, target.role)
  )
    return false;
  if (
    target.expiresAt !== null &&
    (!Number.isFinite(target.expiresAt) || target.expiresAt <= now)
  )
    return false;
  if (target.role === "support_auditor" && target.expiresAt === null)
    return false;
  const vendorRole = ["vendor_admin", "kitchen_operator"].includes(target.role);
  if (
    vendorRole
      ? !target.venueId || !target.vendorId
      : target.role === "platform_admin"
        ? target.venueId !== null || target.vendorId !== null
        : !target.venueId || target.vendorId !== null
  )
    return false;
  return principal.assignments.some((a) => {
    if (
      a.expiresAt !== null &&
      (!Number.isFinite(a.expiresAt) ||
        a.expiresAt <= now ||
        target.expiresAt === null ||
        target.expiresAt > a.expiresAt)
    )
      return false;
    if (a.role === "platform_admin")
      return principal.mfaVerified && a.venueId === null && a.vendorId === null;
    if (!a.venueId || a.venueId !== target.venueId) return false;
    if (a.role === "venue_admin")
      return a.vendorId === null && target.role !== "platform_admin";
    return (
      a.role === "vendor_admin" &&
      vendorRole &&
      !!a.vendorId &&
      a.vendorId === target.vendorId
    );
  });
}
