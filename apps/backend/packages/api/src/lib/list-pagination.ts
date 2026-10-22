import { MedusaError } from "@medusajs/framework/utils";

export function listPagination(query: Record<string, unknown>) {
  function integer(value: unknown, fallback: number, max: number, min: number) {
    if (value === undefined) return fallback;
    if (typeof value !== "string" || !/^\d+$/.test(value))
      throw new MedusaError(MedusaError.Types.INVALID_DATA, "INVALID_PAGINATION");
    const n = Number(value);
    if (!Number.isSafeInteger(n) || n < min || n > max)
      throw new MedusaError(MedusaError.Types.INVALID_DATA, "INVALID_PAGINATION");
    return n;
  }
  const limit = integer(query.limit, 24, 100, 1);
  const offset = integer(query.offset, 0, 1000000, 0);
  const q = query.q === undefined ? "" : query.q;
  if (typeof q !== "string" || q.length > 200)
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "INVALID_SEARCH");
  return { limit, offset, q: q.trim() };
}

// Treat search text literally, including SQL wildcard characters.
export const searchPattern = (value: string) => `%${value.replace(/[\\%_]/g, "\\$&")}%`;
