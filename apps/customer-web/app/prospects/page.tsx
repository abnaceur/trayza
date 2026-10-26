import Link from "next/link";
import { listProspects } from "../../lib/prospect-store";
import styles from "./prospects.module.css";

export default async function ProspectsPage() {
  const restaurants = await listProspects();
  return <main id="main" className={styles.page}>
    <div className={styles.bar}>Research demonstrations · Restaurant approval pending · Ordering unavailable</div>
    <header className={styles.top}><Link href="/" className={styles.logo}>TRAYZA</Link><span className={styles.count}>{restaurants.length} new restaurant prospects</span></header>
    <section className={styles.hero}><span className={styles.eyebrow}>Abu Dhabi · Beyond the malls</span><h1>A table for every taste.</h1><p>A new collection of independently researched restaurant locations. Explore each demonstration, its available menu, and the remaining review work.</p></section>
    <section className={`${styles.body} ${styles.grid}`} aria-label="Restaurant demonstrations">{restaurants.map((r) => <Link key={r.id} href={`/prospects/${r.id}`} className={`${styles.card} ${styles.cardBody} ${styles.restaurantCard}`}><span className={styles.badge}>{r.cuisine}</span><h2>{r.name}</h2><p>{r.location}</p><span className={styles.count}>{r.products.length} imported items · {r.readiness?.presentationReady ? "Presentation ready" : "Preparation in progress"}</span></Link>)}</section>
  </main>;
}
