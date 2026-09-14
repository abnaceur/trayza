export class OperationError extends Error {
  constructor(public status: number) {
    super(String(status));
  }
}
export async function operationCall<T = any>(
  operation: string,
  body: Record<string, unknown> = {},
): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/api/staff/${operation}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new OperationError(503);
  }
  if (!r.ok) throw new OperationError(r.status);
  return r.json();
}
export const statusLabels: Record<string, [string, string]> = {
  NEW: ["Received", "تم الاستلام"],
  ACCEPTED: ["Accepted", "مقبول"],
  PREPARING: ["Preparing", "قيد التحضير"],
  READY: ["Ready", "جاهز"],
  OUT_FOR_TABLE_DELIVERY: ["On the way", "في الطريق"],
  DELIVERED: ["Delivered", "تم التوصيل"],
  COLLECTED: ["Collected", "تم الاستلام من المطعم"],
  REJECTED: ["Rejected", "مرفوض"],
  CANCELLED: ["Cancelled", "ملغي"],
  PAID: ["Paid", "مدفوع"],
  IN_PROGRESS: ["In progress", "قيد التنفيذ"],
  PARTIALLY_READY: ["Partly ready", "جاهز جزئياً"],
  COMPLETED: ["Complete", "مكتمل"],
  PARTIALLY_CANCELLED: ["Partly cancelled", "ملغي جزئياً"],
};
export const stateLabel = (s: string, ar: boolean) =>
  statusLabels[s]?.[ar ? 1 : 0] || s;
export const opMessage = (status: number, ar: boolean) =>
  status === 401 || status === 403
    ? ar
      ? "انتهت الجلسة أو تغيرت الصلاحية. سجل الدخول مجدداً."
      : "Your session expired or access changed. Sign in again."
    : status === 409
      ? ar
        ? "تغير الطلب على جهاز آخر. راجع أحدث حالة قبل إعادة المحاولة."
        : "This order changed on another device. Review its current status before trying again."
      : ar
        ? "تعذر تأكيد الإجراء. سيتم الاحتفاظ به للمحاولة بعد الاتصال."
        : "The action could not be confirmed. It is saved for retry after reconnecting.";
export async function readAllOrders(
  operation: "orders" | "runner",
  scope: Record<string, unknown>,
) {
  const rows: any[] = [];
  let cursor: string | null = null;
  const cursors = new Set<string>();
  do {
    const page: { orders: any[]; next_cursor: string | null } =
      await operationCall(operation, {
        ...scope,
        ...(cursor ? { cursor } : {}),
      });
    rows.push(...page.orders);
    cursor = page.next_cursor;
    if (cursor) {
      if (cursors.has(cursor)) throw new OperationError(503);
      cursors.add(cursor);
    }
  } while (cursor);
  return rows;
}
