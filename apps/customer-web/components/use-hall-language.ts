"use client";
import { useEffect, useState, type SetStateAction } from "react";
export function useHallLocale() {
  const [locale, setLocale] = useState<"en" | "ar">("en"),
    [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const saved = localStorage.getItem("hall-language");
      setLocale(
        saved === "ar" || (!saved && navigator.language.startsWith("ar"))
          ? "ar"
          : "en",
      );
    } catch {}
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
    try {
      localStorage.setItem("hall-language", locale);
    } catch {}
  }, [locale, ready]);
  return [locale, setLocale] as const;
}
export function useHallLanguage() {
  const [locale, setLocale] = useHallLocale();
  return [
    locale === "ar",
    (next: SetStateAction<boolean>) =>
      setLocale((previous) =>
        (typeof next === "function" ? next(previous === "ar") : next)
          ? "ar"
          : "en",
      ),
  ] as const;
}
