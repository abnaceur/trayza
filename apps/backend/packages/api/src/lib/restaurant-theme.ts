/** Versioned, portable presentation tokens. Never accept arbitrary CSS. */
export const restaurantThemes = {
  fresh: {
    name: "Fresh",
    name_ar: "نضارة",
    accent: "#245b46",
    background: "#f3f7f0",
    radius: "22px",
    font: "inherit",
    description: "Bright, natural and welcoming",
    description_ar: "مشرق وطبيعي ومرحب",
  },
  street: {
    name: "Street",
    name_ar: "ستريت",
    accent: "#a32920",
    background: "#fff5e7",
    radius: "10px",
    font: "inherit",
    description: "Bold flavour, confident colour",
    description_ar: "نكهات جريئة وألوان مميزة",
  },
  signature: {
    name: "Signature",
    name_ar: "سيغنتشر",
    accent: "#584127",
    background: "#f7f3eb",
    radius: "6px",
    font: "Georgia, serif",
    description: "Refined, warm and elegant",
    description_ar: "راقٍ ودافئ وأنيق",
  },
  cafe: {
    name: "Café",
    name_ar: "كافيه",
    accent: "#714932",
    background: "#fcf4ec",
    radius: "28px",
    font: "inherit",
    description: "Soft tones, little moments",
    description_ar: "ألوان هادئة ولحظات جميلة",
  },
} as const;
export type RestaurantThemeId = keyof typeof restaurantThemes;
export type RestaurantAppearance = {
  theme: RestaurantThemeId;
  accent_color: string;
  logo_id: string | null;
  cover_id: string | null;
};
export function readableAccent(value: string): boolean {
  if (!/^#[0-9a-f]{6}$/i.test(value)) return false;
  const channels = [1, 3, 5]
    .map((i) => parseInt(value.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return (
    1.05 /
      (0.2126 * channels[0] +
        0.7152 * channels[1] +
        0.0722 * channels[2] +
        0.05) >=
    4.5
  );
}
export function themeTokens(id?: string, accent?: string) {
  const theme =
    restaurantThemes[id as RestaurantThemeId] || restaurantThemes.fresh;
  const color = accent && readableAccent(accent) ? accent : theme.accent;
  return {
    "--restaurant-accent": color,
    "--accent": color,
    "--theme-background": theme.background,
    "--theme-radius": theme.radius,
    "--theme-heading": theme.font,
  };
}
