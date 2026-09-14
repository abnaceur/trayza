/** Research provenance stays in vendor records, not in customer dish copy. */
export function customerMenuDescription(value: string | null | undefined): string {
  if (!value) return "";
  if (/^(Reference price, not confirmed for ordering\.|Demo menu selection researched|Independent demo\. Menu source:)/i.test(value.trim())) return "";
  return value;
}
