"use client";
import { RemoteList } from "./pagination";
import { useEffect, useState, useRef } from "react";
import { Button, Card, Field, Money } from "@hall/ui";
import { staffCall } from "../lib/menu-types";
import { useHallLanguage } from "./use-hall-language";
export default function BankSettlementWorkspace() {
  const [ar, setAr] = useHallLanguage(),
    t = (en: string, a: string) => (ar ? a : en);
  const [venues, setVenues] = useState<any[]>([]),
    [venue, setVenue] = useState(""),
    [records, setRecords] = useState<any[]>([]),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const [password, setPassword] = useState(""),
    [reason, setReason] = useState(""),
    [configuration, setConfiguration] = useState(""),
    [statements, setStatements] = useState(""),
    [amount, setAmount] = useState(""),
    [reference, setReference] = useState(""),
    [evidence, setEvidence] = useState(""),
    [digest, setDigest] = useState(""),
    [date, setDate] = useState("");
  const pending = useRef<{ hash: string; key: string } | null>(null);
  const [availableStatements, setAvailableStatements] = useState<any[]>([]);
  useEffect(() => {
    void staffCall("access")
      .then((a) => {
        const permitted = a.venues.filter(
          (v: any) =>
            a.platform_verified ||
            a.assignments.some(
              (s: any) => s.role === "venue_admin" && s.venueId === v.id,
            ),
        );
        setVenues(permitted);
        setVenue(permitted[0]?.id || "");
      })
      .catch(() => setMessage("failed"));
  }, []);
  useEffect(() => {
    if (!venue) return;
    let cancelled = false;
    setRecords([]);
    setAvailableStatements([]);
    setConfiguration("");
    setStatements("");
    setAmount("");
    void staffCall("bank-settlements", { venue_id: venue })
      .then((d) => {
        if (!cancelled) {
          setRecords(d.records);
          setAvailableStatements(d.statements);
        }
      })
      .catch(() => setMessage("failed"));
    return () => {
      cancelled = true;
    };
  }, [venue]);
  const send = async (command: any) => {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const body = { venue_id: venue, reason, command },
        hash = JSON.stringify(body);
      if (pending.current?.hash !== hash)
        pending.current = { hash, key: crypto.randomUUID() };
      await staffCall("bank-settlement-save", {
        ...body,
        key: pending.current.key,
        password,
      });
      pending.current = null;
      setPassword("");
      setRecords(
        (await staffCall("bank-settlements", { venue_id: venue })).records,
      );
      setMessage("saved");
    } catch {
      setMessage("failed");
    } finally {
      setBusy(false);
    }
  };
  return (
    <main
      id="main"
      tabIndex={-1}
      className="ops-workspace"
      style={{ overflowWrap: "anywhere" }}
      dir={ar ? "rtl" : "ltr"}
    >
      <header className="ops-header">
        <a href="/settlements">
          {t("Back to reconciliation", "العودة إلى المطابقة")}
        </a>
        <Button variant="ghost" onClick={() => setAr(!ar)}>
          {ar ? "English" : "العربية"}
        </Button>
      </header>
      <div className="ops-content">
        <h1>{t("Bank payout review", "مراجعة التحويلات البنكية")}</h1>
        <p>
          {t(
            "This records a bank credit against reconciled provider statements. A different authorized reviewer must inspect the evidence. It does not send money or replace provider approval. Keep evidence in your approved restricted document store; enter its reference and SHA-256 fingerprint, not bank credentials.",
            "يسجل هذا التحويل البنكي مقابل كشوف مزود الدفع المطابقة. يجب أن يفحص الأدلة مراجع آخر مخوّل. لا يرسل أموالاً ولا يستبدل موافقة المزود. احفظ الأدلة في مخزن مستندات مقيد ومعتمد وأدخل مرجعها وبصمة SHA-256، وليس بيانات الدخول البنكية.",
          )}
        </p>
        <Field label={t("Venue", "القاعة")}>
          <select disabled={busy} value={venue} onChange={(e) => {setVenue(e.target.value);setPassword("");setReference("");setEvidence("");setDigest("");setDate("");}}>
            {venues.map((v) => (
              <option key={v.id} value={v.id}>
                {ar ? v.name_ar || v.name : v.name}
              </option>
            ))}
          </select>
        </Field>
        {message && (
          <p
            className="ui-banner"
            role={message === "saved" ? "status" : "alert"}
          >
            {message === "saved"
              ? t(
                  "Recorded. Review status is shown below.",
                  "تم التسجيل. حالة المراجعة أدناه.",
                )
              : t(
                  "Could not complete the action. Check permissions, password, statement totals, duplicate allocation and independent reviewer requirements.",
                  "تعذر إكمال الإجراء. راجع الصلاحيات وكلمة المرور وإجماليات الكشوف وتكرار التخصيص وشرط المراجع المستقل.",
                )}
          </p>
        )}
        <Card>
          <Field label={t("Current password", "كلمة المرور الحالية")}>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <Field label={t("Reason / review notes", "السبب / ملاحظات المراجعة")}>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={500}
            />
          </Field>
        </Card>
        <Card>
          <h2>{t("Provider statements", "كشوف مزود الدفع")}</h2>
          <p>
            {t(
              "Reconcile provider totals first. Select statements from one merchant account; the server rechecks amounts and previous allocations before recording.",
              "طابق إجماليات المزود أولاً. اختر كشوفاً من حساب تاجر واحد؛ يعيد الخادم فحص المبالغ والتخصيصات السابقة قبل التسجيل.",
            )}
          </p>
          {!availableStatements.length && (
            <p>
              {t(
                "No live provider statements are available yet.",
                "لا تتوفر كشوف دفع فعلية بعد.",
              )}
            </p>
          )}
          <RemoteList<any> operation="bank-settlements" scope={{ venue_id: venue }} field="statements" refreshKey={availableStatements} ar={ar} render={(s) => (
            <p key={s.id} style={{ overflowWrap: "anywhere" }}>
              {s.reference} ·{" "}
              <Money amount={s.net_fils} locale={ar ? "ar" : "en"} />{" "}
              <Button
                disabled={busy}
                onClick={() => {
                  setConfiguration(s.configuration_id);
                  setStatements(s.id);
                  setAmount(String(s.net_fils));
                }}
              >
                {t("Use this statement", "استخدام هذا الكشف")}
              </Button>
            </p>
          )} />
        </Card>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send({
              action: "record",
              configuration_id: configuration,
              statement_ids: statements
                .split(",")
                .map((x) => x.trim())
                .filter(Boolean),
              amount_fils: Number(amount),
              reference,
              evidence_reference: evidence,
              evidence_sha256: digest,
              paid_at: new Date(date).toISOString(),
            });
          }}
        >
          <Card>
            <h2>{t("Record bank credit", "تسجيل تحويل بنكي")}</h2>
            <div className="ops-form">
              {[
                [
                  "Configuration ID",
                  "معرّف إعداد الدفع",
                  configuration,
                  setConfiguration,
                ],
                [
                  "Statement IDs (comma separated)",
                  "معرّفات الكشوف (مفصولة بفواصل)",
                  statements,
                  setStatements,
                ],
                ["Bank reference", "مرجع البنك", reference, setReference],
                [
                  "Restricted evidence reference",
                  "مرجع الأدلة المقيد",
                  evidence,
                  setEvidence,
                ],
                ["Evidence SHA-256", "بصمة الأدلة SHA-256", digest, setDigest],
              ].map(([en, a, value, setter]: any) => (
                <Field key={en} label={t(en, a)}>
                  <input
                    required
                    value={value}
                    onChange={(e) => setter(e.target.value)}
                    maxLength={en.startsWith("Statement") ? 10000 : 500}
                  />
                </Field>
              ))}
              <Field
                label={t(
                  "Amount (AED fils; 100 fils = AED 1)",
                  "المبلغ بالفلس (١٠٠ فلس = درهم واحد)",
                )}
              >
                <input
                  required
                  type="number"
                  min={1}
                  max={100000000}
                  step={1}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </Field>
              <Field
                label={t(
                  "Bank credit date (local time)",
                  "تاريخ التحويل (بالتوقيت المحلي)",
                )}
              >
                <input
                  required
                  type="datetime-local"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </Field>
            </div>
            <Button
              type="submit"
              disabled={busy || !password || reason.trim().length < 3}
            >
              {t("Record for independent review", "تسجيل للمراجعة المستقلة")}
            </Button>
          </Card>
        </form>
        <RemoteList<any> operation="bank-settlements" scope={{ venue_id: venue }} field="records" refreshKey={records} ar={ar} render={(r) => (
          <Card key={r.id}>
            <h2>{r.reference}</h2>
            <p>
              {r.id} ·{" "}
              <Money amount={r.amount_fils} locale={ar ? "ar" : "en"} />
            </p>
            <p>
              {r.status === "pending"
                ? t("Awaiting independent review", "بانتظار مراجعة مستقلة")
                : r.status === "verified"
                  ? t(
                      "Manually verified by a second reviewer",
                      "تم التحقق يدوياً بواسطة مراجع ثانٍ",
                    )
                  : t("Rejected", "مرفوض")}
            </p>
            <p>{r.evidence_reference}</p>
            <p style={{ overflowWrap: "anywhere" }}>{r.evidence_sha256}</p>
            <p>
              {r.recorded_by} → {r.reviewed_by || "—"}
            </p>
            {r.status !== "rejected" && (
              <div className="ops-actions">
                {(r.status === "pending" ? ["verified", "rejected"] : ["rejected"]).map((decision) => (
                  <Button
                    key={decision}
                    disabled={busy || !password || reason.trim().length < 3}
                    onClick={() =>
                      void send({ action: "review", id: r.id, decision })
                    }
                  >
                    {decision === "verified"
                      ? t("Evidence checked: verify", "تم فحص الأدلة: اعتماد")
                      : t("Reject / revoke evidence", "رفض / إلغاء اعتماد الأدلة")}
                  </Button>
                ))}
              </div>
            )}
          </Card>
        )} />
      </div>
    </main>
  );
}
