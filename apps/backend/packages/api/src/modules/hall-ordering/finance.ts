/** Exact AED fils. Framework/provider major-unit values cross this boundary once. */
export type Fils = number;
export function money(value: number): Fils {
  if (!Number.isSafeInteger(value) || value < 0)
    throw new Error("INVALID_MONEY");
  return value;
}
export function fromDecimal(value: string): Fils {
  if (!/^(0|[1-9]\d*)(\.\d{1,2})?$/.test(value))
    throw new Error("INVALID_DECIMAL_MONEY");
  const [whole, fractional = ""] = value.split(".");
  const exact = BigInt(whole) * 100n + BigInt(fractional.padEnd(2, "0"));
  if (exact > BigInt(Number.MAX_SAFE_INTEGER))
    throw new Error("MONEY_OVERFLOW");
  return Number(exact);
}
export function toDecimal(value: Fils): string {
  const exact = BigInt(money(value));
  return `${exact / 100n}.${(exact % 100n).toString().padStart(2, "0")}`;
}
export function sumMoney(values: number[]): Fils {
  const result = values.reduce((sum, value) => sum + BigInt(money(value)), 0n);
  if (result > BigInt(Number.MAX_SAFE_INTEGER))
    throw new Error("MONEY_OVERFLOW");
  return Number(result);
}
export function percentage(amount: Fils, basisPoints: number): Fils {
  money(amount);
  if (!Number.isInteger(basisPoints) || basisPoints < 0 || basisPoints > 10_000)
    throw new Error("INVALID_RATE");
  return Number((BigInt(amount) * BigInt(basisPoints) + 5_000n) / 10_000n);
}
/** Largest remainder; lexical vendor ID breaks ties, independent of input order. */
export function allocate(
  total: Fils,
  weights: { id: string; amount: Fils }[],
): Readonly<Record<string, Fils>> {
  money(total);
  if (
    !weights.length ||
    new Set(weights.map((w) => w.id)).size !== weights.length
  )
    throw new Error("INVALID_ALLOCATION");
  const denominator = BigInt(sumMoney(weights.map((w) => w.amount)));
  if (denominator === 0n) throw new Error("ZERO_ALLOCATION_WEIGHT");
  const shares = weights.map((w) => {
    const numerator = BigInt(total) * BigInt(w.amount);
    return {
      id: w.id,
      amount: Number(numerator / denominator),
      remainder: numerator % denominator,
    };
  });
  let residual = total - sumMoney(shares.map((s) => s.amount));
  shares.sort((a, b) =>
    a.remainder === b.remainder
      ? a.id < b.id
        ? -1
        : 1
      : a.remainder > b.remainder
        ? -1
        : 1,
  );
  for (const share of shares) {
    if (!residual) break;
    share.amount++;
    residual--;
  }
  return Object.freeze(Object.fromEntries(shares.map((s) => [s.id, s.amount])));
}
export type VendorSnapshot = Readonly<{
  id: string;
  gross: Fils;
  commission: Fils;
  net: Fils;
}>;
export type JournalLine = Readonly<{
  account: string;
  debit: Fils;
  credit: Fils;
  vendorId?: string;
}>;
export function assertBalanced(lines: readonly JournalLine[]): void {
  if (!lines.length || lines.some((l) => l.debit > 0 && l.credit > 0))
    throw new Error("INVALID_JOURNAL");
  if (
    sumMoney(lines.map((l) => l.debit)) !== sumMoney(lines.map((l) => l.credit))
  )
    throw new Error("UNBALANCED_JOURNAL");
}
export function captureJournal(
  vendors: { id: string; gross: Fils; commissionBps: number }[],
  serviceFee: Fils = 0,
) {
  if (
    !vendors.length ||
    new Set(vendors.map((v) => v.id)).size !== vendors.length
  )
    throw new Error("INVALID_VENDORS");
  const snapshots = vendors.map((v) => {
    const commission = percentage(v.gross, v.commissionBps);
    return Object.freeze({
      id: v.id,
      gross: v.gross,
      commission,
      net: v.gross - commission,
    });
  });
  const total = sumMoney([...snapshots.map((v) => v.gross), serviceFee]);
  const lines: JournalLine[] = [
    { account: "provider_receivable", debit: total, credit: 0 },
  ];
  for (const v of snapshots) {
    lines.push({
      account: "vendor_payable",
      vendorId: v.id,
      debit: 0,
      credit: v.net,
    });
    lines.push({
      account: "venue_commission",
      vendorId: v.id,
      debit: 0,
      credit: v.commission,
    });
  }
  if (serviceFee)
    lines.push({ account: "venue_service_fee", debit: 0, credit: serviceFee });
  assertBalanced(lines);
  return Object.freeze({
    total,
    vendors: Object.freeze(snapshots),
    lines: Object.freeze(lines.map((line) => Object.freeze(line))),
  });
}
/** Refund commission cumulatively from original snapshot; final refund reverses exactly. */
export function refundJournal(
  snapshot: VendorSnapshot,
  amount: Fils,
  previouslyRefunded: Fils = 0,
): readonly JournalLine[] {
  money(snapshot.gross);
  money(snapshot.commission);
  money(snapshot.net);
  money(amount);
  money(previouslyRefunded);
  if (
    !snapshot.gross ||
    !amount ||
    snapshot.net + snapshot.commission !== snapshot.gross ||
    sumMoney([amount, previouslyRefunded]) > snapshot.gross
  )
    throw new Error("INVALID_REFUND");
  const cumulativeCommission = (gross: number) =>
    Number(
      (BigInt(snapshot.commission) * BigInt(gross) +
        BigInt(snapshot.gross) / 2n) /
        BigInt(snapshot.gross),
    );
  const commission =
    cumulativeCommission(previouslyRefunded + amount) -
    cumulativeCommission(previouslyRefunded);
  const lines: JournalLine[] = [
    { account: "provider_receivable", debit: 0, credit: amount },
    {
      account: "vendor_payable",
      vendorId: snapshot.id,
      debit: amount - commission,
      credit: 0,
    },
    {
      account: "venue_commission",
      vendorId: snapshot.id,
      debit: commission,
      credit: 0,
    },
  ];
  assertBalanced(lines);
  return Object.freeze(lines.map((line) => Object.freeze(line)));
}
