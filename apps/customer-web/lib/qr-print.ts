import { readableAccent } from "../../backend/packages/api/src/lib/restaurant-theme";
const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
export function qrPrintDocument({
  venue,
  venueAr,
  accent,
  format,
  cards,
  logo,
}: {
  venue: string;
  venueAr: string;
  accent?: string;
  format: "tent" | "sticker";
  logo?: string;
  cards: { label: string; labelAr: string; image: string; url: string }[];
}) {
  const color = accent && readableAccent(accent) ? accent : "#245b46";
  if (logo && !/^data:image\/webp;base64,[a-zA-Z0-9+/=]+$/.test(logo))
    throw new Error("INVALID_LOGO");
  const faces = cards
    .map((card) => {
      const url = new URL(card.url);
      if (
        !["http:", "https:"].includes(url.protocol) ||
        !/^data:image\/png;base64,[a-zA-Z0-9+/=]+$/.test(card.image)
      )
        throw new Error("INVALID_QR_CARD");
      const face = `<article>${logo ? `<img class="brand-logo" src="${logo}" alt="">` : ""}<div class="brand">${escapeHtml(venue)}</div><div lang="ar" dir="rtl">${escapeHtml(venueAr)}</div><div class="table">${escapeHtml(card.label)}<span lang="ar" dir="rtl">${escapeHtml(card.labelAr)}</span></div><h1>Scan. Choose. Enjoy.</h1><h2>Scan to order <span lang="ar" dir="rtl">امسح الرمز للطلب</span></h2><img class="qr" src="${card.image}" alt="Scan to order"><p>Choose your food. Order and pay.</p><p lang="ar" dir="rtl">اختر طعامك، اطلب وادفع.</p><a href="${escapeHtml(card.url)}">${escapeHtml(card.url)}</a></article>`;
      return `<section class="sheet">${format === "tent" ? `<div class="fold">${face}</div><div class="fold-line">Fold here · اطوِ هنا</div>` : ""}${face}</section>`;
    })
    .join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(venue)} · Table QR cards</title><style>
    *{box-sizing:border-box}body{font-family:Arial,sans-serif;margin:0;background:#e9ece7;color:#24342b}.instructions{padding:20px;max-width:800px;margin:auto}.sheet{width:${format === "tent" ? "105mm" : "90mm"};margin:10mm auto;background:#fff;position:relative;break-after:page}article{width:100%;height:${format === "tent" ? "148mm" : "120mm"};padding:7mm 6mm;text-align:center;border:1px solid #ccd7cc;border-top:3mm solid ${color};overflow:hidden}.brand{font-size:19px;font-weight:800;color:${color}}.table{margin:4mm auto 2mm;font-size:19px;font-weight:bold}.table span{display:block;font-size:14px;margin-top:1mm}h1{font-size:20px;margin:3mm 0 2mm}h2{font-size:12px;margin:0}h2 span{display:block;margin-top:1mm}.qr{display:block;width:${format === "tent" ? "48mm" : "42mm"};height:${format === "tent" ? "48mm" : "42mm"};margin:2mm auto;background:white}p{font-size:11px;margin:1.5mm 0}a{display:block;color:#293d30;font-size:8px;overflow-wrap:anywhere;margin-top:3mm}.fold{transform:rotate(180deg)}.fold-line{position:absolute;top:148mm;width:100%;border-top:1px dashed #9ca99e;text-align:center;font-size:7px;color:#526258;z-index:1}.instructions strong{display:block}@page{size:${format === "tent" ? "A3" : "A4"};margin:10mm}@media print{body{background:white}.instructions{display:none}.sheet{margin:0 auto;box-shadow:none}}
    article{position:relative;padding:5mm 6mm}.table{margin:2mm auto 1mm}h1{font-size:18px}.qr{width:42mm;height:42mm}.brand{padding-inline:9mm}.brand-logo{position:absolute;inset-inline-start:3mm;top:5mm;width:10mm;height:10mm;object-fit:contain;background:white}
    </style></head><body><div class="instructions"><strong>${format === "tent" ? "A6 two-sided table tent" : "90 × 120 mm table sticker"}</strong>Print at 100% scale. ${format === "tent" ? "Use A3 paper, cut around each card and fold on the centre line. Place in a table-tent holder." : "Print on matte adhesive stock and cut around the card."} Test each printed code on multiple phones before placing it on a table. Keep the white margin clear. A localhost address works only on the development computer; use a reachable deployment address for physical scanning.</div>${faces}</body></html>`;
}
