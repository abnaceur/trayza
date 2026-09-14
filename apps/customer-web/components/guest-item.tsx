"use client";
import { useState } from "react";
import { customerMenuDescription } from "../lib/customer-menu-copy";
import { Button, Field, Money, Badge } from "@hall/ui";
import type { PublicFoodItem, CartInputLine } from "../lib/guest-client";
import { allergenLabels, dietaryLabels } from "../lib/menu-types";
export default function GuestItem({
  item,
  ar,
  busy,
  error,
  onAdd,
  line,
  initialQuantity = 1,
}: {
  item: PublicFoodItem;
  ar: boolean;
  busy: boolean;
  error: string;
  onAdd: (line: CartInputLine) => Promise<void>;
  line?: CartInputLine;
  initialQuantity?: number;
}) {
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  const [lineId] = useState(() => line?.line_id || crypto.randomUUID()),
    [selected, setSelected] = useState<Record<string, string[]>>(() =>
      Object.fromEntries(
        item.modifiers.map((g) => [
          g.id,
          (line?.selected[g.id] || []).filter((id) =>
            g.options.some((o) => o.id === id && o.available),
          ),
        ]),
      ),
    ),
    [quantity, setQuantity] = useState(line?.quantity || initialQuantity),
    [notes, setNotes] = useState(line?.notes || ""),
    [validation, setValidation] = useState("");
  const unit =
    item.price_fils +
    item.modifiers.reduce(
      (n, g) =>
        n +
        g.options
          .filter((o) => (selected[g.id] || []).includes(o.id))
          .reduce((v, o) => v + o.price_fils, 0),
      0,
    );
  const gross = item.price_includes_vat
    ? unit * quantity
    : unit * quantity + Math.round((unit * quantity * item.vat_bps) / 10000);
  return (
    <form
      className="guest-item-form"
      onSubmit={(e) => {
        e.preventDefault();
        const invalid = item.modifiers.find(
          (g) =>
            (selected[g.id] || []).length < g.min ||
            (selected[g.id] || []).length > g.max,
        );
        if (invalid) {
          setValidation(
            t(
              `Choose ${invalid.min}–${invalid.max} options for ${invalid.name}.`,
              `اختر من ${invalid.min} إلى ${invalid.max} خيارات لـ${invalid.name_ar}.`,
            ),
          );
          return;
        }
        setValidation("");
        void onAdd({
          line_id: lineId,
          item_id: item.id,
          quantity,
          selected,
          notes,
        });
      }}
    >
      {item.image && (
        <img className="menu-image-preview" src={item.image} alt="" />
      )}
      {customerMenuDescription(ar ? item.description_ar : item.description) && (
        <p>{customerMenuDescription(ar ? item.description_ar : item.description)}</p>
      )}
      <div className="ops-actions">
        {item.dietary.map((d) => (
          <Badge key={d}>{dietaryLabels[d]?.[ar ? 1 : 0] || d}</Badge>
        ))}
      </div>
      {item.allergens.length > 0 && (
        <p className="guest-allergens">
          {t("Contains:", "يحتوي على:")}{" "}
          {item.allergens
            .map((a) => allergenLabels[a]?.[ar ? 1 : 0] || a)
            .join(ar ? "، " : ", ")}
        </p>
      )}
      <p className="muted">
        {t(
          "For allergy questions, speak to the kitchen before ordering.",
          "للاستفسار عن الحساسية، تحدث مع المطعم قبل الطلب.",
        )}
      </p>
      {(validation || error) && (
        <p role="alert" className="ui-banner">
          {validation || error}
        </p>
      )}
      {item.modifiers.map((g) => (
        <fieldset className="guest-modifiers" key={g.id}>
          <legend>
            {ar ? g.name_ar : g.name}{" "}
            <Badge>
              {g.min ? t("Required", "مطلوب") : t("Optional", "اختياري")}
            </Badge>
          </legend>
          <p className="muted">
            {t(`Choose ${g.min}–${g.max}`, `اختر ${g.min}–${g.max}`)}
          </p>
          {g.options.map((o) => {
            const choices = selected[g.id] || [],
              checked = choices.includes(o.id),
              disabled =
                !o.available ||
                (!checked && g.max > 1 && choices.length >= g.max);
            return (
              <label className="guest-option" key={o.id}>
                <input
                  type={g.max === 1 ? "radio" : "checkbox"}
                  name={g.id}
                  checked={checked}
                  disabled={disabled}
                  onChange={(e) =>
                    setSelected({
                      ...selected,
                      [g.id]:
                        g.max === 1
                          ? [o.id]
                          : e.target.checked
                            ? [...choices, o.id]
                            : choices.filter((id) => id !== o.id),
                    })
                  }
                />
                <span>
                  {ar ? o.name_ar : o.name}
                  {!o.available && (
                    <small>{t(" · Unavailable", " · غير متاح")}</small>
                  )}
                </span>
                <span>
                  {o.price_fils > 0 ? (
                    <>
                      +<Money amount={o.price_fils} locale={ar ? "ar" : "en"} />
                      {!item.price_includes_vat && item.vat_bps > 0 && <small>{t(" + VAT", " + الضريبة")}</small>}
                    </>
                  ) : (
                    t("Included", "مشمول")
                  )}
                </span>
              </label>
            );
          })}
          {g.min === 0 && (selected[g.id] || []).length > 0 && (
            <Button
              variant="ghost"
              onClick={() => setSelected({ ...selected, [g.id]: [] })}
            >
              {t("Clear selection", "إلغاء الاختيار")}
            </Button>
          )}
        </fieldset>
      ))}
      <Field
        label={t(
          "Notes for the kitchen (optional)",
          "ملاحظات للمطعم (اختياري)",
        )}
        hint={t(
          "Up to 500 characters. Extras must be selected above.",
          "حتى ٥٠٠ حرف. اختر الإضافات من الأعلى.",
        )}
      >
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          maxLength={500}
        />
      </Field>
      <div className="guest-item-action">
        <div className="quantity-control">
          <Button
            variant="secondary"
            aria-label={t("Decrease quantity", "تقليل الكمية")}
            disabled={quantity <= 1}
            onClick={() => setQuantity(quantity - 1)}
          >
            −
          </Button>
          <output aria-label={t("Quantity", "الكمية")}>{quantity}</output>
          <Button
            variant="secondary"
            aria-label={t("Increase quantity", "زيادة الكمية")}
            disabled={quantity >= 20}
            onClick={() => setQuantity(quantity + 1)}
          >
            +
          </Button>
        </div>
        <Button type="submit" disabled={busy || !item.available}>
          {line
            ? t("Save changes", "حفظ التغييرات")
            : t("Add to basket", "أضف للسلة")}{" "}
          · <Money amount={gross} locale={ar ? "ar" : "en"} />
        </Button>
      </div>
    </form>
  );
}
