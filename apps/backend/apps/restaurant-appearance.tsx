"use client";
import { useState, type CSSProperties } from "react";
import {
  restaurantThemes,
  readableAccent,
  themeTokens,
  type RestaurantAppearance,
  type RestaurantThemeId,
} from "../packages/api/src/lib/restaurant-theme";

export type AppearanceProfile = {
  name: string;
  name_ar?: string;
  version: number;
  appearance?: Partial<RestaurantAppearance>;
  appearance_draft?: Partial<RestaurantAppearance>;
};
type Asset = { id: string; url: string };
export default function RestaurantAppearanceEditor({
  profile,
  assets,
  ar = false,
  onSave,
  onUpload,
}: {
  profile: AppearanceProfile;
  assets: Asset[];
  ar?: boolean;
  onSave: (
    appearance: RestaurantAppearance,
    publish: boolean,
    rights: boolean,
  ) => Promise<unknown>;
  onUpload: (base64: string, shape: "square" | "landscape") => Promise<Asset>;
}) {
  const initial = profile.appearance_draft?.theme
    ? profile.appearance_draft
    : profile.appearance;
  const [value, setValue] = useState<RestaurantAppearance>({
    theme: initial?.theme || "fresh",
    accent_color: initial?.accent_color || restaurantThemes.fresh.accent,
    logo_id: initial?.logo_id || null,
    cover_id: initial?.cover_id || null,
  });
  const [localAssets, setAssets] = useState(assets),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState(""),
    [rights, setRights] = useState(false),
    [mobile, setMobile] = useState(true),
    [previewAr, setPreviewAr] = useState(ar);
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  const asset = (id: string | null) =>
    localAssets.find((a) => a.id === id)?.url;
  const save = async (publish: boolean) => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await onSave(value, publish, rights);
      setMessage(
        t(
          publish
            ? "Theme published. Your menu and approval are unchanged."
            : "Draft saved. Customers still see the published theme.",
          publish
            ? "تم نشر التصميم دون تغيير القائمة أو اعتمادها."
            : "تم حفظ المسودة. لا يزال العملاء يرون التصميم المنشور.",
        ),
      );
    } catch {
      setError(
        t(
          "Could not save. Refresh if the profile changed, then retry.",
          "تعذر الحفظ. حدّث الصفحة إذا تغير الملف ثم حاول مجدداً.",
        ),
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <section
      className="appearance-editor"
      dir={ar ? "rtl" : "ltr"}
      aria-label={t("Restaurant appearance", "تصميم المطعم")}
    >
      <style>{`
      .appearance-editor{background:#fff;color:#242c27;border:1px solid #dfe4dd;border-radius:20px;padding:clamp(16px,3vw,28px);margin-block:20px;font:inherit;min-width:0}
      .appearance-editor h2{font-size:24px;font-weight:700;margin:0 0 8px}.appearance-editor p{margin:8px 0 16px}.appearance-editor label{display:grid;gap:8px}
      .appearance-options{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:12px;margin-block:20px}.appearance-option{padding:18px;border:2px solid #dfe4dd;border-radius:14px;cursor:pointer;min-width:0}.appearance-option:has(input:checked){border-color:#245b46;box-shadow:0 0 0 2px #245b4620}.appearance-option input{width:20px;height:20px;accent-color:#245b46}.appearance-option span{display:block;font-size:13px}
      .appearance-fields{display:flex;flex-wrap:wrap;gap:20px}.appearance-fields label{flex:1 1 220px;min-width:0}.appearance-fields input{max-width:100%}.appearance-editor button{min-height:44px;padding:10px 18px;border:1px solid #bac6bd;border-radius:10px;background:#fff;color:#24392b;cursor:pointer;font:inherit}.appearance-editor button:disabled{opacity:.5;cursor:not-allowed}.appearance-editor button:focus-visible,.appearance-editor input:focus-visible{outline:3px solid #246dbe;outline-offset:3px}.appearance-actions{display:flex;gap:10px;flex-wrap:wrap;margin-block:16px}.appearance-editor .appearance-publish{background:#245b46;color:#fff}.appearance-preview{margin:20px auto;background:var(--theme-background);border:1px solid #cbd5cc;border-radius:var(--theme-radius);overflow:hidden;max-width:100%;transition:width .15s}.appearance-preview header{background:var(--restaurant-accent);color:white;padding:26px;position:relative;isolation:isolate;min-height:150px}.appearance-preview header>img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:-2}.appearance-preview header:has(>img):after{content:'';position:absolute;inset:0;background:#101c16b8;z-index:-1}.appearance-preview h3{font:700 26px var(--theme-heading);margin:6px 0}.appearance-preview .appearance-logo{width:52px;height:52px;object-fit:contain;background:white;border-radius:12px;padding:5px}.appearance-sample{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:12px;padding:18px}.appearance-sample article{padding:18px;background:white;border-radius:var(--theme-radius);border:1px solid #e2e4df}.appearance-sample strong{display:block;margin-bottom:12px}.appearance-editor .appearance-rights{display:flex;align-items:flex-start;gap:10px}.appearance-rights input{margin-top:4px}.appearance-editor [role=alert]{color:#a32920}.appearance-editor small{display:block;color:#53645a;margin-block:8px}
      .appearance-fields input[type=file]{width:100%;min-width:0}.appearance-fields{min-width:0}.appearance-editor *{box-sizing:border-box}
    `}</style>
      <h2>{t("Make this restaurant yours", "صمّم هوية مطعمك")}</h2>
      <p>
        {t(
          "Choose a look during setup, or refresh it anytime. Ordering stays familiar across the hall.",
          "اختر التصميم أثناء الإعداد أو حدّثه في أي وقت. تبقى تجربة الطلب موحّدة في القاعة.",
        )}
      </p>
      <fieldset disabled={busy} style={{ border: 0, padding: 0, minWidth: 0 }}>
        <legend>{t("Restaurant theme", "تصميم المطعم")}</legend>
        <div className="appearance-options">
          {Object.entries(restaurantThemes).map(([id, theme]) => (
            <label
              className="appearance-option"
              key={id}
              style={{ background: theme.background }}
            >
              <input
                type="radio"
                name="restaurant-theme"
                value={id}
                checked={value.theme === id}
                onChange={() =>
                  setValue({
                    ...value,
                    theme: id as RestaurantThemeId,
                    accent_color: theme.accent,
                  })
                }
              />
              <strong>{ar ? theme.name_ar : theme.name}</strong>
              <span>{ar ? theme.description_ar : theme.description}</span>
            </label>
          ))}
        </div>
        <div className="appearance-fields">
          <label>
            {t("Brand colour", "لون الهوية")}
            <input
              type="color"
              value={value.accent_color}
              onChange={(e) =>
                setValue({ ...value, accent_color: e.target.value })
              }
            />
          </label>
          {(["logo_id", "cover_id"] as const).map((field) => (
            <label key={field}>
              {t(
                field === "logo_id" ? "Logo image" : "Cover image",
                field === "logo_id" ? "صورة الشعار" : "صورة الغلاف",
              )}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  e.target.value = "";
                  setError("");
                  if (file.size > 3000000) {
                    setError(
                      t(
                        "Use a PNG, JPEG or WebP under 3 MB.",
                        "استخدم صورة PNG أو JPEG أو WebP أصغر من ٣ ميغابايت.",
                      ),
                    );
                    return;
                  }
                  setBusy(true);
                  try {
                    const bytes = new Uint8Array(await file.arrayBuffer());
                    let binary = "";
                    for (const byte of bytes)
                      binary += String.fromCharCode(byte);
                    const uploaded = await onUpload(
                      btoa(binary),
                      field === "logo_id" ? "square" : "landscape",
                    );
                    setAssets((prior) => [...prior, uploaded]);
                    setValue((prior) => ({ ...prior, [field]: uploaded.id }));
                  } catch {
                    setError(
                      t(
                        "Image upload failed. Please retry.",
                        "فشل رفع الصورة. حاول مجدداً.",
                      ),
                    );
                  } finally {
                    setBusy(false);
                  }
                }}
              />
              {value[field] && (
                <button
                  type="button"
                  onClick={() => setValue({ ...value, [field]: null })}
                >
                  {t(
                    "Use existing/default image",
                    "استخدام الصورة الحالية أو الافتراضية",
                  )}
                </button>
              )}
            </label>
          ))}
        </div>
        {!readableAccent(value.accent_color) && (
          <p role="alert">
            {t(
              "Choose a darker colour so white labels remain readable.",
              "اختر لوناً أغمق لسهولة قراءة النص الأبيض.",
            )}
          </p>
        )}
        <div className="appearance-actions">
          <button
            type="button"
            aria-pressed={mobile}
            onClick={() => setMobile(!mobile)}
          >
            {t(
              mobile ? "Preview desktop" : "Preview mobile",
              mobile ? "معاينة سطح المكتب" : "معاينة الهاتف",
            )}
          </button>
          <button
            type="button"
            aria-pressed={previewAr}
            onClick={() => setPreviewAr(!previewAr)}
          >
            {previewAr ? "English preview" : "معاينة العربية"}
          </button>
        </div>
        <div
          className="appearance-preview"
          data-theme={value.theme}
          dir={previewAr ? "rtl" : "ltr"}
          lang={previewAr ? "ar" : "en"}
          style={
            {
              ...themeTokens(value.theme, value.accent_color),
              width: mobile ? 360 : "100%",
            } as CSSProperties
          }
        >
          <header>
            {asset(value.cover_id) && (
              <img src={asset(value.cover_id)} alt="" />
            )}
            {asset(value.logo_id) && (
              <img
                className="appearance-logo"
                style={{
                  position: "relative",
                  inset: "auto",
                  zIndex: 0,
                  width: 52,
                  height: 52,
                }}
                src={asset(value.logo_id)}
                alt=""
              />
            )}
            <h3>
              {previewAr ? profile.name_ar || profile.name : profile.name}
            </h3>
            <span>
              {previewAr ? "اكتشف نكهتك المفضلة" : "Find your next favourite"}
            </span>
          </header>
          <div className="appearance-sample">
            {[0, 1].map((i) => (
              <article key={i}>
                <strong>
                  {previewAr ? "طبق من قائمتك" : "Your menu item"}
                </strong>
                <span>
                  {previewAr ? "وصف الطبق والسعر" : "Dish description & price"}
                </span>
                <p style={{ color: "var(--restaurant-accent)" }}>
                  {previewAr ? "إضافة +" : "Add +"}
                </p>
              </article>
            ))}
          </div>
        </div>
        <small>
          {t(
            "Layout preview only — your actual menu, prices and checkout stay unchanged.",
            "معاينة للتصميم فقط — لن تتغير القائمة والأسعار والدفع.",
          )}
        </small>
        <label className="appearance-rights">
          <input
            type="checkbox"
            checked={rights}
            onChange={(e) => setRights(e.target.checked)}
          />
          {t(
            "I am authorised to use this restaurant branding and these images.",
            "لدي تصريح باستخدام هوية المطعم وهذه الصور.",
          )}
        </label>
        <div className="appearance-actions">
          <button
            type="button"
            disabled={!readableAccent(value.accent_color)}
            onClick={() => void save(false)}
          >
            {t("Save theme draft", "حفظ مسودة التصميم")}
          </button>
          <button
            type="button"
            className="appearance-publish"
            disabled={!rights || !readableAccent(value.accent_color)}
            onClick={() => void save(true)}
          >
            {t("Publish theme", "نشر التصميم")}
          </button>
        </div>
      </fieldset>
      {busy && <p role="status">{t("Saving…", "جارٍ الحفظ…")}</p>}
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
