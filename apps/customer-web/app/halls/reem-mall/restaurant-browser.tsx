"use client";
import { PaginatedList, Pagination, usePage } from "../../../components/pagination";

import Link from "next/link";
import { themeTokens } from "../../../../backend/packages/api/src/lib/restaurant-theme";
import { useRouter } from "next/navigation";
import Image from "next/image";
import {
  useHallPresentation,
  type HallPresentation,
} from "./hall-presentation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import styles from "./reem.module.css";
import { Dialog } from "@hall/ui";
import {
  SlidersHorizontal,
  ShoppingBag,
  Search,
  ArrowUpRight,
  List,
} from "lucide-react";
import { useDining, Quantity, money } from "./dining-experience";

type Asset = { src: string; sourceUrl: string; sourcePage: string };
type RestaurantMedia = {
  logo?: Asset | null;
  hero?: Asset | null;
  items: Record<string, Asset>;
};

function MenuImage({
  asset,
  name,
  logo = false,
}: {
  asset?: Asset | null;
  name: string;
  logo?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  if (!asset || failed)
    return <span className={styles.imageFallback}>{initials(name)}</span>;
  return (
    <Image
      src={asset.src}
      alt={logo ? `${name} logo` : name}
      fill
      sizes={
        logo
          ? "(max-width: 600px) 160px, 400px"
          : "(max-width: 600px) 320px, 420px"
      }
      className={logo ? styles.logoImage : styles.foodImage}
      onError={() => setFailed(true)}
    />
  );
}

type Restaurant = {
  slug: string;
  name: string;
  cuisine: string;
  accent: string;
  layout: string;
  sourceUrl: string;
  sourceBranch: string;
  area?: string;
  acceptingOrders?: boolean;
  paymentMethod?: "online" | "cashier";
  approved?: boolean;
  logo?: string | null;
  cover?: string | null;
  items: {
    id?: string;
    name: string;
    category: string;
    priceFils: number | null;
    available?: boolean;
    image?: string | null;
  }[];
};
const theme = (r: Restaurant) =>
  themeTokens(r.layout, r.accent) as CSSProperties;
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter((w) => !["&", "The", "Of"].includes(w))
    .slice(0, 2)
    .map((w) => w[0])
    .join("");

function Header({ hall }: { hall: HallPresentation }) {
  const dining = useDining();
  const router = useRouter();
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const timer = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [router]);
  return (
    <header className={styles.header}>
      <Link href={`/halls/${hall.slug}`} className={styles.brand}>
        {hall.brand} <span>THE DINING COLLECTION</span>
      </Link>
      <div className={styles.headerActions}>
        <span className={styles.demo}>Independent dining collection</span>
        <button className={styles.basketButton} onClick={dining.openBasket}>
          <ShoppingBag size={18} aria-hidden="true" /> Order / View basket
        </button>
      </div>
    </header>
  );
}

