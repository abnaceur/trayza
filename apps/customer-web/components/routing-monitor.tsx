"use client";
import { RemoteList } from "./pagination";
import { nameFor } from "../lib/menu-types";
import { useHallLanguage } from "./use-hall-language";
import { useEffect, useRef, useState } from "react";
import { Badge, Button, Card, Dialog, Field } from "@hall/ui";
import { staffCall } from "../lib/menu-types";
type Event = {
  id: string;
  aggregate_id: string;
  status: string;
  attempts: number;
  error_code: string | null;
  created_at: string;
  available_at: string;
};
export default function RoutingMonitor() {
  const [ar, setAr] = useHallLanguage(),
    [venues, setVenues] = useState<{ id: string; name: string }[]>([]),
    [venue, setVenue] = useState(""),
    [events, setEvents] = useState<Event[]>([]),
    [devices, setDevices] = useState<any[]>([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [selected, setSelected] = useState<Event | null>(null),
    [reason, setReason] = useState(""),
    [loaded, setLoaded] = useState(false);
  const command = useRef<{ id: string; reason: string; key: string } | null>(
      null,
    ),
    t = (en: string, arabic: string) => (ar ? arabic : en);
  useEffect(() => {
    document.documentElement.lang = ar ? "ar" : "en";
    document.documentElement.dir = ar ? "rtl" : "ltr";
  }, [ar]);
  useEffect(() => {
    void staffCall("access")
      .then((a) => {
        const allowed = a.venues.filter(
          (v: any) =>
            a.platform_verified ||
            a.assignments.some(
              (s: any) => s.role === "venue_admin" && s.venueId === v.id,
            ),
        );
        setVenues(allowed);
        setVenue(allowed[0]?.id || "");
        if (!allowed.length) setError("403");
      })
      .catch((e) => setError(e.message));
  }, []);
  const refresh = async () => {
    if (!venue) return;
    try {
      const [r, d] = await Promise.all([
        staffCall("routing", { venue_id: venue }),
        staffCall("devices", { venue_id: venue }),
      ]);
      setDevices(d.devices);
      setEvents(r.events);
      setLoaded(true);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  };
  useEffect(() => {
    setLoaded(false);
    void refresh();
    const timer = setInterval(() => void refresh(), 10000);
    return () => clearInterval(timer);
  }, [venue]);
  const retry = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      if (
        command.current?.id !== selected.id ||
        command.current?.reason !== reason
      )
        command.current = { id: selected.id, reason, key: crypto.randomUUID() };
      await staffCall("routing-retry", {
        id: selected.id,
        attempts: selected.attempts,
        key: command.current.key,
        reason,
      });
      setSelected(null);
      command.current = null;
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <main
      id="main"
      tabIndex={-1}
      className="ops-workspace"
      dir={ar ? "rtl" : "ltr"}
      lang={ar ? "ar" : "en"}
    >
      <header className="ops-header">
        <a href="/staff" className="wordmark">
          Trayza<span>{t("Venue operations", "إدارة القاعة")}</span>
        </a>
        <Button variant="ghost" onClick={() => setAr(!ar)}>
          {ar ? "English" : "العربية"}
        </Button>
      </header>
      <div className="ops-content">
        <p className="eyebrow">{t("KITCHEN ROUTING", "توجيه طلبات المطبخ")}</p>
        <h1>
          {t("Every paid order, accounted for.", "كل طلب مدفوع تحت المتابعة.")}
        </h1>
        <p>
          {t(
            "Queued deliveries retry automatically. Review failures and retry after restoring the kitchen destination.",
            "تتم إعادة محاولة التوجيه تلقائياً. راجع الأعطال وأعد المحاولة بعد استعادة اتصال المطبخ.",
          )}
        </p>
        <div className="ops-actions">
          <Field label={t("Venue", "القاعة")}>
            <select value={venue} onChange={(e) => setVenue(e.target.value)}>
              {venues.map((v) => (
                <option key={v.id} value={v.id}>
                  {nameFor(v, ar)}
                </option>
              ))}
            </select>
          </Field>
          <Button variant="secondary" onClick={() => void refresh()}>
            {t("Refresh", "تحديث")}
          </Button>
        </div>
        {error && (
          <p role="alert" className="ui-banner">
            {t(
              "Unable to load or update routing. Check your connection and venue access.",
              "تعذر تحميل أو تحديث التوجيه. تحقق من الاتصال وصلاحية الدخول.",
            )}{" "}
            <a href="/staff">{t("Staff sign in", "دخول الموظفين")}</a>
          </p>
        )}
        {loaded && !events.length && (
          <Card>
            <h2>
              {t(
                "All kitchen deliveries are up to date.",
                "جميع الطلبات موجّهة إلى المطابخ.",
              )}
            </h2>
            <p>
              {t(
                "No pending or failed routing events.",
                "لا توجد طلبات معلقة أو فاشلة التوجيه.",
              )}
            </p>
          </Card>
        )}
        <div className="ops-grid">
          <RemoteList<Event> operation="routing" scope={{ venue_id: venue }} field="events" refreshKey={events} ar={ar} render={(e) => (
            <Card key={e.id}>
              <Badge tone={e.status === "failed" ? "danger" : "warning"}>
                {e.status === "failed"
                  ? t("Needs attention", "يتطلب المتابعة")
                  : t("Retry queued", "إعادة المحاولة معلقة")}
              </Badge>
              <h2>
                {t("Kitchen ticket", "تذكرة المطبخ")} {e.aggregate_id.slice(-8)}
              </h2>
              <p>
                {t(
                  `${e.attempts} delivery attempts`,
                  `${e.attempts} محاولات توجيه`,
                )}
              </p>
              <time>
                {new Intl.DateTimeFormat(ar ? "ar-AE" : "en-AE", {
                  dateStyle: "short",
                  timeStyle: "short",
                  timeZone: "Asia/Dubai",
                }).format(new Date(e.created_at))}
              </time>
              <Button
                variant="secondary"
                onClick={() => {
                  setSelected(e);
                  setReason("");
                }}
              >
                {t("Retry delivery", "إعادة توجيه الطلب")}
              </Button>
            </Card>
          )} />
        </div>
      </div>
      <section className="ops-content">
        <h2>{t("Kitchen tablets", "أجهزة المطابخ")}</h2>
        <div className="ops-grid">
          <RemoteList<any> operation="devices" scope={{ venue_id: venue }} field="devices" refreshKey={devices} ar={ar} render={(d) => (
            <Card key={d.id}>
              <h3>{d.label}</h3>
              <Badge tone={d.online ? "success" : "warning"}>
                {d.online
                  ? t("Online", "متصل")
                  : t("No recent heartbeat", "لا توجد إشارة اتصال حديثة")}
              </Badge>
              <p>
                {t("Last seen", "آخر اتصال")}:{" "}
                {new Intl.DateTimeFormat(ar ? "ar-AE" : "en-AE", {
                  timeStyle: "short",
                  timeZone: "Asia/Dubai",
                }).format(new Date(d.last_seen_at))}
              </p>
            </Card>
          )} />
        </div>
        {!devices.length && (
          <p>
            {t(
              "No kitchen tablet has connected yet.",
              "لم يتصل أي جهاز مطبخ بعد.",
            )}
          </p>
        )}
      </section>
      {selected && (
        <Dialog
          open
          closeLabel={t("Close", "إغلاق")}
          title={t("Retry kitchen delivery", "إعادة توجيه الطلب للمطبخ")}
          onClose={() => {
            if (!busy) setSelected(null);
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void retry();
            }}
          >
            <Field label={t("Reason", "السبب")}>
              <textarea
                required
                minLength={3}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </Field>
            <Button type="submit" disabled={busy}>
              {t("Confirm retry", "تأكيد إعادة المحاولة")}
            </Button>
          </form>
        </Dialog>
      )}
    </main>
  );
}
