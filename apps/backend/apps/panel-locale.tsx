import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@medusajs/ui";
import arabic from "./panel-ar.json";
export function usePanelLocale() {
  const { i18n } = useTranslation();
  const ar = i18n.language?.startsWith("ar") ?? false;
  useEffect(() => {
    document.documentElement.lang = ar ? "ar" : "en";
    document.documentElement.dir = ar ? "rtl" : "ltr";
  }, [ar]);
  return {
    ar,
    t: (text: string) =>
      ar ? ((arabic as Record<string, string>)[text] ?? text) : text,
  };
}
export function PanelLanguageToggle() {
  const { i18n } = useTranslation();
  const ar = i18n.language?.startsWith("ar");
  return (
    <Button
      variant="secondary"
      onClick={() => void i18n.changeLanguage(ar ? "en" : "ar")}
      aria-label={ar ? "Switch to English" : "التبديل إلى العربية"}
    >
      {ar ? "English" : "العربية"}
    </Button>
  );
}
