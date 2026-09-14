"use client";
import { useEffect, useRef, useState } from "react";
import { Button, Card, Field, Badge } from "@hall/ui";
import { staffCall } from "../lib/menu-types";
const checks = {
  branch_menu: [
    "This branch’s full menu has been verified",
    "تم التحقق من قائمة هذا الفرع كاملة",
  ],
  prices_tax: [
    "Prices and VAT treatment are approved",
    "تم اعتماد الأسعار وضريبة القيمة المضافة",
  ],
  options_allergens: [
    "Required options and allergen information are verified",
    "تم التحقق من الخيارات ومسببات الحساسية",
  ],
  arabic: [
    "Arabic names and descriptions are reviewed",
    "تمت مراجعة الأسماء والأوصاف العربية",
  ],
  image_rights: [
    "Logo and food-image usage is authorized",
    "استخدام الشعار وصور الطعام مصرح به",
  ],
  restaurant_authority: [
    "The restaurant has authorized this listing",
    "المطعم وافق على هذه الصفحة",
  ],
  fulfillment_hours: [
    "Pickup, table delivery and opening hours are verified",
    "تم التحقق من الاستلام والتوصيل وساعات العمل",
  ],
} as const;
type ReviewData = {
  review: {
    status: string;
    version: number;
    checklist: Record<string, boolean>;
    evidence_reference: string;
    review_note: string;
  };
  snapshot: { hash: string; itemCount: number; pendingImports: number };
  can_review: boolean;
  required_for_ordering: boolean;
};
export default function MenuReviewPanel({
  venueId,
  vendorId,
  ar,
}: {
  venueId: string;
  vendorId: string;
  ar: boolean;
}) {
  const [data, setData] = useState<ReviewData | null>(null),
    [selected, setSelected] = useState<Record<string, boolean>>({});
  const [reference, setReference] = useState(""),
    [reason, setReason] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const pending = useRef<{ body: string; key: string } | null>(null);
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  const scope = { venue_id: venueId, vendor_id: vendorId };
  const refresh = async () => {
    const result: ReviewData = await staffCall("menu-review", scope);
    setData(result);
    setSelected(result.review.checklist);
    setReference(result.review.evidence_reference);
  };
  useEffect(() => {
    void refresh().catch(() =>
      setError(
        t(
          "Unable to load menu review. Retry.",
          "تعذر تحميل المراجعة. حاول مجدداً.",
        ),
      ),
    );
  }, [venueId, vendorId]);
  const save = async (action: "submit" | "approve" | "reject") => {
    if (!data) return;
    setBusy(true);
    setError("");
    const body = {
      ...scope,
      version: data.review.version,
      content_hash: data.snapshot.hash,
      action,
      checklist: selected,
      evidence_reference: reference,
      reason,
    };
    const signature = JSON.stringify(body);
    if (pending.current?.body !== signature)
      pending.current = { body: signature, key: crypto.randomUUID() };
    try {
      await staffCall("menu-review-save", {
        ...body,
        key: pending.current.key,
      });
      pending.current = null;
      setReason("");
      await refresh();
    } catch {
      setError(
        t(
          "Could not confirm review. Refresh if the menu changed. Approval requires a different venue administrator and a complete submission.",
          "تعذر تأكيد المراجعة. حدّث الصفحة إذا تغيرت القائمة. الاعتماد يتطلب مديراً آخر وطلباً مكتملاً.",
        ),
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card>
      <h2>{t("Menu approval", "اعتماد القائمة")}</h2>
      <p>
        {t(
          "Submit verified restaurant information for independent venue review. Editing menu content returns it to draft. Approval never enables ordering by itself.",
          "أرسل بيانات المطعم المتحقق منها لمراجعة مستقلة. تعديل القائمة يعيدها إلى مسودة. الاعتماد لا يفعّل الطلبات تلقائياً.",
        )}
      </p>
      {error && <p role="alert">{error}</p>}
      <Button
        variant="secondary"
        onClick={() =>
          void refresh().catch(() =>
            setError(t("Review unavailable", "المراجعة غير متاحة")),
          )
        }
      >
        {t("Refresh review", "تحديث المراجعة")}
      </Button>
      {!data ? (
        <p role="status">{t("Loading review…", "جارٍ تحميل المراجعة…")}</p>
      ) : (
        <>
          <p>
            <Badge>
              {(
                {
                  draft: ["Draft", "مسودة"],
                  submitted: ["Submitted", "قيد المراجعة"],
                  approved: ["Approved", "معتمد"],
                  rejected: ["Changes required", "تعديلات مطلوبة"],
                } as Record<string, string[]>
              )[data.review.status]?.[ar ? 1 : 0] ?? data.review.status}
            </Badge>
          </p>
          {data.review.review_note && <p>{data.review.review_note}</p>}
          {!!data.snapshot.pendingImports && (
            <p role="status">
              {t(
                "Resolve imported references before submitting:",
                "راجع العناصر المستوردة قبل الإرسال:",
              )}{" "}
              {data.snapshot.pendingImports}
            </p>
          )}
          <fieldset disabled={busy}>
            <legend>
              {t("Restaurant verification checklist", "قائمة التحقق من المطعم")}
            </legend>
            {Object.entries(checks).map(([key, labels]) => (
              <label className="check-row" key={key}>
                <input
                  type="checkbox"
                  checked={selected[key] === true}
                  onChange={(event) =>
                    setSelected({ ...selected, [key]: event.target.checked })
                  }
                />{" "}
                {labels[ar ? 1 : 0]}
              </label>
            ))}
          </fieldset>
          <Field
            label={t(
              "Approval evidence reference (no passwords or payment data)",
              "مرجع مستندات الموافقة (بدون كلمات مرور أو بيانات دفع)",
            )}
          >
            <input
              value={reference}
              onChange={(event) => setReference(event.target.value)}
              maxLength={1000}
            />
          </Field>
          <Field label={t("Review note / reason", "ملاحظة المراجعة / السبب")}>
            <input
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={500}
            />
          </Field>
          <div className="staff-actions">
            <Button
              disabled={
                busy ||
                reason.trim().length < 3 ||
                reference.trim().length < 10 ||
                !data.snapshot.itemCount ||
                data.snapshot.pendingImports > 0 ||
                Object.keys(checks).some((key) => !selected[key])
              }
              onClick={() => void save("submit")}
            >
              {t("Submit for review", "إرسال للمراجعة")}
            </Button>
            {data.can_review && data.review.status === "submitted" && (
              <>
                <Button
                  disabled={busy || reason.trim().length < 3}
                  onClick={() => void save("approve")}
                >
                  {t("Approve reviewed menu", "اعتماد القائمة المراجعة")}
                </Button>
                <Button
                  variant="secondary"
                  disabled={busy || reason.trim().length < 3}
                  onClick={() => void save("reject")}
                >
                  {t("Request changes", "طلب تعديلات")}
                </Button>
              </>
            )}
          </div>
        </>
      )}
    </Card>
  );
}
