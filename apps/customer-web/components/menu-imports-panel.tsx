"use client";
import { useState } from "react";
import { Button, Card, Field } from "@hall/ui";
import { fils } from "../lib/menu-types";
export type MenuImport = {
  id: string;
  version: number;
  name: string;
  category: string;
  source_url: string;
  source_branch: string;
  status: string;
};
export default function MenuImportsPanel({
  entries,
  ar,
  busy,
  canCreate,
  onCreate,
  onDismiss,
}: {
  entries: MenuImport[];
  ar: boolean;
  busy: boolean;
  canCreate: boolean;
  onCreate: (entry: MenuImport, price: number) => void;
  onDismiss: (entry: MenuImport, reason: string) => void;
}) {
  const [search, setSearch] = useState(""),
    [prices, setPrices] = useState<Record<string, string>>({}),
    [notes, setNotes] = useState<Record<string, string>>({}),
    [limit, setLimit] = useState(20);
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  const pending = entries.filter(
    (entry) =>
      entry.status === "pending" &&
      `${entry.name} ${entry.category}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <section
      aria-label={t("Imported menu references", "مراجع القائمة المستوردة")}
    >
      <h2>
        {t(
          "Imported references awaiting verification",
          "عناصر مستوردة بانتظار التحقق",
        )}
      </h2>
      <p>
        {t(
          "Unknown prices are not zero-price products. Enter a verified price to begin editing, or dismiss an irrelevant reference with a reason. Imported items start unavailable until you enable them.",
          "السعر غير المعروف ليس سعراً مجانياً. أدخل سعراً متحققاً منه لبدء التحرير أو استبعد المرجع مع ذكر السبب. المنتجات المستوردة تبدأ غير متاحة للطلب.",
        )}
      </p>
      <Field label={t("Search references", "البحث في المراجع")}>
        <input
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setLimit(20);
          }}
        />
      </Field>
      {!canCreate && (
        <p>
          {t(
            "Create a menu category before importing an item.",
            "أنشئ فئة قبل استيراد منتج.",
          )}
        </p>
      )}
      {!pending.length && (
        <p role="status">
          {t("No pending references match.", "لا توجد مراجع معلقة مطابقة.")}
        </p>
      )}
      <div className="table-grid">
        {pending.slice(0, limit).map((entry) => {
          let price: number | null = null;
          try {
            price = fils(prices[entry.id] || "");
          } catch {}
          return (
            <Card key={entry.id}>
              <h3>{entry.name}</h3>
              <p>
                {entry.category} · {entry.source_branch}
              </p>
              <a href={entry.source_url} target="_blank" rel="noreferrer">
                {t("Review original source", "مراجعة المصدر الأصلي")}
              </a>
              <Field
                label={`${t("Verified price (AED)", "السعر المتحقق منه (درهم)")} · ${entry.name}`}
              >
                <input
                  inputMode="decimal"
                  value={prices[entry.id] || ""}
                  onChange={(event) =>
                    setPrices({ ...prices, [entry.id]: event.target.value })
                  }
                  placeholder={t("Enter confirmed price", "أدخل السعر المؤكد")}
                />
              </Field>
              <Button
                disabled={busy || !canCreate || price === null}
                onClick={() => price !== null && onCreate(entry, price)}
              >
                {t("Review and create menu item", "مراجعة وإنشاء المنتج")}
              </Button>
              <Field
                label={`${t("Reason to dismiss", "سبب الاستبعاد")} · ${entry.name}`}
              >
                <input
                  value={notes[entry.id] || ""}
                  maxLength={500}
                  onChange={(event) =>
                    setNotes({ ...notes, [entry.id]: event.target.value })
                  }
                />
              </Field>
              <Button
                variant="secondary"
                disabled={busy || (notes[entry.id] || "").trim().length < 3}
                onClick={() => onDismiss(entry, notes[entry.id])}
              >
                {t("Dismiss reference", "استبعاد المرجع")}
              </Button>
            </Card>
          );
        })}
      </div>
      {pending.length > limit && (
        <Button variant="secondary" onClick={() => setLimit(limit + 20)}>
          {t("Show more references", "عرض المزيد")}
        </Button>
      )}
    </section>
  );
}
