export function panelWebUrl(configured?: string) {
  return (
    configured ||
    (import.meta.env.PROD ? window.location.origin : "http://127.0.0.1:3100")
  );
}
