"use client";
import { createContext, useContext, useState, type ReactNode } from "react";
import { Dialog } from "@hall/ui";
import {
  guestCall,
  guestError,
  type PublicCatalog,
} from "../../../lib/guest-client";
import styles from "./experience.module.css";

type Selection = {
  slug: string;
  category: string;
  name: string;
  quantity: number;
  itemId: string;
};
export const money = (fils: number) => `AED ${(fils / 100).toFixed(2)}`;
const DiningContext = createContext<{
  add: (item: Selection) => void;
  openBasket: () => void;
  count: number;
}>({ add: () => {}, openBasket: () => {}, count: 0 });
export const useDining = () => useContext(DiningContext);

// The operational QR flow owns carts, modifiers, payment and tracking. Never manufacture orders in browser storage.
export function DiningExperience({
  children,
  venueId = "hall_reem_mall",
  hallName = "Reem Mall",
}: {
  children: ReactNode;
  venueId?: string;
  hallName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [qr, setQr] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function connect() {
    setBusy(true);
    setError("");
    try {
      const input = qr.trim();
      let token = input;
      if (!/^[A-Za-z0-9_-]{43}$/.test(input)) {
        const url = new URL(input, window.location.origin);
        token = url.pathname.match(/^\/q\/([A-Za-z0-9_-]{43})\/?$/)?.[1] || "";
      }
      if (!token) throw new Error("QR_UNAVAILABLE");
      const catalog = await guestCall<PublicCatalog>("menu", { token });
      if (catalog.venue.id !== venueId) {
        setError(
          `This QR belongs to another hall. Scan a ${hallName} table QR.`,
        );
        return;
      }
      const query = new URLSearchParams(
        selection
          ? { item: selection.itemId, quantity: String(selection.quantity) }
          : { basket: "1" },
      );
      window.location.assign(`/q/${encodeURIComponent(token)}?${query}`);
    } catch (e) {
      setError(
        guestError(
          e instanceof Error ? e.message : "NETWORK_UNAVAILABLE",
          false,
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <DiningContext.Provider
      value={{
        add: (item) => {
          setSelection(item);
          setOpen(true);
        },
        openBasket: () => {
          setSelection(null);
          setOpen(true);
        },
        count: 0,
      }}
    >
      {children}
      <Dialog
        open={open}
        title="Connect your table"
        closeLabel="Close"
        onClose={() => setOpen(false)}
      >
        <form
          className={styles.panel}
          onSubmit={(e) => {
            e.preventDefault();
            void connect();
          }}
        >
          <p>
            Scan the QR at your table, or paste its link below. Your basket,
            service options and prices are confirmed by the restaurant before
            payment.
          </p>
          <p>
            {hallName} research menus remain closed until restaurant approval
            and hall setup are complete. No demo basket is submitted as a real
            order.
          </p>
          <label htmlFor="table-qr">Table QR link</label>
          <input
            id="table-qr"
            value={qr}
            onChange={(e) => setQr(e.target.value)}
            required
            placeholder="Paste your table QR link"
            autoComplete="off"
          />
          {error && <p role="alert">{error}</p>}
          <button className={styles.action} disabled={busy}>
            {busy ? "Checking table…" : "Continue to ordering"}
          </button>
        </form>
      </Dialog>
    </DiningContext.Provider>
  );
}

export function Quantity({
  name,
  value,
  onChange,
}: {
  name: string;
  value: number;
  onChange: (q: number) => void;
}) {
  return (
    <div
      className={styles.quantity}
      role="group"
      aria-label={`Quantity for ${name}`}
    >
      <button
        type="button"
        aria-label={`Decrease ${name}`}
        disabled={value <= 1}
        onClick={() => onChange(value - 1)}
      >
        −
      </button>
      <output aria-label="Quantity">{value}</output>
      <button
        type="button"
        aria-label={`Increase ${name}`}
        disabled={value >= 20}
        onClick={() => onChange(value + 1)}
      >
        +
      </button>
    </div>
  );
}
