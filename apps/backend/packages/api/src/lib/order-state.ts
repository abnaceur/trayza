export const vendorStates = [
  "NEW",
  "ACCEPTED",
  "REJECTED",
  "PREPARING",
  "READY",
  "OUT_FOR_TABLE_DELIVERY",
  "COLLECTED",
  "DELIVERED",
  "CANCELLED",
] as const;
export type VendorState = (typeof vendorStates)[number];
const allowed: Record<VendorState, readonly VendorState[]> = {
  NEW: ["ACCEPTED", "REJECTED", "CANCELLED"],
  ACCEPTED: ["PREPARING", "CANCELLED"],
  PREPARING: ["READY", "CANCELLED"],
  READY: ["OUT_FOR_TABLE_DELIVERY", "COLLECTED", "CANCELLED"],
  OUT_FOR_TABLE_DELIVERY: ["DELIVERED", "READY"],
  COLLECTED: [],
  DELIVERED: [],
  REJECTED: [],
  CANCELLED: [],
};
export function validateTransition(
  from: VendorState,
  to: VendorState,
  mode: "pickup" | "table_delivery",
) {
  if (!allowed[from]?.includes(to)) throw new Error("INVALID_ORDER_TRANSITION");
  if (
    (to === "COLLECTED" && mode !== "pickup") ||
    (["OUT_FOR_TABLE_DELIVERY", "DELIVERED"].includes(to) &&
      mode !== "table_delivery")
  )
    throw new Error("INVALID_FULFILLMENT_TRANSITION");
}
export function masterState(states: VendorState[]): string {
  if (!states.length) throw new Error("EMPTY_MASTER_ORDER");
  const cancelled = (s: VendorState) => s === "CANCELLED" || s === "REJECTED";
  const fulfilled = (s: VendorState) => s === "COLLECTED" || s === "DELIVERED";
  const ready = (s: VendorState) =>
    ["READY", "OUT_FOR_TABLE_DELIVERY"].includes(s) || fulfilled(s);
  if (states.every(cancelled)) return "CANCELLED";
  const active = states.filter((s) => !cancelled(s));
  if (active.every(fulfilled))
    return states.some(cancelled) ? "PARTIALLY_CANCELLED" : "COMPLETED";
  if (active.every(ready)) return "READY";
  if (active.some(ready)) return "PARTIALLY_READY";
  if (active.some((s) => s !== "NEW")) return "IN_PROGRESS";
  return "PAID";
}
