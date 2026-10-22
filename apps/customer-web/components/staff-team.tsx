"use client";
import { RemoteList } from "./pagination";
import { nameFor } from "../lib/menu-types";
import { useEffect, useState } from "react";
import { Button, Field, Dialog, Badge } from "@hall/ui";
const labels: Record<string, [string, string]> = {
  platform_admin: ["Platform administrator", "مدير المنصة"],
  venue_admin: ["Venue administrator", "مدير القاعة"],
  vendor_admin: ["Vendor administrator", "مدير المطعم"],
  kitchen_operator: ["Kitchen operator", "موظف المطبخ"],
  floor_runner: ["Floor runner", "موظف التوصيل للطاولات"],
  support_auditor: ["Support auditor", "مدقق الدعم"],
};
type Scope = { role: string; venueId: string | null; vendorId: string | null };
type Row = {
  id: string;
  actor_id: string;
  role: string;
  version: number;
  revoked_at: string | null;
  email?: string;
  expires_at?: string | null;
};
type Invitation = {
  id: string;
  email: string;
  role: string;
  delivery: string;
  used_at: string | null;
};
export default function StaffTeam({
  locale,
  call,
}: {
  locale: "en" | "ar";
  call: (operation: string, body?: Record<string, unknown>) => Promise<any>;
}) {
  const ar = locale === "ar",
    text = (en: string, arabic: string) => (ar ? arabic : en);
  const [access, setAccess] = useState<{
    platform_verified: boolean;
    assignments: Scope[];
    venues: { id: string; name: string }[];
    vendors: {
      id: string;
      venue_id: string;
      seller_id: string;
      name: string;
    }[];
  } | null>(null);
  const [scopeIndex, setScopeIndex] = useState(0),
    [rows, setRows] = useState<Row[]>([]),
    [invites, setInvites] = useState<Invitation[]>([]);
  const [email, setEmail] = useState(""),
    [role, setRole] = useState("floor_runner"),
    [vendor, setVendor] = useState(""),
    [expiry, setExpiry] = useState("");
  const [reason, setReason] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [cancelInvite, setCancelInvite] = useState<Invitation | null>(null);
  const [revoke, setRevoke] = useState<Row | null>(null),
    [revokeReason, setRevokeReason] = useState("");
  const managers =
    access?.assignments.filter(
      (a) =>
        ["platform_admin", "venue_admin", "vendor_admin"].includes(a.role) &&
        (a.role !== "platform_admin" || access?.platform_verified),
    ) || [];
  const scopes: Scope[] = managers.some((a) => a.role === "platform_admin")
    ? [
        { role: "platform_admin", venueId: null, vendorId: null },
        ...(access?.venues || []).map((v) => ({
          role: "venue_admin",
          venueId: v.id,
          vendorId: null,
        })),
      ]
    : managers;
  const scope = scopes[scopeIndex];
  const vendorRole = ["vendor_admin", "kitchen_operator"].includes(role);
  const query = { venue_id: scope?.venueId, vendor_id: scope?.vendorId };
  const refresh = async () => {
    if (!scope) return;
    const [staff, invitations] = await Promise.all([
      call("assignments", query),
      call("invitations", query),
    ]);
    setRows(staff.assignments);
    setInvites(invitations.invitations);
  };
  useEffect(() => {
    void call("access")
      .then(setAccess)
      .catch(() =>
        setError(
          text(
            "Verify your account to manage the team.",
            "تحقق من حسابك لإدارة الفريق.",
          ),
        ),
      );
  }, []);
  useEffect(() => {
    setRows([]);
    setInvites([]);
    setVendor(scope?.vendorId || "");
    setRole(
      scope?.role === "platform_admin"
        ? "platform_admin"
        : scope?.vendorId
          ? "kitchen_operator"
          : "floor_runner",
    );
    void refresh().catch(() =>
      setError(
        text(
          "Team access is unavailable. Sign in again if your permissions changed.",
          "تعذر عرض الفريق. سجّل الدخول مجدداً إذا تغيّرت صلاحياتك.",
        ),
      ),
    );
  }, [access, scopeIndex]);
  const perform = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch {
      setError(
        text(
          "The change was not accepted. Check your scope and try again.",
          "لم يُقبل التغيير. تحقق من الصلاحيات وحاول مجدداً.",
        ),
      );
    } finally {
      setBusy(false);
    }
  };
  if (!access)
    return (
      <p role="status">
        {error || text("Loading your team…", "جارٍ تحميل الفريق…")}
      </p>
    );
  if (!scopes.length)
    return (
      <p>
        {text("Your assigned workspaces", "مساحات العمل المخصصة لك")}:{" "}
        {access.assignments.map((a) => labels[a.role]?.[ar ? 1 : 0]).join("، ")}
      </p>
    );
  return (
    <section className="staff-team">
      <h2>{text("Your team", "فريقك")}</h2>
      {error && (
        <p role="alert" className="ui-error">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="ui-banner">
          {notice}
        </p>
      )}
      <Field label={text("Manage workspace", "إدارة مساحة العمل")}>
        <select
          value={scopeIndex}
          onChange={(e) => setScopeIndex(Number(e.target.value))}
        >
          {scopes.map((s, i) => (
            <option key={i} value={i}>
              {s.venueId
                ? access.venues.find((v) => v.id === s.venueId)?.name
                : text("Platform", "المنصة")}
              {s.vendorId
                ? ` · ${access.vendors.find((v) => v.id === s.vendorId)?.name || text("Vendor team", "فريق المطعم")}`
                : ""}
            </option>
          ))}
        </select>
      </Field>
      <h3>{text("Invite a colleague", "دعوة زميل")}</h3>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void perform(async () => {
            await call("invite", {
              email,
              role,
              venue_id: scope.venueId,
              vendor_id: vendorRole ? scope.vendorId || vendor : null,
              expires_at: expiry
                ? new Date(`${expiry}+04:00`).toISOString()
                : null,
              reason,
            });
            setEmail("");
            setReason("");
            setNotice(
              text(
                "Invitation queued. Delivery status appears below.",
                "تمت إضافة الدعوة للإرسال. تظهر حالة التسليم أدناه.",
              ),
            );
            await refresh();
          });
        }}
      >
        <Field label={text("Colleague’s email", "بريد الزميل الإلكتروني")}>
          <input
            type="email"
            required
            maxLength={254}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            dir="ltr"
          />
        </Field>
        <Field label={text("Role", "الدور")}>
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            {Object.keys(labels)
              .filter((r) =>
                !scope?.venueId
                  ? r === "platform_admin"
                  : scope.vendorId
                    ? ["vendor_admin", "kitchen_operator"].includes(r)
                    : r !== "platform_admin",
              )
              .map((r) => (
                <option key={r} value={r}>
                  {labels[r][ar ? 1 : 0]}
                </option>
              ))}
          </select>
        </Field>
        {vendorRole && !scope.vendorId && (
          <Field label={text("Kitchen", "المطبخ")}>
            <select
              required
              value={vendor}
              onChange={(e) => setVendor(e.target.value)}
            >
              <option value="">
                {text("Select a kitchen", "اختر المطبخ")}
              </option>
              {access.vendors
                .filter((v) => v.venue_id === scope.venueId)
                .map((v) => (
                  <option key={v.id} value={v.id}>
                    {nameFor(v, locale === "ar")}
                  </option>
                ))}
            </select>
          </Field>
        )}
        <Field
          label={text(
            "Access expires (UAE time; required for auditors)",
            "انتهاء الصلاحية (بتوقيت الإمارات؛ إلزامي للمدققين)",
          )}
        >
          <input
            type="datetime-local"
            required={role === "support_auditor"}
            value={expiry}
            onChange={(e) => setExpiry(e.target.value)}
          />
        </Field>
        <Field label={text("Reason for access", "سبب منح الصلاحية")}>
          <input
            required
            minLength={3}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>
        <Button type="submit" disabled={busy}>
          {text("Send invitation", "إرسال الدعوة")}
        </Button>
      </form>
      <h3>{text("Staff access", "صلاحيات الموظفين")}</h3>
      {!rows.length && (
        <p>
          {text(
            "No assignments in this workspace.",
            "لا توجد صلاحيات في مساحة العمل هذه.",
          )}
        </p>
      )}
      <RemoteList<Row> operation="assignments" scope={query} field="assignments" refreshKey={rows} ar={ar} render={(row) => (
        <div key={row.id} className="staff-team-row">
          <div>
            <strong>{row.email || row.actor_id}</strong>
            <p>{labels[row.role]?.[ar ? 1 : 0]}</p>
          </div>
          {row.revoked_at ? (
            <Badge>{text("Revoked", "ملغاة")}</Badge>
          ) : (
            <Button
              variant="secondary"
              onClick={() => {
                setRevoke(row);
                setRevokeReason("");
              }}
            >
              {text("Revoke access", "إلغاء الصلاحية")}
            </Button>
          )}
        </div>
      )} />
      <h3>{text("Invitations", "الدعوات")}</h3>
      {!invites.length && (
        <p>{text("No invitations yet.", "لا توجد دعوات بعد.")}</p>
      )}
      <RemoteList<Invitation> operation="invitations" scope={query} field="invitations" refreshKey={invites} ar={ar} render={(i) => (
        <div key={i.id} className="staff-team-row">
          <span>{i.email}</span>
          <Badge tone={i.delivery === "failed" ? "danger" : "neutral"}>
            {i.used_at
              ? text("Closed", "مغلقة")
              : i.delivery === "sent"
                ? text("Sent", "مرسلة")
                : i.delivery === "failed"
                  ? text("Delivery failed", "فشل التسليم")
                  : text("Pending", "قيد الانتظار")}
          </Badge>
          {!i.used_at && (
            <Button
              variant="ghost"
              onClick={() => {
                setCancelInvite(i);
                setRevokeReason("");
              }}
            >
              {text("Cancel invitation", "إلغاء الدعوة")}
            </Button>
          )}
        </div>
      )} />
      <Dialog
        closeLabel={text("Close", "إغلاق")}
        open={!!revoke || !!cancelInvite}
        onClose={() => {
          setRevoke(null);
          setCancelInvite(null);
        }}
        title={
          cancelInvite
            ? text("Cancel invitation?", "إلغاء الدعوة؟")
            : text("Revoke staff access?", "إلغاء صلاحية الموظف؟")
        }
      >
        <p>
          {text(
            "Their current sessions will end. Other assignments remain available after they sign in again.",
            "ستنتهي جلساته الحالية. تبقى الصلاحيات الأخرى متاحة بعد تسجيل الدخول مجدداً.",
          )}
        </p>
        <Field label={text("Reason", "السبب")}>
          <input
            value={revokeReason}
            maxLength={500}
            onChange={(e) => setRevokeReason(e.target.value)}
          />
        </Field>
        <Button
          disabled={busy || revokeReason.trim().length < 3}
          onClick={() =>
            void perform(async () => {
              if (cancelInvite)
                await call("cancel-invitation", {
                  id: cancelInvite.id,
                  reason: revokeReason,
                });
              else
                await call("revoke", {
                  id: revoke!.id,
                  version: revoke!.version,
                  reason: revokeReason,
                });
              setRevoke(null);
              setCancelInvite(null);
              await refresh();
            })
          }
        >
          {text("Confirm revocation", "تأكيد الإلغاء")}
        </Button>
      </Dialog>
    </section>
  );
}
