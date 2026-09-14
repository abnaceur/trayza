/** Resolve hall images without throwing during render or losing a /backend proxy prefix. */
export function panelMediaUrl(value: unknown, backend: string, origin: string): string | null {
  if (typeof value !== "string") return null;
  const match = value.match(/^\/(?:api|hall)\/media\/([a-zA-Z0-9_.-]+)$/);
  if (!match) return null;
  try {
    const base = new URL(backend || "/", origin);
    if (!["http:", "https:"].includes(base.protocol)) return null;
    return `${base.origin}${base.pathname.replace(/\/$/, "")}/hall/media/${match[1]}`;
  } catch {
    return null;
  }
}
export function panelMediaAssets(value: unknown, backend: string, origin: string): { id: string; url: string }[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((asset) => {
    if (!asset || typeof asset.id !== "string") return [];
    const url = panelMediaUrl(asset.url, backend, origin);
    return url ? [{ id: asset.id, url }] : [];
  });
}
