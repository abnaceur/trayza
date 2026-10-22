import { AlertCircle, Check, ChefHat, Clock3, MapPin, Printer, ShoppingBag } from "lucide-react";
import { Button } from "@hall/ui";
import { stateLabel } from "../lib/operations-client";
import styles from "./kitchen-order-card.module.css";

type Order = {
  id: string;
  number: string;
  status: string;
  fulfillment: string;
  table_label: string;
  table_label_ar: string;
  prep_minutes: number;
  payment_status: string;
  lines: {
    line_id: string;
    quantity: number;
    name: string;
    name_ar: string;
    modifiers: { name: string; name_ar: string }[];
    notes?: string;
  }[];
};

export default function KitchenOrderCard({
  order, ar, age, late, completed, disabled, pending, onTransition, onDialog,
}: {
  order: Order;
  ar: boolean;
  age: number;
  late: boolean;
  completed: boolean;
  disabled: boolean;
  pending: boolean;
  onTransition: (status: string) => void;
  onDialog: (kind: "reject" | "estimate" | "request") => void;
}) {
  const t = (en: string, arabic: string) => ar ? arabic : en;
  const pickup = order.fulfillment === "pickup";
  const next = order.status === "NEW"
    ? { status: "ACCEPTED", label: t("Accept order", "قبول الطلب"), icon: Check }
    : order.status === "ACCEPTED"
      ? { status: "PREPARING", label: t("Start preparing", "بدء التحضير"), icon: ChefHat }
      : order.status === "PREPARING"
        ? { status: "READY", label: t("Mark ready", "تحديد كجاهز"), icon: Check }
        : order.status === "READY" && pickup
          ? { status: "COLLECTED", label: t("Confirm collected", "تأكيد الاستلام"), icon: ShoppingBag }
          : null;
  const itemCount = order.lines.reduce((sum, line) => sum + line.quantity, 0);
  return (
    <article
      className={`live-ticket ${styles.ticket} ${late ? styles.late : ""}`}
      data-state={order.status}
      aria-labelledby={`ticket-${order.id}`}
    >
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>{t("Order", "الطلب")}</p>
          <h2 id={`ticket-${order.id}`}><bdi>#{order.number}</bdi></h2>
        </div>
        <span className={styles.status}>{stateLabel(order.status, ar)}</span>
      </header>
      <div className={styles.destination}>
        {pickup ? <ShoppingBag size={20} aria-hidden="true" /> : <MapPin size={20} aria-hidden="true" />}
        <strong>{pickup ? t("Counter pickup", "استلام من المطعم") : (ar ? order.table_label_ar || order.table_label : order.table_label)}</strong>
      </div>
      {late && (
        <p className={styles.attention}>
          <AlertCircle size={18} aria-hidden="true" />
          {order.status === "NEW" ? t("Needs attention · awaiting acceptance", "يحتاج متابعة · بانتظار القبول") : t("Running late · check this order", "طلب متأخر · يرجى المتابعة")}
        </p>
      )}
      <dl className={styles.timing}>
        <div><dt>{t("Since ordered", "منذ الطلب")}</dt><dd>{t(`${age} min`, `${age} دقيقة`)}</dd></div>
        <div><dt>{t("Prep estimate", "وقت التحضير المتوقع")}</dt><dd>{t(`${order.prep_minutes} min`, `${order.prep_minutes} دقيقة`)}</dd></div>
      </dl>
      {order.payment_status === "unpaid" && (
        <p className={styles.payment}>{t("Payment due at cashier", "الدفع مستحق لدى الكاشير")}</p>
      )}
      <div className={styles.itemsHeading}>
        <h3>{t("Order items", "أصناف الطلب")}</h3>
        <span>{t(`${itemCount} items`, `${itemCount} صنف`)}</span>
      </div>
      <ul className={styles.items}>
        {order.lines.map(line => (
          <li key={line.line_id}>
            <span className={styles.quantity} aria-label={t(`Quantity ${line.quantity}`, `الكمية ${line.quantity}`)}>{line.quantity}×</span>
            <div className={styles.itemCopy}>
              <strong>{ar ? line.name_ar || line.name : line.name}</strong>
              {line.modifiers.length > 0 && <p className={styles.modifiers}>{line.modifiers.map(m => ar ? m.name_ar || m.name : m.name).join(" · ")}</p>}
              {line.notes && <p className={styles.note}><strong>{t("Kitchen note", "ملاحظة للمطبخ")}</strong>{line.notes}</p>}
            </div>
          </li>
        ))}
      </ul>
      <footer className={`${styles.actions} ticket-actions`}>
        {pending && <p className={styles.pending} role="status">{t("Update pending · waiting for confirmation", "تحديث معلّق · بانتظار التأكيد")}</p>}
        {next && <Button className={styles.primary} disabled={disabled} onClick={() => onTransition(next.status)}><next.icon size={20} aria-hidden="true" />{next.label}</Button>}
        {order.status === "READY" && !pickup && <p className={styles.ready}><Check size={20} aria-hidden="true" />{t("Ready for floor service", "جاهز لخدمة الصالة")}</p>}
        {order.status === "OUT_FOR_TABLE_DELIVERY" && <p className={styles.ready}>{t("On the way to the table", "في الطريق إلى الطاولة")}</p>}
        <div className={styles.tools}>
          {!completed && <Button variant="secondary" disabled={disabled} onClick={() => onDialog("estimate")}><Clock3 size={17} aria-hidden="true" />{t("Adjust time", "تعديل الوقت")}</Button>}
          <Button variant="secondary" onClick={event => {
            const ticket = event.currentTarget.closest(".live-ticket") as HTMLElement;
            ticket.dataset.printSelected = "true";
            document.body.dataset.printTicket = order.id;
            try { window.print(); } finally {
              delete document.body.dataset.printTicket;
              delete ticket.dataset.printSelected;
            }
          }}><Printer size={17} aria-hidden="true" />{t("Print ticket", "طباعة التذكرة")}</Button>
        </div>
        <details className={styles.more}>
          <summary>{t("More actions", "إجراءات إضافية")}</summary>
          <div>
            {order.status === "NEW" && <Button variant="danger" disabled={disabled} onClick={() => onDialog("reject")}>{t("Reject order", "رفض الطلب")}</Button>}
            <Button variant="ghost" disabled={disabled} onClick={() => onDialog("request")}>{t("Request refund or cancellation", "طلب استرداد أو إلغاء")}</Button>
          </div>
        </details>
      </footer>
    </article>
  );
}
