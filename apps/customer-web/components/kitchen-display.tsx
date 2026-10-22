"use client";
import { nameFor } from "../lib/menu-types";
import { useHallLanguage } from "./use-hall-language";
import { useEffect, useRef, useState } from "react";
import { Button, Badge, Card, Dialog, Field } from "@hall/ui";
import {
  operationCall,
  OperationError,
  stateLabel,
  opMessage,
} from "../lib/operations-client";
import { Pagination, usePage } from "./pagination";
import KitchenOrderCard from "./kitchen-order-card";
import { useServiceSession } from "./use-service-session";
import { useOperationQueue } from "./use-operation-queue";
type Vendor = { id: string; venue_id: string; name: string };
export default function KitchenDisplay() {
  const [ar, setAr] = useHallLanguage(),
    [vendors, setVendors] = useState<Vendor[]>([]),
    [vendorId, setVendorId] = useState(""),
    [actor, setActor] = useState(""),
    [renew, setRenew] = useState(false),
    [orders, setOrders] = useState<any[]>([]),
    [menu, setMenu] = useState<any>(null),
    [connected, setConnected] = useState(false),
    [error, setError] = useState(0),
    [tab, setTab] = useState("active"),
    [sound, setSound] = useState(false),
    [testNotice, setTestNotice] = useState(false),
    [thresholds, setThresholds] = useState({
      acknowledgement_seconds: 60,
      late_seconds: 300,
    }),
    [now, setNow] = useState(Date.now()),
    [dialog, setDialog] = useState<{
      order: any;
      kind: "reject" | "estimate" | "request";
    } | null>(null),
    [reason, setReason] = useState(""),
    [minutes, setMinutes] = useState(15);
  const paging = usePage(vendorId + ":" + tab);
  const [total, setTotal] = useState(0), [totals, setTotals] = useState<Record<string, number>>({});
  const [menuSearch, setMenuSearch] = useState("");
  const menuPaging = usePage(vendorId + ":" + menuSearch);
  const queryKey = `${vendorId}:${tab}:${paging.page}`;
  const currentQuery = useRef(queryKey);
  currentQuery.current = queryKey;
  const audio = useRef<AudioContext | null>(null),
    known = useRef(new Set<string>()),
    device = useRef(""),
    lastHeartbeat = useRef(0),
    testEvent = useRef(""),
    currentVendor = useRef(vendorId),
    t = (en: string, arabic: string) => (ar ? arabic : en),
    vendor = vendors.find((v) => v.id === vendorId),
    scope = { venue_id: vendor?.venue_id || "", vendor_id: vendorId };
  currentVendor.current = vendorId;
  const refresh = async () => {
    if (!vendor) return;
    try {
      const result = await operationCall("orders", { ...scope, status: tab, limit: paging.size, offset: paging.offset });
      if (currentQuery.current !== queryKey) return;
      const rows: any[] = result.orders;
      setTotal(result.pagination.total);
      setTotals(result.totals);
      if (paging.page > 1 && paging.offset >= result.pagination.total) { paging.setPage(Math.max(1, Math.ceil(result.pagination.total / paging.size))); return; }
      const unseen = rows.filter(
        (o) => o.status === "NEW" && !known.current.has(o.id),
      );
      if (unseen.length && sound && audio.current) {
        const oscillator = audio.current.createOscillator(),
          gain = audio.current.createGain();
        oscillator.connect(gain);
        gain.connect(audio.current.destination);
        gain.gain.setValueAtTime(0.12, audio.current.currentTime);
        oscillator.frequency.value = 880;
        oscillator.start();
        oscillator.stop(audio.current.currentTime + 0.3);
      }
      rows.forEach((o) => known.current.add(o.id));
      setOrders(rows);
      setConnected(true);
      setError(0);
      if (Date.now() - lastHeartbeat.current > 10000) {
        const heartbeat = await operationCall("heartbeat", {
          ...scope,
          device_key: device.current,
          label: "Kitchen tablet",
          seen: rows.slice(0, 100).map((o) => o.id),
        });
        if (currentQuery.current !== queryKey) return;
        if (
          heartbeat.test_event &&
          heartbeat.test_event !== testEvent.current
        ) {
          testEvent.current = heartbeat.test_event;
          setTestNotice(true);
          if (sound && audio.current) {
            const oscillator = audio.current.createOscillator(),
              gain = audio.current.createGain();
            oscillator.connect(gain);
            gain.connect(audio.current.destination);
            gain.gain.value = 0.12;
            oscillator.frequency.value = 880;
            oscillator.start();
            oscillator.stop(audio.current.currentTime + 0.3);
          }
        }
        setThresholds({
          acknowledgement_seconds: heartbeat.acknowledgement_seconds,
          late_seconds: heartbeat.late_seconds,
        });
        lastHeartbeat.current = Date.now();
      }
    } catch (e) {
      if (currentQuery.current !== queryKey) return;
      const code = e instanceof OperationError ? e.status : 503;
      setConnected(false);
      setError(code);
      if (code === 401 || code === 403) {
        setOrders([]);
        setMenu(null);
      }
    }
  };
  useServiceSession(renew);
  const queue = useOperationQueue(
    actor && vendorId ? `${actor}:${vendorId}` : "",
    refresh,
  );
  useEffect(() => {
    try {
      const saved = localStorage.getItem("hall-device");
      device.current =
        saved && /^[a-f0-9-]{36}$/.test(saved) ? saved : crypto.randomUUID();
      localStorage.setItem("hall-device", device.current);
      setAr(localStorage.getItem("hall-language") === "ar");
    } catch {
      device.current = crypto.randomUUID();
    }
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
        const rows = a.vendors.filter(
          (v: Vendor) =>
            a.platform_verified ||
            a.assignments.some(
              (s: any) =>
                (s.role === "venue_admin" && s.venueId === v.venue_id) ||
                (["vendor_admin", "kitchen_operator"].includes(s.role) &&
                  s.vendorId === v.id),
            ),
        );
        setVendors(rows);
        setVendorId(rows[0]?.id || "");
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
    lastHeartbeat.current = 0;
    void refresh();
    const tick = setInterval(() => {
        setNow(Date.now());
        void refresh();
      }, 5000),
      offline = () => setConnected(false),
      online = () => void refresh();
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    return () => {
      clearInterval(tick);
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", online);
    };
  }, [vendorId, sound, paging.page, tab]);
  useEffect(() => { known.current.clear(); setMenu(null); }, [vendorId]);
  useEffect(() => {
    let current = true;
    const load = () => {
      if (vendor) void operationCall("menu", { ...scope, limit: menuPaging.size, offset: menuPaging.offset, q: menuSearch }).then(value => {
        if (!current) return;
        if (menuPaging.page > 1 && menuPaging.offset >= value.pagination.total) {
          menuPaging.setPage(Math.max(1, Math.ceil(value.pagination.total / menuPaging.size)));
          return;
        }
        setMenu(value);
      }).catch(() => {});
    };
    load();
    const timer = setInterval(load, 5000);
    return () => { current = false; clearInterval(timer); };
  }, [vendorId, menuSearch, menuPaging.page]);
  const act = (o: any, status: string, why?: string) =>
    queue.enqueue("order-save", {
      id: o.id,
      version: o.version,
      reason: why || `Kitchen marked ${status.toLowerCase()}`,
      command: { action: "transition", status },
    });
  const menuChange = (command: Record<string, unknown>, reason: string) =>
    queue.enqueue("menu-save", { ...scope, command, reason });
  const done = ["DELIVERED", "COLLECTED", "REJECTED", "CANCELLED"],
    visible = orders.filter((o) =>
      tab === "completed"
        ? done.includes(o.status)
        : tab === "active"
          ? !done.includes(o.status)
          : o.status === tab,
    ),
    paused =
      menu?.profile?.paused_until &&
      Date.parse(menu.profile.paused_until) > now;
  return (
    <main
      id="main"
      tabIndex={-1}
      className="kds-live"
      dir={ar ? "rtl" : "ltr"}
      lang={ar ? "ar" : "en"}
    >
      <header className="kds-live-header">
        <a href="/staff" className="wordmark">
          Trayza<span>{t("Kitchen display", "شاشة المطبخ")}</span>
        </a>
        <div className="ops-actions">
          <Badge tone={connected ? "success" : "warning"}>
            {connected
              ? t("Connected", "متصل")
              : t("Offline · checking connection", "غير متصل · جارٍ التحقق")}
          </Badge>
          <Button
            variant="ghost"
            onClick={() => {
              setAr(!ar);
              try {
                localStorage.setItem("hall-language", ar ? "en" : "ar");
              } catch {}
            }}
          >
            {ar ? "English" : "العربية"}
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              void document.documentElement
                .requestFullscreen?.()
                .catch(() => {});
            }}
          >
            {t("Full screen", "ملء الشاشة")}
          </Button>
        </div>
      </header>
      <div className="ops-heading">
        <div>
          <p className="eyebrow">{t("SERVICE BOARD", "لوحة الخدمة")}</p>
          <h1>{t("Good food. Right on time.", "طعام رائع. في الموعد.")}</h1>
        </div>
        <Field label={t("Kitchen", "المطبخ")}>
          <select
            value={vendorId}
            disabled={!!queue.pending}
            onChange={(e) => setVendorId(e.target.value)}
          >
            {vendors.map((v) => (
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
          {(error === 401 || error === 403) && (
            <a href="/staff">{t("Sign in", "تسجيل الدخول")}</a>
          )}
        </p>
      )}
      {queue.pending && (
        <div role="status" className="ui-banner">
          {t(
            "Action saved on this tablet. Waiting for server confirmation.",
            "تم حفظ الإجراء على الجهاز. بانتظار تأكيد الخادم.",
          )}{" "}
          {queue.pending.review && (
            <>
              <Button variant="secondary" onClick={queue.discard}>
                {t(
                  "Discard and review current order",
                  "إلغاء ومراجعة الطلب الحالي",
                )}
              </Button>
              <Button variant="ghost" onClick={queue.retry}>
                {t("Retry saved action", "إعادة محاولة الإجراء المحفوظ")}
              </Button>
            </>
          )}
        </div>
      )}
      <div className="kds-controls">
        <Button
          variant="secondary"
          onClick={async () => {
            if (!audio.current) audio.current = new AudioContext();
            await audio.current.resume();
            setSound(!sound);
          }}
        >
          {sound
            ? t("Mute alerts", "كتم التنبيهات")
            : t("Enable order sound", "تفعيل صوت الطلبات")}
        </Button>
        <Button variant="ghost" onClick={() => void refresh()}>
          {t("Sync now", "مزامنة الآن")}
        </Button>
        {menu && (
          <>
            <Badge tone={paused ? "warning" : "success"}>
              {paused
                ? t("New orders paused", "الطلبات الجديدة متوقفة")
                : t("Taking new orders", "نستقبل الطلبات")}
            </Badge>
            <Button
              variant="secondary"
              disabled={!connected || !!queue.pending}
              onClick={() =>
                void menuChange(
                  {
                    type: "service",
                    version: menu.profile.version,
                    closed: menu.profile.closed,
                    paused_until: paused
                      ? null
                      : new Date(Date.now() + 15 * 60000).toISOString(),
                    pause_reason: paused ? "" : "Kitchen capacity",
                    temporary_prep_minutes: menu.profile.temporary_prep_minutes,
                    temporary_prep_until: menu.profile.temporary_prep_until,
                  },
                  paused
                    ? "Kitchen resumed ordering"
                    : "Kitchen paused orders for 15 minutes",
                )
              }
            >
              {paused
                ? t("Resume ordering", "استئناف الطلبات")
                : t("Pause for 15 minutes", "إيقاف لمدة ١٥ دقيقة")}
            </Button>
            <Field label={t("Search menu items", "البحث في المنتجات")}>
              <input type="search" value={menuSearch} onChange={e => setMenuSearch(e.target.value)} placeholder={t("Search all items…", "ابحث في كل المنتجات…")} />
            </Field>
            <Field label={t("Mark an item sold out", "تحديد منتج نافد")}>
              <select
                value=""
                disabled={!connected || !!queue.pending}
                onChange={(e) => {
                  const item = menu.items.find(
                    (i: any) => i.id === e.target.value,
                  );
                  if (item)
                    void menuChange(
                      {
                        type: "availability",
                        id: item.id,
                        version: item.version,
                        available: false,
                      },
                      "Kitchen marked item sold out",
                    );
                }}
              >
                <option value="">{t("Choose an item…", "اختر منتجاً…")}</option>
                {menu.items
                  .filter((i: any) => i.available && i.active)
                  .map((i: any) => (
                    <option key={i.id} value={i.id}>
                      {ar ? i.name_ar : i.name}
                    </option>
                  ))}
              </select>
            </Field>
            <Pagination page={menuPaging.page} total={menu.pagination.total} onChange={menuPaging.setPage} ar={ar} disabled={!!queue.pending} label={t("Menu item pages", "صفحات المنتجات")} />
          </>
        )}
      </div>
      <nav className="ops-tabs" aria-label={t("Order queues", "قوائم الطلبات")}>
        {["active", "NEW", "ACCEPTED", "PREPARING", "READY", "completed"].map(
          (state) => (
            <Button
              key={state}
              variant={tab === state ? "primary" : "ghost"}
              aria-pressed={tab === state}
              onClick={() => setTab(state)}
            >
              {state === "active"
                ? t("All active", "كل الطلبات النشطة")
                : state === "completed"
                  ? t("Completed", "المكتملة")
                  : stateLabel(state, ar)}{" "}
              ·{" "}
              {totals[state] || 0}
            </Button>
          ),
        )}
      </nav>
      <Pagination page={paging.page} total={total} onChange={paging.setPage} ar={ar} disabled={!!queue.pending} />
      <div className="kds-live-grid">
        {visible.map((o) => {
          const age = Math.max(
              0,
              Math.floor((now - Date.parse(o.placed_at || o.paid_at)) / 60000),
            ),
            late =
              !done.includes(o.status) &&
              (o.status === "NEW"
                ? (now - Date.parse(o.placed_at || o.paid_at)) / 1000 >
                  thresholds.acknowledgement_seconds
                : age > o.prep_minutes + thresholds.late_seconds / 60);
          return (
            <KitchenOrderCard
              key={o.id}
              order={o}
              ar={ar}
              age={age}
              late={late}
              completed={done.includes(o.status)}
              disabled={!!queue.pending}
              pending={queue.pending?.body.id === o.id}
              onTransition={(status) => void act(o, status)}
              onDialog={(kind) => {
                setDialog({ order: o, kind });
                setReason("");
                if (kind === "estimate") setMinutes(o.prep_minutes);
              }}
            />
          );
        })}
      </div>
      {testNotice && (
        <p role="status" className="ui-banner">
          {t("Test notification received.", "تم استلام إشعار الاختبار.")}{" "}
          <Button variant="ghost" onClick={() => setTestNotice(false)}>
            {t("Dismiss", "إغلاق")}
          </Button>
        </p>
      )}
      <Button
        variant="secondary"
        disabled={!connected || !!queue.pending}
        onClick={() =>
          void queue.enqueue("operation-save", {
            venue_id: scope.venue_id,
            reason: "Kitchen notification test",
            command: { action: "test_notification", vendor_id: vendorId },
          })
        }
      >
        {t("Test tablet notification", "اختبار إشعار الجهاز")}
      </Button>
      {connected && !visible.length && (
        <Card>
          <h2>{t("You’re all caught up.", "أنت على اطلاع بكل الطلبات.")}</h2>
          <p>
            {t(
              "New orders will appear here automatically.",
              "ستظهر الطلبات الجديدة هنا تلقائياً.",
            )}
          </p>
        </Card>
      )}
      {dialog && (
        <Dialog
          open
          title={
            dialog.kind === "request"
              ? t("Request venue review", "طلب مراجعة القاعة")
              : dialog.kind === "reject"
                ? t("Reject this kitchen order", "رفض طلب هذا المطبخ")
                : t("Adjust preparation time", "تعديل وقت التحضير")
          }
          closeLabel={t("Close", "إغلاق")}
          onClose={() => setDialog(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (dialog.kind === "request")
                void queue.enqueue("operation-save", {
                  venue_id: scope.venue_id,
                  reason,
                  command: {
                    action: "refund_request",
                    vendor_order_id: dialog.order.id,
                  },
                });
              else if (dialog.kind === "reject")
                void act(dialog.order, "REJECTED", reason);
              else
                void queue.enqueue("order-save", {
                  id: dialog.order.id,
                  version: dialog.order.version,
                  reason,
                  command: { action: "estimate", minutes },
                });
              setDialog(null);
            }}
          >
            {dialog.kind !== "estimate" ? (
              <p>
                {t(
                  "The venue manager will receive a refund request. This action does not refund payment.",
                  "سيستلم مدير القاعة طلب استرداد. هذا الإجراء لا يعيد المبلغ تلقائياً.",
                )}
              </p>
            ) : (
              <Field label={t("Preparation minutes", "دقائق التحضير")}>
                <input
                  type="number"
                  min={1}
                  max={180}
                  required
                  value={minutes}
                  onChange={(e) => setMinutes(Number(e.target.value))}
                />
              </Field>
            )}
            <Field label={t("Reason", "السبب")}>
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
