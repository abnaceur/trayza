"use client";
import { nameFor } from "../lib/menu-types";
import { useHallLanguage } from "./use-hall-language";
import { useEffect, useRef, useState } from "react";
import { Button, Badge, Card, Dialog, Field } from "@hall/ui";
import {
  operationCall,
  OperationError,
  opMessage,
} from "../lib/operations-client";
import { Pagination, usePage } from "./pagination";
import { useServiceSession } from "./use-service-session";
import { useOperationQueue } from "./use-operation-queue";
export default function RunnerBoard() {
  const [ar, setAr] = useHallLanguage(),
    [actor, setActor] = useState(""),
    [renew, setRenew] = useState(false),
    [venues, setVenues] = useState<{ id: string; name: string }[]>([]),
    [venue, setVenue] = useState(""),
    [orders, setOrders] = useState<any[]>([]),
    [error, setError] = useState(0),
    [connected, setConnected] = useState(false),
    [now, setNow] = useState(Date.now()),
    [modal, setModal] = useState<{
      master: string;
      action: "deliver" | "release" | "issue";
      items: any[];
    } | null>(null),
    [reason, setReason] = useState("");
  const paging = usePage(venue);
  const [total, setTotal] = useState(0);
  const queryKey = `${venue}:${paging.page}`;
  const currentQuery = useRef(queryKey);
  currentQuery.current = queryKey;
  const current = useRef(venue),
    t = (en: string, arabic: string) => (ar ? arabic : en);
  current.current = venue;
  const refresh = async () => {
    if (!venue) return;
    try {
      const result = await operationCall("runner", { venue_id: venue, limit: paging.size, offset: paging.offset });
      if (currentQuery.current !== queryKey) return;
      setTotal(result.pagination.total);
      if (paging.page > 1 && paging.offset >= result.pagination.total) { paging.setPage(Math.max(1, Math.ceil(result.pagination.total / paging.size))); return; }
      setOrders(result.orders);
      setConnected(true);
      setError(0);
    } catch (e) {
      if (currentQuery.current !== queryKey) return;
      const code = e instanceof OperationError ? e.status : 503;
      setConnected(false);
      setError(code);
      if (code === 401 || code === 403) setOrders([]);
    }
  };
  useServiceSession(renew);
  const queue = useOperationQueue(
    actor && venue ? `${actor}:runner:${venue}` : "",
    refresh,
  );
  useEffect(() => {
    try {
      setAr(localStorage.getItem("hall-language") === "ar");
    } catch {}
    void operationCall("access")
      .then((a) => {
        setActor(a.actor_key);
        setRenew(
          a.assignments.length > 0 &&
            a.assignments.every((s: any) =>
              ["vendor_admin", "kitchen_operator", "floor_runner"].includes(
                s.role,
              ),
            ),
        );
        const rows = a.venues.filter(
          (v: any) =>
            a.platform_verified ||
            a.assignments.some(
              (s: any) =>
                ["venue_admin", "floor_runner"].includes(s.role) &&
                s.venueId === v.id,
            ),
        );
        setVenues(rows);
        setVenue(rows[0]?.id || "");
        if (!rows.length) setError(403);
      })
      .catch((e) => setError(e.status || 503));
  }, []);
  useEffect(() => {
    document.documentElement.lang = ar ? "ar" : "en";
    document.documentElement.dir = ar ? "rtl" : "ltr";
  }, [ar]);
  useEffect(() => {
    setOrders([]);
    void refresh();
    const timer = setInterval(() => {
        setNow(Date.now());
        void refresh();
      }, 5000),
      offline = () => setConnected(false);
    window.addEventListener("offline", offline);
    window.addEventListener("online", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", refresh);
    };
  }, [venue, paging.page]);
  const groups = [...new Set(orders.map((o) => o.master_id))].map((id) => ({
    id,
    items: orders.filter((o) => o.master_id === id),
  }));
  const act = (master: string, items: any[], action: string, reason: string) =>
    queue.enqueue("runner-save", {
      master_id: master,
      items: items.map((o) => ({ id: o.id, version: o.version })),
      action,
      reason,
    });
  return (
    <main
      id="main"
      tabIndex={-1}
      className="ops-workspace runner-board"
      dir={ar ? "rtl" : "ltr"}
      lang={ar ? "ar" : "en"}
    >
      <header className="ops-header">
        <a href="/staff" className="wordmark">
          Trayza<span>{t("Floor service", "خدمة الصالة")}</span>
        </a>
        <div className="ops-actions">
          <Badge tone={connected ? "success" : "warning"}>
            {connected ? t("Connected", "متصل") : t("Offline", "غير متصل")}
          </Badge>
          <Button variant="ghost" onClick={() => setAr(!ar)}>
            {ar ? "English" : "العربية"}
          </Button>
        </div>
      </header>
      <div className="ops-heading">
        <div>
          <p className="eyebrow">{t("READY TO GO", "جاهز للتوصيل")}</p>
          <h1>{t("From kitchen to table.", "من المطبخ إلى الطاولة.")}</h1>
        </div>
        <Field label={t("Venue", "القاعة")}>
          <select
            disabled={!!queue.pending}
            value={venue}
            onChange={(e) => setVenue(e.target.value)}
          >
            {venues.map((v) => (
              <option key={v.id} value={v.id}>
                {nameFor(v, ar)}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {(error || queue.error) > 0 && (
        <p role="alert" className="ui-banner">
          {opMessage(queue.error || error, ar)}{" "}
          <a href="/staff">{t("Staff access", "دخول الموظفين")}</a>
        </p>
      )}
      {queue.pending && (
        <div role="status" className="ui-banner">
          {t(
            "Waiting for confirmation. Only take the order after your claim is confirmed.",
            "بانتظار التأكيد. لا تستلم الطلب إلا بعد تأكيد حجزه باسمك.",
          )}{" "}
          {queue.pending.review && (
            <Button variant="secondary" onClick={queue.discard}>
              {t("Discard and refresh", "إلغاء وتحديث")}
            </Button>
          )}
        </div>
      )}
      <Button variant="secondary" onClick={() => void refresh()}>
        {t("Refresh orders", "تحديث الطلبات")}
      </Button>
      <Pagination page={paging.page} total={total} onChange={paging.setPage} ar={ar} disabled={!!queue.pending} />
      <div className="runner-grid">
        {groups.map((g) => {
          const first = g.items[0],
            ready = g.items.filter((o) => o.status === "READY"),
            mine = g.items.filter((o) => o.claimed_by_me),
            others = g.items.filter(
              (o) => o.status === "OUT_FOR_TABLE_DELIVERY" && !o.claimed_by_me,
            );
          return (
            <Card key={g.id}>
              <header className="table-card-heading">
                <h2>{ar ? first.table_label_ar : first.table_label}</h2>
                <span>#{first.number}</span>
              </header>
              <ul className="runner-pickups">
                {g.items.map((o) => (
                  <li key={o.id}>
                    <strong>{ar ? o.vendor_name_ar : o.vendor_name}</strong>
                    <Badge tone={o.claimed_by_me ? "success" : "warning"}>
                      {o.claimed_by_me
                        ? t("Assigned to you", "مخصص لك")
                        : o.status === "READY"
                          ? t("Ready for pickup", "جاهز للاستلام")
                          : t("With another runner", "مع موظف آخر")}
                    </Badge>
                    <p>
                      {ar ? o.pickup_instructions_ar : o.pickup_instructions}
                    </p>
                    <span>
                      {t(
                        `${Math.max(0, Math.floor((now - Date.parse(o.ready_at)) / 60000))} min waiting`,
                        `${Math.max(0, Math.floor((now - Date.parse(o.ready_at)) / 60000))} دقائق انتظار`,
                      )}
                    </span>
                  </li>
                ))}
              </ul>
              {ready.length > 0 && (
                <Button
                  disabled={!!queue.pending || !connected}
                  onClick={() =>
                    void act(
                      g.id,
                      ready,
                      "claim",
                      "Runner claimed ready table delivery",
                    )
                  }
                >
                  {t(
                    `Claim ${ready.length} ready kitchens`,
                    `استلام ${ready.length} طلبات جاهزة`,
                  )}
                </Button>
              )}
              {mine.length > 0 && (
                <div className="ticket-actions">
                  <Button
                    disabled={!!queue.pending}
                    onClick={() => {
                      setModal({
                        master: g.id,
                        items: mine,
                        action: "deliver",
                      });
                      setReason("Delivered to the correct table");
                    }}
                  >
                    {t("Confirm delivered", "تأكيد التوصيل")}
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={!!queue.pending || !connected}
                    onClick={() => {
                      setModal({
                        master: g.id,
                        items: mine,
                        action: "release",
                      });
                      setReason("");
                    }}
                  >
                    {t("Release delivery", "إلغاء حجز التوصيل")}
                  </Button>
                </div>
              )}
              {others.length > 0 && (
                <p>
                  {t(
                    "Another runner has these items.",
                    "هذه الطلبات مع موظف آخر.",
                  )}
                </p>
              )}
              <Button
                variant="ghost"
                disabled={!!queue.pending}
                onClick={() => {
                  setModal({ master: g.id, items: [], action: "issue" });
                  setReason("");
                }}
              >
                {t("Report a problem", "الإبلاغ عن مشكلة")}
              </Button>
            </Card>
          );
        })}
      </div>
      {connected && !groups.length && (
        <Card>
          <h2>
            {t(
              "Nothing waiting for delivery.",
              "لا توجد طلبات بانتظار التوصيل.",
            )}
          </h2>
          <p>
            {t(
              "Ready kitchen orders will appear automatically.",
              "ستظهر طلبات المطابخ الجاهزة تلقائياً.",
            )}
          </p>
        </Card>
      )}
      {modal && (
        <Dialog
          open
          title={
            modal.action === "deliver"
              ? t("Confirm table delivery", "تأكيد التوصيل إلى الطاولة")
              : modal.action === "release"
                ? t("Release this delivery", "إلغاء حجز التوصيل")
                : t("Report a delivery problem", "الإبلاغ عن مشكلة توصيل")
          }
          closeLabel={t("Close", "إغلاق")}
          onClose={() => setModal(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void act(modal.master, modal.items, modal.action, reason);
              setModal(null);
            }}
          >
            <Field label={t("Reason or confirmation", "السبب أو التأكيد")}>
              <textarea
                required
                minLength={3}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </Field>
            <Button type="submit" disabled={!!queue.pending}>
              {t("Confirm", "تأكيد")}
            </Button>
          </form>
        </Dialog>
      )}
    </main>
  );
}