export function ReemDirectory({
  restaurants,
  presentation,
}: {
  restaurants: Restaurant[];
  presentation?: HallPresentation;
}) {
  const context = useHallPresentation();
  const hall = presentation || context;
  const mediaCatalog = hall.media;
  const [area, setArea] = useState("All dining areas");
  const [search, setSearch] = useState("");
  const [cuisine, setCuisine] = useState("All cuisines");
  const [sort, setSort] = useState("recommended");
  const choices = [
    "All cuisines",
    ...new Set(restaurants.map((r) => r.cuisine)),
  ];
  const filtered = restaurants
    .filter(
      (r) =>
        (cuisine === "All cuisines" || r.cuisine === cuisine) &&
        (area === "All dining areas" || r.area === area) &&
        `${r.name} ${r.cuisine}`.toLowerCase().includes(search.toLowerCase()),
    )
    .sort((a, b) => (sort === "az" ? a.name.localeCompare(b.name) : 0));
  const reset = () => {
    setSearch("");
    setCuisine("All cuisines");
    setSort("recommended");
    setArea("All dining areas");
  };
  return (
    <div className={styles.shell} data-hall-theme="modern-market">
      <Header hall={hall} />
      <main id="main" className={styles.main}>
        <section className={`${styles.intro} ${styles.mallIntro}`}>
          {hall.image && (
            <Image
              src={hall.image}
              alt=""
              fill
              sizes="(max-width: 1280px) 100vw, 1280px"
              preload
              className={styles.mallBackground}
            />
          )}
          <p className={styles.eyebrow}>{hall.location.toUpperCase()}</p>
          <h1>
            A world of flavour.
            <br />
            <em>One place to explore.</em>
          </h1>
          <p>{hall.introduction}</p>
          <a href="#restaurants" className={styles.primary}>
            Start ordering · {restaurants.length} restaurants <span aria-hidden>↗</span>
          </a>
          {hall.image && (
            <a
              className={styles.mallCredit}
              href={hall.directoryUrl}
              target="_blank"
              rel="noreferrer"
            >
              Photography: {hall.name} ↗
            </a>
          )}
        </section>
        <section id="restaurants" aria-labelledby="directory-title">
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.eyebrow}>THE COLLECTION</p>
              <h2 id="directory-title">What are you craving?</h2>
            </div>
            <p aria-live="polite">{filtered.length} dining spots</p>
          </div>
          <div className={styles.filters}>
            {restaurants.some((r) => r.area) && (
              <label>
                Dining area
                <select
                  aria-label="Dining area"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                >
                  {[
                    "All dining areas",
                    ...new Set(restaurants.map((r) => r.area).filter(Boolean)),
                  ].map((a) => (
                    <option key={a}>{a}</option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Find a restaurant
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Restaurant or cuisine"
              />
            </label>
            <label>
              Cuisine
              <select
                value={cuisine}
                onChange={(e) => setCuisine(e.target.value)}
              >
                {choices.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          </div>
          <div className={styles.discoveryTools}>
            <div className={styles.chips} aria-label="Popular cuisines">
              {choices.slice(0, 7).map((c) => (
                <button
                  key={c}
                  aria-pressed={cuisine === c}
                  onClick={() => setCuisine(c)}
                >
                  {c}{" "}
                  <span>
                    {c === "All cuisines"
                      ? restaurants.length
                      : restaurants.filter((r) => r.cuisine === c).length}
                  </span>
                </button>
              ))}
            </div>
            <label className={styles.sort}>
              Sort restaurants
              <select value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="recommended">Directory order</option>
                <option value="az">Name: A–Z</option>
              </select>
            </label>
            {(search ||
              area !== "All dining areas" ||
              cuisine !== "All cuisines" ||
              sort !== "recommended") && (
              <button className={styles.clearButton} onClick={reset}>
                Clear all filters
              </button>
            )}
          </div>
          <div className={styles.grid}>
            <PaginatedList items={filtered} resetKey={area + search + cuisine + sort} render={(r, i) => (
              <Link
                key={r.slug}
                href={`/halls/${hall.slug}/${r.slug}`}
                className={styles.card}
                style={theme(r)}
                data-layout={r.layout}
              >
                <div className={styles.cardArt} aria-hidden="true">
                  <span className={styles.serial}>
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <div className={styles.logoPanel}>
                    <MenuImage
                      asset={
                        r.logo
                          ? {
                              src: r.logo,
                              sourceUrl: r.logo,
                              sourcePage: r.sourceUrl,
                            }
                          : mediaCatalog[r.slug]?.logo
                      }
                      name={r.name}
                      logo
                    />
                  </div>
                </div>
                <div className={styles.cardBody}>
                  <p>{r.cuisine}</p>
                  <h3>{r.name}</h3>
                  {r.area && <p>{r.area}</p>}
                  <span>
                    Explore menu <span aria-hidden>↗</span>
                  </span>
                </div>
              </Link>
            )} />
          </div>
          {!filtered.length && (
            <div className={styles.notice}>
              No matches. Try another restaurant name or select all cuisines.
              <button className={styles.clearButton} onClick={reset}>
                Reset filters
              </button>
            </div>
          )}
        </section>
        <Footer hall={hall} />
      </main>
    </div>
  );
}

export function RestaurantMenu({
  restaurant: r,
  presentation,
}: {
  restaurant: Restaurant;
  presentation?: HallPresentation;
}) {
  const context = useHallPresentation();
  const hall = presentation || context;
  const mediaCatalog = hall.media;
  const continuousMenu = r.slug === "hv_eat_and_drink";
  const menuNavigation = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<"card" | "list" | "grid">("card");
  useEffect(() => {
    try {
      const saved = localStorage.getItem("reem-menu-view");
      if (saved === "card" || saved === "list" || saved === "grid")
        setView(saved);
    } catch {
      /* Keep the default when storage is unavailable. */
    }
  }, []);
  const changeView = (next: "card" | "list" | "grid") => {
    setView(next);
    try {
      localStorage.setItem("reem-menu-view", next);
    } catch {
      /* This visit still works without persistence. */
    }
  };
  const originalMedia = mediaCatalog[r.slug];
  const media: RestaurantMedia = {
    ...originalMedia,
    items: { ...originalMedia?.items },
  };
  if (r.logo)
    media.logo = { src: r.logo, sourceUrl: r.logo, sourcePage: r.sourceUrl };
  for (const item of r.items) {
    if (item.image)
      media.items[`${item.category}:${item.name}`] = {
        src: item.image,
        sourceUrl: item.image,
        sourcePage: r.sourceUrl,
      };
  }
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All dishes");
  const [price, setPrice] = useState("any");
  const [photos, setPhotos] = useState(false);
  const [sort, setSort] = useState("menu");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  useEffect(() => {
    if (!categoriesOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const desktop = window.matchMedia("(min-width: 701px)");
    const closeOnDesktop = () => {
      if (desktop.matches) setCategoriesOpen(false);
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => {
      document.body.style.overflow = previousOverflow;
      desktop.removeEventListener("change", closeOnDesktop);
    };
  }, [categoriesOpen]);
  const [selected, setSelected] = useState<Restaurant["items"][number] | null>(
    null,
  );
  const [quantity, setQuantity] = useState(1);
  const [scrollTarget, setScrollTarget] = useState<string | null>(null);
  const categoryId = (name: string) =>
    `menu-category-${encodeURIComponent(name)}`;
  const jumpToCategory = (name: string) => {
    setCategory(name);
    setCategoriesOpen(false);
    setFiltersOpen(false);
    setScrollTarget(name);
  };
  useEffect(() => {
    if (scrollTarget === null || filtersOpen) return;
    const frame = requestAnimationFrame(() => {
      const target =
        document.getElementById(
          scrollTarget === "All dishes" ? "menu" : categoryId(scrollTarget),
        ) || document.getElementById("menu-results");
      if (target)
        window.scrollTo({
          top: window.scrollY + target.getBoundingClientRect().top -
            (continuousMenu ? (menuNavigation.current?.offsetHeight || 0) + 16 : 82),
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
            .matches
            ? "instant"
            : "smooth",
        });
      setScrollTarget(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [scrollTarget, filtersOpen, continuousMenu]);
  const heroAsset = r.cover ? { src: r.cover, sourceUrl: r.cover, sourcePage: "" } : media?.hero || Object.values(media?.items || {})[0];
  const dining = useDining();
  const allCategories = [...new Set(r.items.map((i) => i.category))];
  const filterCount =
    Number(price !== "any") + Number(photos) + Number(sort !== "menu");
  const reset = () => {
    setSearch("");
    setCategory("All dishes");
    setPrice("any");
    setPhotos(false);
    setSort("menu");
  };
  const paging = usePage(r.slug + search + category + price + photos + sort);
  const items = r.items
    .filter(
      (i) =>
        `${i.name} ${i.category}`
          .toLowerCase()
          .includes(search.trim().toLowerCase()) &&
        (continuousMenu || category === "All dishes" || i.category === category) &&
        (price === "any" ||
          (i.priceFils !== null && i.priceFils <= Number(price))) &&
        (!photos || !!i.image || !!media?.items[`${i.category}:${i.name}`]),
    )
    .sort((a, b) =>
      sort === "az"
        ? a.name.localeCompare(b.name)
        : sort === "low"
          ? (a.priceFils ?? Infinity) - (b.priceFils ?? Infinity)
          : sort === "high"
            ? (b.priceFils ?? -1) - (a.priceFils ?? -1)
            : 0,
    );
  const currentItems = continuousMenu ? items : items.slice(paging.offset, paging.offset + paging.size);
  const categories = [...new Set(currentItems.map((i) => i.category))];
  return (
    <div className={styles.shell} style={theme(r)} data-layout={r.layout} data-restaurant={r.slug}>
      <Header hall={hall} />
      <main id="main" className={styles.main}>
        <Link href={`/halls/${hall.slug}`} className={styles.back}>
          ← All dining spots
        </Link>
        <section className={`${styles.restaurantHero} ${styles.photoHero}`}>
          <div className={styles.heroBackground} aria-hidden="true">
            <MenuImage
              asset={heroAsset || media?.logo}
              name={r.name}
              logo={!heroAsset}
            />
          </div>
          <div className={styles.heroText}>
            <p className={styles.eyebrow}>
              {hall.name.toUpperCase()} · {r.cuisine.toUpperCase()}
              {r.area ? ` · ${r.area}` : ""}
            </p>
            <h1>{r.name}</h1>
            <p className={styles.heroCopy}>Take a moment. Find your flavour.</p>
            <a className={styles.primary} href="#menu">
              Discover the menu ↓
            </a>
            {continuousMenu && r.acceptingOrders && (
              <button className={styles.primary} onClick={dining.openBasket}>
                Start order
              </button>
            )}
          </div>
          <div className={styles.restaurantVisual}>
            <div className={styles.heroLogo}>
              <MenuImage asset={media?.logo} name={r.name} logo />
            </div>
          </div>
          <span className={styles.heroCredit}>
            {heroAsset
              ? (r.slug === "hv_eat_and_drink" ? "Menu illustrations · presentation may vary" : "Sourced menu photography · presentation may vary")
              : "Branded background · restaurant photography unavailable"}
          </span>
        </section>
        <aside className={styles.notice}>
          {r.paymentMethod === "cashier" && r.acceptingOrders && <p><strong>Pay at the cashier · Orders go straight to the kitchen</strong></p>}
          <strong>
            {r.acceptingOrders
              ? "Ordering available · Scan your table QR to start"
              : "Browse menu · Restaurant not accepting orders"}
          </strong>
          {r.sourceUrl && !r.approved ? <p>
            Published menu reference: {r.sourceBranch}. These are selected
            online items, not a complete or restaurant-approved catalog. Prices
            and availability may differ at {hall.name}. No allergy or dietary
            suitability is implied.
          </p> : <p>This menu is managed by the restaurant. Prices and availability are checked again at checkout. Ask the restaurant about allergies before ordering.</p>}
        </aside>
        <div className={styles.menuLayout} id="menu">
          <aside className={styles.menuAside}>
            <p className={styles.eyebrow}>ON THE MENU</p>
            <nav aria-label="Menu categories">
              {["All dishes", ...allCategories].map((c) => (
                <button
                  className={styles.categoryButton}
                  aria-pressed={category === c}
                  onClick={() => jumpToCategory(c)}
                  key={c}
                >
                  {c}{" "}
                  <span>
                    {c === "All dishes"
                      ? r.items.length
                      : r.items.filter((i) => i.category === c).length}
                  </span>
                </button>
              ))}
            </nav>
            {r.sourceUrl && <a
              className={styles.sourceLink}
              href={r.sourceUrl}
              target="_blank"
              rel="noreferrer"
            >
              Open published source ↗
            </a>}
            {r.sourceUrl && <p className={styles.small}>
              Research snapshot: 10 September 2026
              <br />
              Source branch: {r.sourceBranch}
            </p>}
          </aside>
          <section
            className={styles.menuContent}
            data-view={view}
            aria-label={`${r.name} menu`}
          >
            <div className={styles.sectionHeading}>
              <h2>Explore the menu</h2>
              <span>{r.items.length} {r.sourceUrl ? "reference items" : "menu items"}</span>
            </div>
            <div className={styles.menuNavigation} ref={menuNavigation}>
              <div className={styles.menuToolbar}>
                {!!r.items.length && (
                  <label className={styles.search}>
                    Search dishes
                    <input
                      type="search"
                      placeholder="Find something delicious"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </label>
                )}
                <button
                  className={styles.filterButton}
                  aria-haspopup="dialog"
                  aria-expanded={filtersOpen}
                  onClick={() => setFiltersOpen((open) => !open)}
                >
                  <SlidersHorizontal size={18} aria-hidden="true" /> Filters{" "}
                  {filterCount > 0 && <span>{filterCount}</span>}
                </button>
              </div>
              <div className={styles.mobileCategoryNavigation}>
                {continuousMenu && (
                  <button
                    type="button"
                    className={styles.categoryBrowseButton}
                    aria-haspopup="dialog"
                    aria-expanded={categoriesOpen}
                    onClick={() => setCategoriesOpen(true)}
                  >
                    <List size={18} aria-hidden="true" />
                    Categories
                  </button>
                )}
                <nav className={styles.mobileCategories} aria-label="Browse menu categories">
                  {["All dishes", ...allCategories].map((name) => <button key={name} aria-pressed={category === name} onClick={() => jumpToCategory(name)}>{name}</button>)}
                </nav>
              </div>
            </div>
            <div
              className={styles.viewSwitcher}
              role="group"
              aria-label="Menu display"
            >
              {(["card", "list", "grid"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={view === mode}
                  onClick={() => changeView(mode)}
                >
                  {mode === "card" ? "Card" : mode === "list" ? "List" : "Grid"}
                </button>
              ))}
            </div>
            <div
              className={styles.resultBar}
              id="menu-results"
              aria-live="polite"
            >
              <span>
                {items.length} of {r.items.length} dishes
                {sort !== "menu" ? " · Sorted within each category" : ""}
              </span>
              {(search || (!continuousMenu && category !== "All dishes") || filterCount > 0) && (
                <button className={styles.clearButton} onClick={reset}>
                  Clear all filters
                </button>
              )}
            </div>
            <div className={styles.chips}>
              {!continuousMenu && category !== "All dishes" && (
                <button onClick={() => setCategory("All dishes")}>
                  {category} ×
                </button>
              )}
              {price !== "any" && (
                <button onClick={() => setPrice("any")}>
                  Up to {money(Number(price))} ×
                </button>
              )}
              {photos && (
                <button onClick={() => setPhotos(false)}>
                  With dish photos ×
                </button>
              )}
            </div>
            {categories.map((category) => (
              <section
                className={styles.category}
                key={category}
                id={categoryId(category)}
              >
                <h3>{category}</h3>
                <div className={styles.dishes}>
                  {currentItems
                    .filter((item) => item.category === category)
                    .map((item) => (
                      <article
                        className={`${styles.dish} ${styles.polishedDish}`}
                        key={item.name}
                      >
                        <button
                          className={styles.dishOpen}
                          aria-label={`View ${item.name}`}
                          onClick={() => {
                            setSelected(item);
                            setQuantity(1);
                          }}
                        />
                        <div
                          className={styles.dishVisual}
                          data-logo={
                            !media?.items[`${item.category}:${item.name}`]
                          }
                        >
                          <MenuImage
                            asset={
                              media?.items[`${item.category}:${item.name}`] ||
                              media?.logo
                            }
                            name={
                              media?.items[`${item.category}:${item.name}`]
                                ? item.name
                                : r.name
                            }
                            logo={
                              !media?.items[`${item.category}:${item.name}`]
                            }
                          />
                          {!media?.items[`${item.category}:${item.name}`] && (
                            <span className={styles.photoCaption}>
                              Restaurant logo · dish photo unavailable
                            </span>
                          )}
                        </div>
                        <span className={styles.dishCategory}>
                          {item.category}
                        </span>
                        <h4>{item.name}</h4>
                        <p>
                          {item.priceFils === null
                            ? "See source for pricing"
                            : `AED ${(item.priceFils / 100).toFixed(2)}`}
                        </p>
                        <span className={styles.dishCta} aria-hidden="true">
                          View & choose <ArrowUpRight size={16} />
                        </span>
                      </article>
                    ))}
                </div>
              </section>
            ))}
            {!continuousMenu && <Pagination page={Math.min(paging.page, Math.max(1, Math.ceil(items.length / paging.size)))} total={items.length} onChange={page => { paging.setPage(page); setScrollTarget("All dishes"); }} />}
            {!r.items.length && (
              <div className={styles.sourcePanel}>
                <h3>{r.sourceUrl ? "Discover the published menu" : "Menu coming soon"}</h3>
                {r.sourceUrl ? <p>
                  This restaurant’s source is available to browse externally.
                  Item transcription is still in progress; no invented dishes or
                  prices are shown here.
                </p> : <p>The restaurant has not published menu items yet. Please check back soon.</p>}
                {r.sourceUrl && <a
                  className={styles.primary}
                  href={r.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  View restaurant source ↗
                </a>}
              </div>
            )}
            {!!r.items.length && !items.length && (
              <div className={styles.emptyState}>
                <Search size={28} aria-hidden="true" />
                <h3>No dishes found</h3>
                <p>Try a different search or loosen your filters.</p>
                <button className={styles.clearButton} onClick={reset}>
                  Reset filters
                </button>
              </div>
            )}
          </section>
        </div>
        <details className={styles.imageCredits}>
          <summary>Image sources & credits</summary>
          <p>
            {r.slug === "hv_eat_and_drink"
              ? "Menu illustrations were restored from the supplied Eat & Drink PDF. Fine details and actual serving presentation may vary. The original PDF is available above."
              : "Restaurant logos and menu photography belong to their respective owners and are shown in this independent development demo. Source photos may represent a different branch or serving presentation. Logo fallbacks are not dish photos."}
          </p>
          <ul>
            {Array.from(
              new Set(
                [
                  media?.logo?.sourcePage,
                  media?.hero?.sourcePage,
                  ...Object.values(media?.items || {}).map((a) => a.sourcePage),
                ].filter((url): url is string => !!url),
              ),
            ).map((url) => (
              <li key={url}>
                <a href={url} target="_blank" rel="noreferrer">
                  {new URL(url).hostname} — published image source ↗
                </a>
              </li>
            ))}
          </ul>
        </details>
        <Footer hall={hall} />
      </main>
      {continuousMenu && (
        <div className={styles.categoryDrawerHost}>
          <Dialog
            open={categoriesOpen}
            title="Menu categories"
            closeLabel="Close categories"
            onClose={() => setCategoriesOpen(false)}
          >
            <p className={styles.categoryDrawerHint}>Choose a category to explore the menu.</p>
            <nav className={styles.categoryDrawerList} aria-label="Choose a menu category">
              {["All dishes", ...allCategories].map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={category === name}
                  onClick={() => jumpToCategory(name)}
                >
                  <span>{name}</span>
                  <span className={styles.categoryDrawerCount}>
                    {name === "All dishes" ? r.items.length : r.items.filter((item) => item.category === name).length}
                  </span>
                </button>
              ))}
            </nav>
          </Dialog>
        </div>
      )}
      <Dialog
        open={filtersOpen}
        title="Refine your menu"
        closeLabel="Close filters"
        onClose={() => setFiltersOpen(false)}
      >
        <div className={styles.filterPanel}>
          <p>Find your next bite. Filters update your menu instantly.</p>
          <label>
            Menu category
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              {["All dishes", ...allCategories].map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
          <label>
            Price per dish
            <select value={price} onChange={(e) => setPrice(e.target.value)}>
              <option value="any">Any price</option>
              <option value="2500">Up to AED 25</option>
              <option value="5000">Up to AED 50</option>
              <option value="10000">Up to AED 100</option>
            </select>
          </label>
          <label>
            Sort dishes
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="menu">Menu order</option>
              <option value="low">Price: low to high</option>
              <option value="high">Price: high to low</option>
              <option value="az">Name: A–Z</option>
            </select>
          </label>
          <label className={styles.checkLabel}>
            <input
              type="checkbox"
              checked={photos}
              onChange={(e) => setPhotos(e.target.checked)}
            />{" "}
            Only dishes with photos
          </label>
          <p className={styles.small}>
            Prices are reference estimates. Dietary and allergen filters are
            unavailable until restaurants verify that information.
          </p>
          <button
            className={styles.primary}
            onClick={() => jumpToCategory(category)}
          >
            Show {items.length} dishes
          </button>
          <button className={styles.clearButton} onClick={reset}>
            Reset all filters
          </button>
        </div>
      </Dialog>
      <Dialog
        open={!!selected}
        title={selected?.name || "Dish details"}
        closeLabel="Close dish details"
        onClose={() => setSelected(null)}
      >
        {selected && (
          <div className={styles.itemDetails}>
            <div className={styles.detailImage}>
              <MenuImage
                asset={
                  media?.items[`${selected.category}:${selected.name}`] ||
                  media?.logo
                }
                name={
                  media?.items[`${selected.category}:${selected.name}`]
                    ? selected.name
                    : r.name
                }
                logo={!media?.items[`${selected.category}:${selected.name}`]}
              />
            </div>
            {!media?.items[`${selected.category}:${selected.name}`] && (
              <p className={styles.small}>
                Restaurant logo · dish photo unavailable
              </p>
            )}
            <p className={styles.eyebrow}>
              {r.name} · {selected.category}
            </p>
            <strong>
              {selected.priceFils == null
                ? "Price not verified"
                : money(selected.priceFils)}
            </strong>
            {r.sourceUrl && !r.approved ? <p>
              Reference menu from {r.sourceBranch}. Ingredients, portions and
              availability have not been verified. Ask the restaurant about
              allergies before ordering food.
            </p> : <p>Ask the restaurant about allergies before ordering. Review required options and the final price in your basket.</p>}
            {selected.id && selected.available && r.acceptingOrders ? (
              <>
                <Quantity
                  name={selected.name}
                  value={quantity}
                  onChange={setQuantity}
                />
                <button
                  className={styles.primary}
                  onClick={() => {
                    dining.add({
                      slug: r.slug,
                      category: selected.category,
                      name: selected.name,
                      quantity,
                      itemId: selected.id!,
                    });
                    setSelected(null);
                  }}
                >
                  Choose options & order
                </button>
              </>
            ) : (
              <p className={styles.notice}>
                This item is currently unavailable for ordering. Restaurant
                approval and an open kitchen are required.
              </p>
            )}
            {r.sourceUrl && <a href={r.sourceUrl} target="_blank" rel="noreferrer">
              Check published menu ↗
            </a>}
            <p className={styles.small}>
              Adding an item does not place an order. Review your basket and complete checkout to order.
            </p>
          </div>
        )}
      </Dialog>
    </div>
  );
}

function Footer({ hall }: { hall: HallPresentation }) {
  return (
    <footer className={styles.footer}>
      <p>
        {hall.name} · {hall.location}
      </p>
      {hall.directoryUrl && <p>
        Independent development demonstration. Not affiliated with the mall or
        restaurants. Restaurant names remain their owners’ property.
      </p>}
      {hall.directoryUrl && <a href={hall.directoryUrl} target="_blank" rel="noreferrer">
        Official dining directory ↗
      </a>}
    </footer>
  );
}
