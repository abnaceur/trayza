"use client";
import { useState } from "react";
import { Button, Field } from "@hall/ui";
import ModifierEditor from "./modifier-editor";
import {
  type FoodItem,
  type Modifier,
  allergenLabels,
  dietaryLabels,
  fils,
  priceInput,
  staffCall,
} from "../lib/menu-types";
export default function MenuItemEditor({
  item,
  categories,
  ar,
  scope,
  onSave,
  busy,
  taxPolicy,
}: {
  item: FoodItem;
  categories: { id: string; name: string; name_ar: string }[];
  ar: boolean;
  scope: { venue_id: string; vendor_id: string };
  onSave: (item: FoodItem, reason: string) => Promise<void>;
  busy: boolean;
  taxPolicy?: { allowed_vat_bps: number[]; price_tax_mode: string };
}) {
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  const [modifiers, setModifiers] = useState<Modifier[]>(item.modifiers),
    [imageId, setImageId] = useState(item.image_id),
    [imageUrl, setImageUrl] = useState(""),
    [uploading, setUploading] = useState(false),
    [error, setError] = useState(""),
    [position, setPosition] = useState("centre");
  const upload = async (file: File) => {
    if (file.size > 3 * 1024 * 1024) {
      setError(
        t(
          "Choose an image smaller than 3 MB.",
          "اختر صورة أصغر من ٣ ميغابايت.",
        ),
      );
      return;
    }
    setUploading(true);
    setError("");
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = "";
      for (let i = 0; i < bytes.length; i += 8192)
        binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
      const result = await staffCall("menu-image", {
        ...scope,
        base64: btoa(binary),
        shape: "landscape",
        position,
      });
      setImageId(result.id);
      setImageUrl(result.url);
    } catch {
      setError(
        t(
          "Use a valid JPEG, PNG or WebP image under 3 MB and 16 megapixels.",
          "استخدم صورة JPEG أو PNG أو WebP أقل من ٣ ميغابايت و١٦ ميغابكسل.",
        ),
      );
    } finally {
      setUploading(false);
    }
  };
  return (
    <form
      className="ops-form menu-item-form"
      onSubmit={(e) => {
        e.preventDefault();
        setError("");
        const f = new FormData(e.currentTarget);
        try {
          void onSave(
            {
              ...(item.id ? { id: item.id, version: item.version } : {}),
              name: String(f.get("name")),
              name_ar: String(f.get("name_ar")),
              description: String(f.get("description")),
              description_ar: String(f.get("description_ar")),
              category_id: String(f.get("category_id")),
              price_fils: fils(String(f.get("price"))),
              vat_bps: Number(f.get("vat")) as 0 | 500,
              price_includes_vat:
                taxPolicy?.price_tax_mode === "included"
                  ? true
                  : taxPolicy?.price_tax_mode === "excluded"
                    ? false
                    : f.get("tax_included") === "on",
              position: Number(f.get("position")),
              image_id: imageId,
              modifiers,
              allergens: f.getAll("allergens").map(String),
              dietary: f.getAll("dietary").map(String),
              available: f.get("available") === "on",
              active: f.get("active") === "on",
            },
            String(f.get("reason")),
          );
        } catch {
          setError(t("Check the item price.", "تحقق من سعر المنتج."));
        }
      }}
    >
      {error && (
        <p role="alert" className="ui-banner">
          {error}
        </p>
      )}
      <div className="form-pair">
        <Field label={t("Item name (English)", "اسم المنتج بالإنجليزية")}>
          <input
            name="name"
            required
            maxLength={120}
            defaultValue={item.name}
          />
        </Field>
        <Field label={t("Item name (Arabic)", "اسم المنتج بالعربية")}>
          <input
            name="name_ar"
            required
            maxLength={120}
            defaultValue={item.name_ar}
          />
        </Field>
      </div>
      <Field label={t("Category", "الفئة")}>
        <select name="category_id" defaultValue={item.category_id}>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {ar ? c.name_ar : c.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t("Description (English)", "الوصف بالإنجليزية")}>
        <textarea
          name="description"
          maxLength={1500}
          defaultValue={item.description}
        />
      </Field>
      <Field label={t("Description (Arabic)", "الوصف بالعربية")}>
        <textarea
          name="description_ar"
          maxLength={1500}
          defaultValue={item.description_ar}
        />
      </Field>
      <div className="form-pair">
        <Field label={t("Price (AED)", "السعر (درهم)")}>
          <input
            required
            name="price"
            inputMode="decimal"
            pattern="[0-9]+([.][0-9]{1,2})?"
            defaultValue={priceInput(item.price_fils)}
          />
        </Field>
        <Field label={t("VAT rate", "نسبة ضريبة القيمة المضافة")}>
          <select name="vat" defaultValue={item.vat_bps}>
            {(taxPolicy?.allowed_vat_bps || [0, 500]).includes(500) && (
              <option value="500">5%</option>
            )}
            {(taxPolicy?.allowed_vat_bps || [0, 500]).includes(0) && (
              <option value="0">0%</option>
            )}
          </select>
        </Field>
      </div>
      <label className="ops-checkbox">
        <input
          type="checkbox"
          name="tax_included"
          disabled={!!taxPolicy && taxPolicy.price_tax_mode !== "either"}
          defaultChecked={
            taxPolicy?.price_tax_mode === "included" ||
            (taxPolicy?.price_tax_mode !== "excluded" &&
              item.price_includes_vat)
          }
        />
        {t("Price includes VAT", "السعر شامل ضريبة القيمة المضافة")}
      </label>
      <fieldset className="modifier-group">
        <legend>{t("Product image", "صورة المنتج")}</legend>
        <Field label={t("Crop focus", "موضع القص")}>
          <select
            value={position}
            onChange={(e) => setPosition(e.target.value)}
          >
            <option value="centre">{t("Centre", "الوسط")}</option>
            <option value="north">{t("Top", "الأعلى")}</option>
            <option value="south">{t("Bottom", "الأسفل")}</option>
          </select>
        </Field>
        <Field
          label={t(
            "Upload image (JPEG, PNG, WebP)",
            "تحميل صورة (JPEG أو PNG أو WebP)",
          )}
        >
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={uploading}
            onChange={(e) => {
              if (e.target.files?.[0]) void upload(e.target.files[0]);
            }}
          />
        </Field>
        {uploading && (
          <p role="status">{t("Processing image…", "جارٍ معالجة الصورة…")}</p>
        )}
        {imageUrl && (
          <img
            className="menu-image-preview"
            src={imageUrl}
            alt={t("Cropped image preview", "معاينة الصورة بعد القص")}
          />
        )}
        <Button
          variant="ghost"
          disabled={!imageId}
          onClick={() => {
            setImageId(null);
            setImageUrl("");
          }}
        >
          {t("Remove image", "إزالة الصورة")}
        </Button>
      </fieldset>
      <ModifierEditor value={modifiers} onChange={setModifiers} ar={ar} />
      <fieldset className="modifier-group">
        <legend>{t("Contains allergens", "مسببات الحساسية الموجودة")}</legend>
        <div className="checkbox-grid">
          {Object.entries(allergenLabels).map(([key, label]) => (
            <label className="ops-checkbox" key={key}>
              <input
                type="checkbox"
                name="allergens"
                value={key}
                defaultChecked={item.allergens.includes(key)}
              />
              {label[ar ? 1 : 0]}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="modifier-group">
        <legend>{t("Dietary labels", "التصنيفات الغذائية")}</legend>
        <div className="checkbox-grid">
          {Object.entries(dietaryLabels).map(([key, label]) => (
            <label className="ops-checkbox" key={key}>
              <input
                type="checkbox"
                name="dietary"
                value={key}
                defaultChecked={item.dietary.includes(key)}
              />
              {label[ar ? 1 : 0]}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label={t("Display position", "ترتيب العرض")}>
        <input
          type="number"
          name="position"
          min={0}
          max={10000}
          defaultValue={item.position}
        />
      </Field>
      <label className="ops-checkbox">
        <input
          type="checkbox"
          name="available"
          defaultChecked={item.available}
        />
        {t("Available to order", "متاح للطلب")}
      </label>
      <label className="ops-checkbox">
        <input type="checkbox" name="active" defaultChecked={item.active} />
        {t("Visible on menu", "ظاهر في القائمة")}
      </label>
      <Field label={t("Reason for changes", "سبب التغييرات")}>
        <input required name="reason" minLength={3} maxLength={500} />
      </Field>
      <Button type="submit" disabled={busy || uploading}>
        {t("Save item", "حفظ المنتج")}
      </Button>
    </form>
  );
}
