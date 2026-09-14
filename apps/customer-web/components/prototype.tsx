"use client";
import { useEffect, useState, type ReactNode } from "react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Check,
  Clock3,
  MapPin,
  Search,
  ShoppingBag,
  Plus,
  Minus,
  Leaf,
  Wifi,
  Bell,
  LayoutGrid,
  Utensils,
  ShieldCheck,
} from "lucide-react";
import {
  Field,
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  Money,
  PriceBreakdown,
} from "@hall/ui";
import {
  copy,
  kitchens,
  items,
  type Locale,
  type Item,
  type CartLine,
  type KitchenId,
} from "./content";
const views = [
  "customer",
  "kitchen",
  "operator",
  "vendor",
  "runner",
  "payments",
  "settlement",
  "components",
] as const;
const nextState = {
  received: "accepted",
  accepted: "preparing",
  preparing: "ready",
  ready: "delivered",
  delivered: "delivered",
} as const;
type TicketState = keyof typeof nextState;
export default function Prototype() {
  const params = useSearchParams();
  const requested = params.get("view");
  const view = views.find((v) => v === requested) || "customer";
  const [locale, setLocale] = useState<Locale>("en");
  const t = copy[locale];
  const [cart, setCart] = useState<CartLine[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState<Item | null>(null);
  const [extra, setExtra] = useState(false);
  const [preference, setPreference] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [modal, setModal] = useState("");
  const [notice, setNotice] = useState("");
  const [delivery, setDelivery] = useState("delivery");
  const [tracking, setTracking] = useState(false);
  const [vendor, setVendor] = useState<KitchenId>("ember");
  const [paused, setPaused] = useState(false);
  const [online, setOnline] = useState(true);
  const [sound, setSound] = useState(false);
  const [states, setStates] = useState<Record<string, TicketState>>({
    ember: "received",
    squeeze: "ready",
    crumb: "preparing",
    rice: "accepted",
  });
  const [claimed, setClaimed] = useState(false);
  const [delivered, setDelivered] = useState(false);
  const [soldOut, setSoldOut] = useState(false);
  const [refundReason, setRefundReason] = useState("");
  const [provider, setProvider] = useState("mock");
  const [secret, setSecret] = useState("");
  useEffect(() => {
    try {
      const saved = JSON.parse(
        localStorage.getItem("courtyard.design.cart") || "[]",
      );
      if (Array.isArray(saved))
        setCart(
          saved.filter(
            (x) =>
              items.some((i) => i.id === x.itemId) &&
              Number.isInteger(x.quantity) &&
              x.quantity > 0 &&
              x.quantity <= 20 &&
              typeof x.notes === "string" &&
              typeof x.preference === "string" &&
              typeof x.extra === "boolean" &&
              typeof x.key === "string",
          ),
        );
      if (localStorage.getItem("courtyard.design.locale") === "ar")
        setLocale("ar");
    } catch {}
    setLoaded(true);
  }, []);
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
    localStorage.setItem("courtyard.design.locale", locale);
  }, [locale]);
  useEffect(() => {
    if (loaded)
      localStorage.setItem("courtyard.design.cart", JSON.stringify(cart));
  }, [cart, loaded]);
  const total = cart.reduce(
    (s, line) =>
      s +
      (items.find((i) => i.id === line.itemId)!.price +
        (line.extra ? 500 : 0)) *
        line.quantity,
    0,
  );
  const count = cart.reduce((s, line) => s + line.quantity, 0);
  const money = (amount: number) => <Money amount={amount} locale={locale} />;
  const name = (v: { en: string; ar: string }) => v[locale];
  const openItem = (item: Item) => {
    setSelected(item);
    setExtra(false);
    setPreference("");
    setQuantity(1);
    setNotes("");
    setError("");
  };
  const addItem = () => {
    if (!selected) return;
    if (selected.modifiers && !preference) {
      setError(t.requiredError);
      return;
    }
    setCart((c) => [
      ...c,
      {
        key: crypto.randomUUID(),
        itemId: selected.id,
        quantity,
        extra,
        preference,
        notes: notes.trim(),
      },
    ]);
    setSelected(null);
    setNotice(t.added);
  };
  const changeQuantity = (key: string, delta: number) =>
    setCart((c) =>
      c
        .map((x) =>
          x.key === key
            ? { ...x, quantity: Math.min(20, x.quantity + delta) }
            : x,
        )
        .filter((x) => x.quantity > 0),
    );
  const field = (label: string, child: ReactNode, hint?: string) => (
    <Field label={label} hint={hint}>
      {child}
    </Field>
  );
  const title = (heading: string, description: string, action?: ReactNode) => (
    <div className="page-title">
      <div>
        <p className="eyebrow">
          {t.brand} / {t.hall}
        </p>
        <h1>{heading}</h1>
        <p className="muted">{description}</p>
      </div>
      {action}
    </div>
  );
  const mark = (k: (typeof kitchens)[number]) => (
    <span
      aria-hidden="true"
      className="kitchen-mark"
      style={{ background: k.color, color: k.ink }}
    >
      {k.mark}
    </span>
  );
  const basket = () => (
    <>
      <div className="section-heading">
        <h2>{t.basket}</h2>
        <ShoppingBag size={20} />
      </div>
      {!cart.length ? (
        <EmptyState title={t.basketEmpty} icon={<ShoppingBag size={32} />}>
          {t.basketHint}
        </EmptyState>
      ) : (
        <>
          {kitchens
            .filter((k) =>
              cart.some(
                (c) => items.find((i) => i.id === c.itemId)?.vendor === k.id,
              ),
            )
            .map((k) => (
              <div className="basket-group" key={k.id}>
                <h3>{name(k)}</h3>
                {cart
                  .filter(
                    (c) =>
                      items.find((i) => i.id === c.itemId)?.vendor === k.id,
                  )
                  .map((line) => {
                    const item = items.find((i) => i.id === line.itemId)!;
                    return (
                      <div className="basket-line" key={line.key}>
                        <div>
                          <strong>{name(item)}</strong>
                          <small>
                            {line.preference
                              ? t[line.preference as "medium" | "well"]
                              : ""}
                            {line.extra ? ` · ${t.cheese}` : ""}
                          </small>
                          {line.notes && <small>{line.notes}</small>}
                          <div className="stepper">
                            <Button
                              variant="ghost"
                              aria-label={`${t.decrease}: ${name(item)}`}
                              onClick={() => changeQuantity(line.key, -1)}
                            >
                              <Minus size={14} />
                            </Button>
                            <span>{line.quantity}</span>
                            <Button
                              variant="ghost"
                              disabled={line.quantity >= 20}
                              aria-label={`${t.increase}: ${name(item)}`}
                              onClick={() => changeQuantity(line.key, 1)}
                            >
                              <Plus size={14} />
                            </Button>
                          </div>
                        </div>
                        {money(
                          (item.price + (line.extra ? 500 : 0)) * line.quantity,
                        )}
                      </div>
                    );
                  })}
              </div>
            ))}
          <PriceBreakdown
            subtotal={total}
            fee={200}
            locale={locale}
            labels={t}
          />
          <Button className="full" onClick={() => setModal("checkout")}>
            {t.checkout}
            <ArrowRight size={18} />
          </Button>
          <p className="fine-print">{t.timingHint}</p>
        </>
      )}
    </>
  );
  const sampleTable = () => {
    const rows = [
      { id: "1042", table: 12, status: "preparing", amount: 9000 },
      { id: "1041", table: 8, status: "ready", amount: 4200 },
      { id: "1040", table: 22, status: "delivered", amount: 5600 },
    ].filter((r) => `${r.id} ${r.table}`.includes(query));
    return rows.length ? (
      <div
        className="table-scroll"
        tabIndex={0}
        role="region"
        aria-label={t.statement}
      >
        <table>
          <thead>
            <tr>
              {[
                t.orderNumber,
                t.destination,
                t.vendors,
                t.status,
                t.amount,
                t.details,
              ].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <strong>#{r.id}</strong>
                </td>
                <td>
                  {locale === "en" ? "Table" : "طاولة"} {r.table}
                </td>
                <td>{r.id === "1042" ? "3" : "1"}</td>
                <td>
                  <Badge tone={r.status === "ready" ? "success" : "info"}>
                    {t[r.status as "preparing"]}
                  </Badge>
                </td>
                <td>{money(r.amount)}</td>
                <td>
                  <Button variant="ghost" onClick={() => setModal("order")}>
                    {t.details}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ) : (
      <EmptyState title={t.emptyOrders}>{t.resetFilters}</EmptyState>
    );
  };
  return (
    <>
      <div className="prototype-bar">
        <span>{t.preview}</span>
        <nav
          aria-label={
            locale === "en" ? "Design reference screens" : "شاشات مرجع التصميم"
          }
        >
          {views.map((v) => (
            <a
              href={`/design?view=${v}`}
              aria-current={view === v ? "page" : undefined}
              key={v}
            >
              {t[v]}
            </a>
          ))}
        </nav>
      </div>
      <header className="site-header">
        <a href="/design" className="wordmark" aria-label={t.brand}>
          {t.brand}
          <span>{t.hall}</span>
        </a>
        <div className="header-actions">
          <span className="table-pill">
            <MapPin size={16} />
            {t.table}
            <span className="desktop-only"> · {t.zone}</span>
          </span>
          <Button
            variant="ghost"
            onClick={() => setLocale(locale === "en" ? "ar" : "en")}
            lang={locale === "en" ? "ar" : "en"}
          >
            {locale === "en" ? "العربية" : "English"}
          </Button>
          {view === "customer" && (
            <Button
              variant="ghost"
              className="desktop-only"
              onClick={() => setModal("help")}
            >
              {t.help}
            </Button>
          )}
        </div>
      </header>
      <main
        id="main"
        className={view === "customer" ? "guest-main" : "operations-main"}
      >
        {view === "customer" && !tracking && (
          <>
            <section className="hero">
              <div className="hero-copy">
                <p className="eyebrow">{t.heroTag}</p>
                <h1>
                  {t.hero.split("\n").map((s, i) => (
                    <span key={s}>
                      {s}
                      {i === 0 && <br />}
                    </span>
                  ))}
                </h1>
                <p>{t.intro}</p>
                <span className="hero-note">
                  <Utensils size={16} />
                  {t.noAccount}
                </span>
              </div>
              <div className="hero-image">
                <Image
                  src="/images/shared-table.png"
                  alt={
                    locale === "en"
                      ? "A burger, fresh orange juice, pistachio cheesecake and mushroom rice shared on a table"
                      : "برغر وعصير برتقال وتشيز كيك بالفستق وطبق أرز بالفطر على طاولة مشتركة"
                  }
                  fill
                  sizes="(max-width: 700px) 100vw, 55vw"
                  priority
                />
              </div>
            </section>
            <div className="guest-grid">
              <div>
                <div className="section-heading">
                  <div>
                    <h2>{t.kitchens}</h2>
                    <p className="muted">{t.kitchenIntro}</p>
                  </div>
                </div>
                <label className="search-box">
                  <Search size={20} />
                  <span className="sr-only">{t.searchLabel}</span>
                  <input
                    placeholder={t.search}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  {query && (
                    <Button variant="ghost" onClick={() => setQuery("")}>
                      {t.clear}
                    </Button>
                  )}
                </label>
                <div className="filter-list" aria-label={t.filters}>
                  {(
                    ["all", "burgers", "drinks", "dessert", "bowls"] as const
                  ).map((f) => (
                    <Button
                      key={f}
                      variant={filter === f ? "primary" : "secondary"}
                      aria-pressed={filter === f}
                      onClick={() => setFilter(f)}
                    >
                      {t[f]}
                    </Button>
                  ))}
                </div>
                <div className="kitchens-grid">
                  {kitchens
                    .filter(
                      (k) =>
                        (filter === "all" || k.category === filter) &&
                        (name(k).toLowerCase().includes(query.toLowerCase()) ||
                          items.some(
                            (i) =>
                              i.vendor === k.id &&
                              name(i)
                                .toLowerCase()
                                .includes(query.toLowerCase()),
                          )),
                    )
                    .map((k) => (
                      <article className="kitchen-card" key={k.id}>
                        {mark(k)}
                        <div>
                          <h3>{name(k)}</h3>
                          <p>{locale === "en" ? k.tagEn : k.tagAr}</p>
                          <div className="inline">
                            <Badge
                              tone={k.status === "busy" ? "warning" : "success"}
                            >
                              {t[k.status]}
                            </Badge>
                            <span className="muted">
                              <Clock3 size={13} /> {k.eta} {t.minutes}
                            </span>
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          aria-label={`${t.explore}: ${name(k)}`}
                          onClick={() => {
                            setFilter(k.category);
                            document.getElementById("menu")?.scrollIntoView({
                              behavior: "instant",
                              block: "start",
                            });
                          }}
                        >
                          <ArrowRight size={18} />
                        </Button>
                      </article>
                    ))}
                </div>
                <div className="section-heading" id="menu">
                  <h2>{t.popular}</h2>
                  <span className="muted">{t.available}</span>
                </div>
                <div className="menu-list">
                  {items
                    .filter((i) => {
                      const k = kitchens.find((k) => k.id === i.vendor)!;
                      return (
                        (filter === "all" || k.category === filter) &&
                        (name(i).toLowerCase().includes(query.toLowerCase()) ||
                          name(k).toLowerCase().includes(query.toLowerCase()))
                      );
                    })
                    .map((item) => (
                      <article className="menu-item" key={item.id}>
                        <div
                          className={`food-thumbnail ${item.id}`}
                          aria-hidden="true"
                        />
                        <div className="menu-copy">
                          <small>
                            {name(kitchens.find((k) => k.id === item.vendor)!)}
                          </small>
                          <h3>{name(item)}</h3>
                          <p>
                            {locale === "en"
                              ? item.descriptionEn
                              : item.descriptionAr}
                          </p>
                          <strong>{money(item.price)}</strong>
                          {item.diet && (
                            <span className="diet">
                              <Leaf size={13} />
                              {t[item.diet]}
                            </span>
                          )}
                        </div>
                        <Button
                          variant="secondary"
                          className="icon"
                          aria-label={`${t.add}: ${name(item)}`}
                          onClick={() => openItem(item)}
                        >
                          <Plus size={20} />
                        </Button>
                      </article>
                    ))}
                </div>
                {query &&
                  !items.some(
                    (i) =>
                      name(i).toLowerCase().includes(query.toLowerCase()) ||
                      name(kitchens.find((k) => k.id === i.vendor)!)
                        .toLowerCase()
                        .includes(query.toLowerCase()),
                  ) && (
                    <EmptyState title={t.emptyOrders}>
                      {t.resetFilters}
                    </EmptyState>
                  )}
              </div>
              <aside className="basket-desktop ui-card">{basket()}</aside>
            </div>
            <Button
              className="mobile-basket"
              onClick={() => setModal("basket")}
            >
              <ShoppingBag size={19} />
              {t.viewBasket} · {count}
              <span>{money(total + (count ? 200 : 0))}</span>
            </Button>
          </>
        )}
        {view === "customer" && tracking && (
          <div className="tracking-page">
            {title(t.tracking, t.orderNote)}
            <Badge tone="info">{t.mock} · #1042</Badge>
            {kitchens.slice(0, 3).map((k) => (
              <Card key={k.id}>
                <div className="section-heading">
                  <div className="inline">
                    {mark(k)}
                    <h2>{name(k)}</h2>
                  </div>
                  <Badge tone={states[k.id] === "ready" ? "success" : "info"}>
                    {t[states[k.id]]}
                  </Badge>
                </div>
                <p className="muted">
                  {delivery === "pickup" ? t.pickupAt : t.deliveryHint}
                </p>
                <div className="progress-steps">
                  {(
                    [
                      "received",
                      "accepted",
                      "preparing",
                      "ready",
                      "delivered",
                    ] as const
                  ).map((s, i) => (
                    <span
                      key={s}
                      className={
                        i <= Object.keys(nextState).indexOf(states[k.id])
                          ? "complete"
                          : ""
                      }
                    >
                      <Check size={15} />
                      {t[s]}
                    </span>
                  ))}
                </div>
              </Card>
            ))}
            <div className="inline">
              <Button variant="secondary" onClick={() => setModal("receipt")}>
                {t.receipt}
              </Button>
              <Button onClick={() => setTracking(false)}>{t.reorder}</Button>
            </div>
          </div>
        )}
        {view === "operator" && (
          <>
            {title(
              t.service,
              t.serviceHint,
              <Badge tone="success">
                <Wifi size={14} />4 / 4 {t.devices}
              </Badge>,
            )}
            <p className="muted">{t.date}</p>
            <div className="metrics">
              {[
                [t.sales, money(128400)],
                [t.orders, "42"],
                [t.multi, "28.6%"],
                [t.devices, "4 / 4"],
              ].map(([label, value], i) => (
                <Card key={i}>
                  <p>{label}</p>
                  <strong className="metric-value">{value}</strong>
                  <small>{t.mock}</small>
                </Card>
              ))}
            </div>
            <Card>
              <div className="section-heading">
                <h2>{t.liveOrders}</h2>
                {field(
                  t.searchOrders,
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="#1042"
                  />,
                )}
              </div>
              {sampleTable()}
            </Card>
          </>
        )}
        {view === "kitchen" && (
          <>
            {title(
              name(kitchens.find((k) => k.id === vendor)!),
              t.service,
              <div className="inline">
                <Badge tone={online ? "success" : "danger"}>
                  <Wifi size={14} />
                  {online ? t.connected : t.offline}
                </Badge>
                <Button variant="secondary" onClick={() => setOnline(!online)}>
                  {online ? t.offlineToggle : t.onlineToggle}
                </Button>
              </div>,
            )}
            <div className="toolbar">
              {field(
                t.vendor,
                <select
                  value={vendor}
                  onChange={(e) => setVendor(e.target.value as KitchenId)}
                >
                  {kitchens.map((k) => (
                    <option key={k.id} value={k.id}>
                      {name(k)}
                    </option>
                  ))}
                </select>,
              )}
              <Button variant="secondary" onClick={() => setPaused(!paused)}>
                {paused ? t.resume : t.pause}
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  const ctx = new AudioContext();
                  const osc = ctx.createOscillator();
                  const gain = ctx.createGain();
                  gain.gain.value = 0.06;
                  osc.connect(gain);
                  gain.connect(ctx.destination);
                  osc.start();
                  osc.stop(ctx.currentTime + 0.15);
                  osc.onended = () => void ctx.close();
                  setSound(true);
                }}
              >
                <Bell size={16} />
                {sound ? t.soundOn : t.notifications}
              </Button>
              {paused && <Badge tone="warning">{t.paused}</Badge>}
            </div>
            {!online && (
              <div className="ui-banner danger" role="status">
                {t.offlineHint}
              </div>
            )}
            <div className="kds-columns">
              {(["received", "preparing", "ready"] as const).map((column) => (
                <section className="kds-column" key={column}>
                  <h2>
                    {t[column]}{" "}
                    <span>
                      {(
                        column === "preparing"
                          ? ["accepted", "preparing"].includes(states[vendor])
                          : column === states[vendor]
                      )
                        ? "1"
                        : "0"}
                    </span>
                  </h2>
                  {(
                    column === "preparing"
                      ? ["accepted", "preparing"].includes(states[vendor])
                      : column === states[vendor]
                  ) ? (
                    <Card className="ticket">
                      <div className="section-heading">
                        <h3>#1042</h3>
                        <Badge tone="warning">4 {t.minutes}</Badge>
                      </div>
                      <p>
                        <strong>{t.table}</strong> · {t.delivery}
                      </p>
                      <hr />
                      <h3>
                        1 × {name(items.find((i) => i.vendor === vendor)!)}
                      </h3>
                      {vendor === "ember" && (
                        <p>
                          {t.well} · {t.cheese}
                        </p>
                      )}
                      <p className="ticket-note">{t.ticketNotes}</p>
                      <Button
                        className="full"
                        disabled={!online}
                        onClick={() =>
                          setStates((s) => ({
                            ...s,
                            [vendor]: nextState[s[vendor]],
                          }))
                        }
                      >
                        {states[vendor] === "received"
                          ? t.accept
                          : states[vendor] === "accepted"
                            ? t.start
                            : states[vendor] === "preparing"
                              ? t.markReady
                              : t.deliver}
                      </Button>
                      <Button
                        className="full"
                        variant="ghost"
                        disabled={!online}
                        onClick={() => setModal("reject")}
                      >
                        {t.reject}
                      </Button>
                    </Card>
                  ) : (
                    <EmptyState title={t.noTickets}>
                      {t.noTicketsHint}
                    </EmptyState>
                  )}
                </section>
              ))}
            </div>
          </>
        )}
        {view === "vendor" && (
          <>
            {title(
              t.menu,
              t.menuHint,
              <Button onClick={() => setModal("menu")}>
                {t.newItem}
                <Plus size={16} />
              </Button>,
            )}
            <div className="toolbar">
              {mark(kitchens[0])}
              <h2>{name(kitchens[0])}</h2>
              <Badge tone={paused ? "warning" : "success"}>
                {paused ? t.paused : t.open}
              </Badge>
              <Button variant="secondary" onClick={() => setPaused(!paused)}>
                {paused ? t.resume : t.pause}
              </Button>
              {field(
                t.eta,
                <input type="number" min="1" max="120" defaultValue="18" />,
              )}
            </div>
            <Card>
              <div className="menu-item">
                <div className="food-thumbnail burger" aria-hidden="true" />
                <div>
                  <h2>{name(items[0])}</h2>
                  <p>{money(4200)}</p>
                  <Badge tone={soldOut ? "warning" : "success"}>
                    {soldOut ? t.soldOut : t.available}
                  </Badge>
                </div>
                <Button
                  variant="secondary"
                  onClick={() => setSoldOut(!soldOut)}
                >
                  {soldOut ? t.available : t.soldOut}
                </Button>
                <Button variant="ghost" onClick={() => setModal("menu")}>
                  {t.details}
                </Button>
              </div>
            </Card>
          </>
        )}
        {view === "runner" && (
          <>
            {title(t.floor, t.floorHint)}
            <div className="runner-grid">
              <Card>
                <div className="section-heading">
                  <h2>{t.table}</h2>
                  <Badge tone="success">
                    {delivered ? t.delivered : t.ready}
                  </Badge>
                </div>
                <p>#1042 · 3 {t.kitchenCount}</p>
                {kitchens.slice(0, 3).map((k) => (
                  <div className="runner-stop" key={k.id}>
                    {mark(k)}
                    <div>
                      <strong>{name(k)}</strong>
                      <p>{name(items.find((i) => i.vendor === k.id)!)}</p>
                    </div>
                    <Check size={18} />
                  </div>
                ))}
                {claimed && <p className="success-text">{t.claimed}</p>}
                <Button
                  className="full"
                  disabled={delivered}
                  onClick={() =>
                    claimed ? setDelivered(true) : setClaimed(true)
                  }
                >
                  {claimed ? t.deliver : t.claim}
                </Button>
                <Button
                  variant="ghost"
                  className="full"
                  onClick={() => setModal("help")}
                >
                  {t.report}
                </Button>
              </Card>
            </div>
          </>
        )}
        {view === "payments" && (
          <>
            {title(
              t.paymentSettings,
              t.paymentHint,
              <Badge tone="warning">{t.test}</Badge>,
            )}
            <div className="settings-grid">
              <Card>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setSecret("");
                    setNotice(t.configPreview);
                  }}
                >
                  <div className="form-grid">
                    {field(
                      t.provider,
                      <select
                        value={provider}
                        onChange={(e) => setProvider(e.target.value)}
                      >
                        <option value="mock">Mock</option>
                        <option value="tap">Tap</option>
                        <option value="paytabs">PayTabs</option>
                      </select>,
                    )}
                    {field(
                      t.mode,
                      <select defaultValue="test">
                        <option value="test">{t.test}</option>
                        <option disabled value="live">
                          {t.live}
                        </option>
                      </select>,
                    )}
                    {field(
                      t.merchant,
                      <input
                        placeholder="merchant_example"
                        autoComplete="off"
                      />,
                    )}
                    {field(
                      t.secret,
                      <input
                        type="password"
                        value={secret}
                        onChange={(e) => setSecret(e.target.value)}
                        autoComplete="off"
                        placeholder={
                          locale === "en"
                            ? "Fictional values only"
                            : "قيم خيالية فقط"
                        }
                      />,
                      t.neverReturned,
                    )}
                    {field(
                      t.settlementMode,
                      <select>
                        <option>{t.venueReceives}</option>
                        <option disabled>{t.approvedSplit}</option>
                      </select>,
                    )}
                    {field(
                      t.commission,
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        defaultValue="10"
                      />,
                    )}
                  </div>
                  <div className="settings-row">
                    <div>
                      <strong>{t.webhook}</strong>
                      <p className="muted">/webhooks/payments/provider</p>
                    </div>
                    <Badge tone="warning">{t.notVerified}</Badge>
                  </div>
                  <div className="settings-row">
                    <div>
                      <strong>{t.methods}</strong>
                      <p className="muted">{t.wallets}</p>
                    </div>
                    <Badge>{t.cards}</Badge>
                  </div>
                  <p className="ui-banner">{t.notConnected}</p>
                  <Button type="submit">{t.save}</Button>
                </form>
              </Card>
              <Card>
                <ShieldCheck size={28} />
                <h2>{t.gates}</h2>
                <ul className="gate-list">
                  {(["gate1", "gate2", "gate3", "gate4", "gate5"] as const).map(
                    (g) => (
                      <li key={g}>
                        <span aria-hidden="true">○</span>
                        {t[g]}
                      </li>
                    ),
                  )}
                </ul>
                <Button disabled className="full">
                  {t.unavailable}
                </Button>
              </Card>
            </div>
          </>
        )}
        {view === "settlement" && (
          <>
            {title(
              t.daily,
              t.dailyHint,
              <Button
                variant="secondary"
                onClick={() => {
                  const blob = new Blob(
                    [
                      "Sample only — not a settlement instruction\nVendor,Gross AED,Refund AED,Commission AED,Net AED\nEmber,42.00,0.00,4.20,37.80\nSqueeze,18.00,0.00,1.80,16.20\nCrumb,28.00,28.00,0.00,0.00\n",
                    ],
                    { type: "text/csv;charset=utf-8" },
                  );
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = "courtyard-sample-statement.csv";
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(url), 1000);
                }}
              >
                {t.export}
              </Button>,
            )}
            <div className="metrics">
              {[
                [t.captured, 9000],
                [t.refunded, 2800],
                [t.vendorNet, 5400],
                [t.venueNet, 800],
              ].map(([label, value]) => (
                <Card key={label}>
                  <p>{label}</p>
                  <strong className="metric-value">
                    {money(Number(value))}
                  </strong>
                </Card>
              ))}
            </div>
            <div className="balance-banner">
              <div>
                <h2>{t.difference}</h2>
                <p>{t.ledgerHint}</p>
              </div>
              <strong>{money(0)}</strong>
              <Badge tone="success">
                <Check size={14} />
                {t.balanced}
              </Badge>
            </div>
            <Card>
              <h2>{t.statement}</h2>
              <div
                className="table-scroll"
                tabIndex={0}
                role="region"
                aria-label={t.statement}
              >
                <table>
                  <thead>
                    <tr>
                      {[t.vendor, t.gross, t.refunded, t.commission, t.net].map(
                        (h) => (
                          <th key={h}>{h}</th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      [4200, 0, 420, 3780],
                      [1800, 0, 180, 1620],
                      [2800, 2800, 0, 0],
                    ].map((row, i) => (
                      <tr key={i}>
                        <td>{name(kitchens[i])}</td>
                        {row.map((v, j) => (
                          <td key={j}>{money(v)}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="fine-print">
                {t.mock} · {t.fee}: {money(200)}
              </p>
              <Button
                variant="secondary"
                onClick={() => setNotice(t.sampleNotice)}
              >
                {t.closePeriod}
              </Button>
            </Card>
          </>
        )}
        {view === "components" && (
          <>
            {title(t.designSystem, t.designSystemHint)}
            <div className="component-grid">
              <Card>
                <h2>{locale === "en" ? "Actions" : "الإجراءات"}</h2>
                <div className="inline wrap">
                  <Button onClick={() => setNotice(t.sampleNotice)}>
                    {t.save}
                  </Button>
                  <Button variant="secondary" onClick={() => setModal("help")}>
                    {t.help}
                  </Button>
                  <Button variant="danger" onClick={() => setModal("reject")}>
                    {t.reject}
                  </Button>
                  <Button disabled>{t.hosted}</Button>
                </div>
              </Card>
              <Card>
                <h2>{t.status}</h2>
                <div className="inline wrap">
                  <Badge tone="success">{t.ready}</Badge>
                  <Badge tone="warning">{t.busy}</Badge>
                  <Badge tone="danger">{t.offline}</Badge>
                  <Badge tone="info">{t.preparing}</Badge>
                </div>
              </Card>
              <Card>
                <h2>{t.total}</h2>
                <PriceBreakdown
                  subtotal={8800}
                  fee={200}
                  labels={t}
                  locale={locale}
                />
              </Card>
              <Card>
                <EmptyState title={t.noTickets} icon={<LayoutGrid />}>
                  {t.noTicketsHint}
                </EmptyState>
              </Card>
            </div>
          </>
        )}
      </main>
      <footer className="site-footer">
        <span>
          {t.brand} · {t.hall}
        </span>
        <span>{t.preview}</span>
      </footer>
      <div role="status" className={notice ? "toast" : "sr-only"}>
        {notice}
        {notice && (
          <Button
            variant="ghost"
            aria-label={t.close}
            onClick={() => setNotice("")}
          >
            ×
          </Button>
        )}
      </div>
      <Dialog
        open={!!selected}
        title={selected ? name(selected) : ""}
        closeLabel={t.close}
        onClose={() => setSelected(null)}
      >
        {selected && (
          <>
            <div
              className={`item-preview food-thumbnail ${selected.id}`}
              aria-hidden="true"
            />
            <p>
              {locale === "en"
                ? selected.descriptionEn
                : selected.descriptionAr}
            </p>
            <strong>{money(selected.price)}</strong>
            <p className="muted">
              {t.allergens}:{" "}
              {selected.allergens.map((a) => t[a]).join(" · ") || "—"}
            </p>
            {selected.modifiers && (
              <>
                <fieldset>
                  <legend>
                    {t.preference} <small>{t.required}</small>
                  </legend>
                  {(["medium", "well"] as const).map((p) => (
                    <label className="choice" key={p}>
                      <input
                        type="radio"
                        name="preference"
                        value={p}
                        checked={preference === p}
                        onChange={() => {
                          setPreference(p);
                          setError("");
                        }}
                      />
                      {t[p]}
                    </label>
                  ))}
                </fieldset>
                <fieldset>
                  <legend>
                    {t.extras} <small>{t.optional}</small>
                  </legend>
                  <label className="choice">
                    <input
                      type="checkbox"
                      checked={extra}
                      onChange={(e) => setExtra(e.target.checked)}
                    />
                    {t.cheese}
                    <span>{money(500)}</span>
                  </label>
                </fieldset>
              </>
            )}
            {field(
              t.notes,
              <textarea
                maxLength={240}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t.notesPlaceholder}
              />,
              t.noteHint,
            )}
            <div className="section-heading">
              <strong>{t.quantity}</strong>
              <div className="stepper">
                <Button
                  variant="secondary"
                  disabled={quantity === 1}
                  aria-label={t.decrease}
                  onClick={() => setQuantity((q) => q - 1)}
                >
                  <Minus size={16} />
                </Button>
                <span>{quantity}</span>
                <Button
                  variant="secondary"
                  disabled={quantity === 20}
                  aria-label={t.increase}
                  onClick={() => setQuantity((q) => q + 1)}
                >
                  <Plus size={16} />
                </Button>
              </div>
            </div>
            {error && (
              <p role="alert" className="ui-error">
                {error}
              </p>
            )}
            <Button className="full" onClick={addItem}>
              {t.add} · {money((selected.price + (extra ? 500 : 0)) * quantity)}
            </Button>
          </>
        )}
      </Dialog>
      <Dialog
        open={!!modal}
        title={
          modal === "basket"
            ? t.basket
            : modal === "checkout"
              ? t.payment
              : modal === "menu"
                ? t.menuEditor
                : modal === "refund"
                  ? t.refund
                  : modal === "receipt"
                    ? t.bill
                    : modal === "order"
                      ? t.details
                      : modal === "reject"
                        ? t.reject
                        : t.help
        }
        closeLabel={t.close}
        onClose={() => {
          setModal("");
          setError("");
        }}
      >
        {modal === "basket" && basket()}
        {modal === "checkout" && (
          <>
            <fieldset>
              <legend>{t.fulfillment}</legend>
              {(["delivery", "pickup"] as const).map((m) => (
                <label className="choice" key={m}>
                  <input
                    type="radio"
                    name="fulfillment"
                    checked={delivery === m}
                    onChange={() => setDelivery(m)}
                  />
                  <span>
                    <strong>{t[m]}</strong>
                    <small>
                      {m === "delivery" ? t.deliveryHint : t.pickupHint}
                    </small>
                  </span>
                </label>
              ))}
            </fieldset>
            {field(
              t.contact,
              <input type="tel" autoComplete="tel" placeholder="+971" />,
              t.contactHint,
            )}
            <div className="ui-banner">
              <strong>{t.timing}</strong>
              <p>{t.timingHint}</p>
            </div>
            <PriceBreakdown
              subtotal={total}
              fee={200}
              locale={locale}
              labels={t}
            />
            <p className="fine-print">{t.vat}</p>
            <p>{t.privacy}</p>
            <Button disabled className="full">
              {t.hosted}
            </Button>
            <p className="ui-banner">{t.notConnected}</p>
            <Button
              variant="secondary"
              className="full"
              onClick={() => {
                setTracking(true);
                setModal("");
              }}
            >
              {t.previewTracking}
            </Button>
          </>
        )}
        {modal === "menu" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setNotice(t.sampleNotice);
              setModal("");
            }}
          >
            {field(
              t.itemName,
              <input required lang="en" dir="ltr" defaultValue={items[0].en} />,
            )}
            {field(
              t.itemNameAr,
              <input required lang="ar" dir="rtl" defaultValue={items[0].ar} />,
            )}
            {field(
              t.price,
              <input
                type="number"
                required
                min="0.01"
                step="0.01"
                defaultValue="42.00"
              />,
            )}
            <Button type="submit">{t.save}</Button>
          </form>
        )}
        {modal === "order" && (
          <>
            <Badge tone="info">{t.mock} · #1042</Badge>
            <h3>{t.table}</h3>
            {kitchens.slice(0, 3).map((k, i) => (
              <div className="settings-row" key={k.id}>
                <strong>{name(k)}</strong>
                {money(items[i].price)}
              </div>
            ))}
            <PriceBreakdown
              subtotal={8800}
              fee={200}
              locale={locale}
              labels={t}
            />
            <Button variant="danger" onClick={() => setModal("refund")}>
              {t.refund}
            </Button>
          </>
        )}
        {(modal === "refund" || modal === "reject") && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setNotice(t.sampleNotice);
              setModal("");
              setRefundReason("");
            }}
          >
            {modal === "refund" && (
              <p>
                {name(kitchens[2])} · {money(2800)}
              </p>
            )}
            {field(
              t.refundReason,
              <textarea
                required
                maxLength={240}
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
              />,
              t.refundReasonHint,
            )}
            <p className="ui-banner">{t.sampleNotice}</p>
            <Button
              type="submit"
              variant="danger"
              disabled={!refundReason.trim()}
            >
              {t.refundPreview}
            </Button>
          </form>
        )}
        {modal === "receipt" && (
          <>
            <p>
              {t.mock} · #1042 · {t.table}
            </p>
            <PriceBreakdown
              subtotal={8800}
              fee={200}
              locale={locale}
              labels={t}
            />
            <p>{t.vat}</p>
          </>
        )}
        {modal === "help" && <p>{t.support}</p>}
      </Dialog>
    </>
  );
}
