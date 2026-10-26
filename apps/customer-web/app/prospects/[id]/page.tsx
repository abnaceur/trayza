import type { CSSProperties } from "react";
import Link from "next/link";
import Image from "next/image";

export const metadata = { robots: { index: false, follow: false } };
import { notFound } from "next/navigation";
import { readProspect } from "../../../lib/prospect-store";
import styles from "../prospects.module.css";

export default async function ProspectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await readProspect(id);
  if (!r) notFound();
  const categories = [...new Set(r.products.map((p) => p.category))];
  const safeColor = (c: string) => /^#[0-9a-f]{6}$/i.test(c) ? c : "#245b46";
  const style = { "--prospect-accent": safeColor(r.brand.primary), "--prospect-background": safeColor(r.brand.background), "--prospect-font": r.brand.font === "serif" ? "Georgia,serif" : "'DM Sans',sans-serif" } as CSSProperties;
  return <main id="main" className={styles.page} style={style} data-prospect-id={r.id}>
    <div className={styles.bar}>Independent Trayza demonstration · Pending restaurant approval · No orders or payments</div>
    <header className={styles.top}><Link href="/prospects">← Restaurant collection</Link><span className={styles.logo}>TRAYZA</span></header>
    <section className={styles.hero}><span className={styles.eyebrow}>{r.cuisine} · Abu Dhabi</span><h1>{r.name}</h1><p>{r.location}</p><div className={styles.pills}><span className={styles.pill}>Demonstration menu</span><span className={styles.pill}>Prices in AED</span><span className={styles.pill}>Restaurant verification pending</span></div></section>
    <div className={styles.body}>
      {categories.length > 0 && <nav className={styles.nav} aria-label="Menu categories">{categories.map((name, i) => <a key={name} href={`#category-${i}`}>{name}</a>)}</nav>}
      {r.menu.sourceKind === "published-delivery-menu" && <p className={styles.source}>Published delivery menu. In-restaurant prices, choices and availability need restaurant confirmation.</p>}
      {r.menu.coverage !== "complete" && <p className={styles.source}>Menu research is incomplete. This demonstration may show a published selection; prices and availability need restaurant confirmation.</p>}
      {!r.products.length && <section className={styles.empty}><h2>Menu preparation in progress</h2><p>We are locating and verifying this restaurant’s menu. Dishes and prices will appear here once they can be traced to a reliable source.</p><a className={styles.link} href={r.menu.sourceUrl} target="_blank" rel="noreferrer">View the restaurant research source ↗</a></section>}
      {categories.map((name, i) => <section className={styles.category} id={`category-${i}`} key={name}><h2>{name}</h2><div className={styles.grid}>{r.products.filter((p) => p.category === name).map((p) => <article className={styles.card} key={p.id}>{p.image?.status === "draft-original" && p.image.variants?.length ? <div className={styles.photo}><picture><source sizes="(max-width: 520px) 100vw, (max-width: 850px) 50vw, 33vw" srcSet={[...new Map(p.image.variants.map((v, i) => [v.width, `/prospects/${r.id}/images/${p.id}/${i} ${v.width}w`])).values()].join(", ")} /><Image unoptimized src={`/prospects/${r.id}/images/${p.id}/1`} alt={p.name} width={640} height={640} loading="lazy" /></picture></div> : <div className={styles.photoPending} aria-label="Dish photograph pending"><span>{r.name.split(/\s/).slice(0,2).map((s) => s[0]).join("")}</span><small>Dish photograph pending verification</small></div>}<div className={styles.cardBody}><h3>{p.name}</h3>{p.description && <p>{p.description}</p>}<span className={styles.price}>{p.priceFils === null ? "Price awaiting confirmation" : `${p.optionsRequireReview ? "From " : ""}AED ${(p.priceFils / 100).toFixed(2)}`}</span>{p.priceNote && <p>{p.priceNote}</p>}{!!p.priceOptions?.length && <ul>{p.priceOptions.map((option, index) => <li key={index}>{option.name}: AED {(option.priceFils / 100).toFixed(2)}</li>)}</ul>}<a className={styles.link} href={p.sourceUrl} target="_blank" rel="noreferrer">Menu source ↗</a></div></article>)}</div></section>)}
      <details className={styles.details}><summary>Demonstration review status</summary><p>This is a proposed presentation, not an approved restaurant menu.</p><ul>{r.readiness?.blockers.map((b) => <li key={b}>{b.replaceAll("-", " ")}</li>)}</ul><p>Image permissions, dish accuracy and restaurant approval are tracked before publication. QR artwork is also draft.</p></details>
      {r.qr && <details className={styles.details}><summary>Download demonstration QR artwork</summary>{Object.keys(r.qr).map((design) => <div key={design}><h3>{design.replaceAll("-", " ")}</h3><div className={styles.qrLinks}>{["png", "svg", "a6Pdf", "a5Pdf", "sharing"].map((format) => <a key={format} href={`/prospects/${r.id}/assets/${design}/${format}`}>{format}</a>)}</div></div>)}</details>}
      <footer className={styles.footer}>Prepared by Trayza · Independent demonstration · Restaurant authorization pending</footer>
    </div>
  </main>;
}
