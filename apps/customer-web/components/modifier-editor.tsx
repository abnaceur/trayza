"use client";
import { Button, Field } from "@hall/ui";
import type { Modifier } from "../lib/menu-types";
import { fils, priceInput } from "../lib/menu-types";
export default function ModifierEditor({
  value,
  onChange,
  ar,
}: {
  value: Modifier[];
  onChange: (v: Modifier[]) => void;
  ar: boolean;
}) {
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  const update = (index: number, patch: Partial<Modifier>) =>
    onChange(value.map((g, i) => (i === index ? { ...g, ...patch } : g)));
  return (
    <section className="modifier-editor">
      <h3>{t("Modifiers & extras", "الخيارات والإضافات")}</h3>
      <p>
        {t(
          "Minimum selections makes a group required. Set option prices as additions to the item price.",
          "الحد الأدنى يجعل المجموعة إلزامية. أسعار الخيارات تُضاف إلى سعر المنتج.",
        )}
      </p>
      {value.map((group, index) => (
        <fieldset className="modifier-group" key={group.id}>
          <legend>{t(`Group ${index + 1}`, `المجموعة ${index + 1}`)}</legend>
          <div className="form-pair">
            <Field
              label={t("Group name (English)", "اسم المجموعة بالإنجليزية")}
            >
              <input
                required
                maxLength={120}
                value={group.name}
                onChange={(e) => update(index, { name: e.target.value })}
              />
            </Field>
            <Field label={t("Group name (Arabic)", "اسم المجموعة بالعربية")}>
              <input
                required
                maxLength={120}
                value={group.name_ar}
                onChange={(e) => update(index, { name_ar: e.target.value })}
              />
            </Field>
            <Field label={t("Minimum selections", "الحد الأدنى للاختيارات")}>
              <input
                type="number"
                min={0}
                max={30}
                value={group.min}
                onChange={(e) => update(index, { min: Number(e.target.value) })}
              />
            </Field>
            <Field label={t("Maximum selections", "الحد الأقصى للاختيارات")}>
              <input
                type="number"
                min={1}
                max={30}
                value={group.max}
                onChange={(e) => update(index, { max: Number(e.target.value) })}
              />
            </Field>
          </div>
          {group.options.map((option, j) => (
            <div key={option.id} className="modifier-option">
              <Field
                label={t(
                  `Option ${j + 1} (English)`,
                  `الخيار ${j + 1} بالإنجليزية`,
                )}
              >
                <input
                  required
                  maxLength={120}
                  value={option.name}
                  onChange={(e) =>
                    update(index, {
                      options: group.options.map((o, k) =>
                        k === j ? { ...o, name: e.target.value } : o,
                      ),
                    })
                  }
                />
              </Field>
              <Field
                label={t(
                  `Option ${j + 1} (Arabic)`,
                  `الخيار ${j + 1} بالعربية`,
                )}
              >
                <input
                  required
                  maxLength={120}
                  value={option.name_ar}
                  onChange={(e) =>
                    update(index, {
                      options: group.options.map((o, k) =>
                        k === j ? { ...o, name_ar: e.target.value } : o,
                      ),
                    })
                  }
                />
              </Field>
              <Field label={t("Extra price (AED)", "السعر الإضافي (درهم)")}>
                <input
                  key={`${option.id}-price`}
                  inputMode="decimal"
                  pattern="[0-9]+([.][0-9]{1,2})?"
                  defaultValue={priceInput(option.price_fils)}
                  onBlur={(e) => {
                    try {
                      update(index, {
                        options: group.options.map((o, k) =>
                          k === j
                            ? { ...o, price_fils: fils(e.target.value) }
                            : o,
                        ),
                      });
                      e.target.setCustomValidity("");
                    } catch {
                      e.target.setCustomValidity(
                        t(
                          "Enter an AED amount with up to two decimals.",
                          "أدخل مبلغاً بالدرهم حتى منزلتين عشريتين.",
                        ),
                      );
                    }
                  }}
                />
              </Field>
              <label className="ops-checkbox">
                <input
                  type="checkbox"
                  checked={option.available}
                  onChange={(e) =>
                    update(index, {
                      options: group.options.map((o, k) =>
                        k === j ? { ...o, available: e.target.checked } : o,
                      ),
                    })
                  }
                />
                {t("Available", "متاح")}
              </label>
              <Button
                variant="ghost"
                onClick={() =>
                  update(index, {
                    options: group.options.filter((_, k) => j !== k),
                  })
                }
              >
                {t("Remove option", "حذف الخيار")}
              </Button>
            </div>
          ))}
          <div className="ops-actions">
            <Button
              variant="secondary"
              disabled={group.options.length >= 30}
              onClick={() =>
                update(index, {
                  options: [
                    ...group.options,
                    {
                      id: `opt_${crypto.randomUUID()}`,
                      name: "",
                      name_ar: "",
                      price_fils: 0,
                      available: true,
                    },
                  ],
                })
              }
            >
              {t("Add option", "إضافة خيار")}
            </Button>
            <Button
              variant="ghost"
              onClick={() => onChange(value.filter((_, i) => i !== index))}
            >
              {t("Remove group", "حذف المجموعة")}
            </Button>
          </div>
        </fieldset>
      ))}
      <Button
        variant="secondary"
        disabled={value.length >= 12}
        onClick={() =>
          onChange([
            ...value,
            {
              id: `mod_${crypto.randomUUID()}`,
              name: "",
              name_ar: "",
              min: 0,
              max: 1,
              options: [
                {
                  id: `opt_${crypto.randomUUID()}`,
                  name: "",
                  name_ar: "",
                  price_fils: 0,
                  available: true,
                },
              ],
            },
          ])
        }
      >
        {t("Add modifier group", "إضافة مجموعة خيارات")}
      </Button>
    </section>
  );
}
