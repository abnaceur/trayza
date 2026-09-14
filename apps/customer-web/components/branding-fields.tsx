"use client";
import { useState } from "react";
import { Field, Button } from "@hall/ui";
import { staffCall } from "../lib/menu-types";
export default function BrandingFields({
  venue,
  logo,
  accent,
  ar,
  onBusy,
}: {
  venue: string;
  logo: string | null;
  accent: string;
  ar: boolean;
  onBusy: (busy: boolean) => void;
}) {
  const [asset, setAsset] = useState(logo || ""),
    [preview, setPreview] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false),
    t = (en: string, a: string) => (ar ? a : en);
  return (
    <fieldset>
      <legend>{t("Guest branding", "هوية واجهة الضيوف")}</legend>
      <input type="hidden" name="logo_asset_id" value={asset} />
      <Field label={t("Accent color", "لون الهوية")}>
        <input
          type="color"
          name="accent_color"
          defaultValue={accent || "#97452d"}
        />
      </Field>
      <p>
        {t(
          "Choose a dark color so white button labels remain readable.",
          "اختر لوناً داكناً لسهولة قراءة نص الأزرار الأبيض.",
        )}
      </p>
      <Field label={t("Venue logo", "شعار القاعة")}>
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          disabled={busy}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            if (file.size > 3000000) {
              setError(true);
              return;
            }
            setBusy(true);
            onBusy(true);
            setError(false);
            try {
              const access = await staffCall("access"),
                vendor = access.vendors.find((v: any) => v.venue_id === venue);
              if (!vendor) throw Error();
              const bytes = new Uint8Array(await file.arrayBuffer());
              let text = "";
              for (const b of bytes) text += String.fromCharCode(b);
              const result = await staffCall("menu-image", {
                venue_id: venue,
                vendor_id: vendor.id,
                base64: btoa(text),
                shape: "square",
                position: "centre",
              });
              setAsset(result.id);
              setPreview(result.url);
            } catch {
              setError(true);
            } finally {
              setBusy(false);
              onBusy(false);
            }
          }}
        />
      </Field>
      {preview && (
        <img
          src={preview}
          alt={t("Logo preview", "معاينة الشعار")}
          className="venue-logo"
        />
      )}
      {asset && (
        <Button
          variant="ghost"
          onClick={() => {
            setAsset("");
            setPreview("");
          }}
        >
          {t("Remove logo", "إزالة الشعار")}
        </Button>
      )}
      {busy && <p role="status">{t("Uploading logo…", "جارٍ رفع الشعار…")}</p>}
      {error && (
        <p role="alert">
          {t(
            "Upload failed. Add a vendor first and use a PNG, JPEG or WebP smaller than 3 MB.",
            "فشل الرفع. أضف مطعماً أولاً واستخدم صورة PNG أو JPEG أو WebP أصغر من ٣ ميغابايت.",
          )}
        </p>
      )}
    </fieldset>
  );
}
