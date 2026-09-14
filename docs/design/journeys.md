# Pilot journey maps

Phase 2 design specification. References are interactive prototypes, not finished production workflows.

| Journey | Start → decision → outcome | Failure/recovery treatment |
|---|---|---|
| First scan | QR → confirm venue/table → browse kitchens | Revoked QR explains staff help; language never loses table |
| Multi-vendor discovery | Search/cuisine → kitchen → item → basket group | Closed/paused/sold-out stays explained; no hidden checkout surprise |
| Modifiers | Item detail → required group → extras/notes → add | Inline min/max error; preserve selection; focus first invalid group |
| Basket | Vendor groups → quantity/remove → common fulfillment → total | Distinct kitchen ETA warning; revalidate price/availability |
| Payment/recovery | Total/terms → provider → pending → verified result | Cancel/retry retains basket; ambiguous capture stays pending, never another charge blindly |
| Tracking | One number → separate kitchen progress → ready/delivered | Reconnect queries authoritative status; pickup point remains visible |
| Vendor menu creation | Category → bilingual copy/image/price → modifiers → preview/publish | Preserve draft/input errors; keep availability separate from deletion |
| Vendor opening | Service status → ETA/hours → pause with reason/time → resume | Clear paused banner and automatic resume countdown |
| Kitchen | New audible ticket → accept/reject reason → prepare → ready | Connectivity banner; pending command never pretends applied; reconcile on reconnect |
| Venue refund | Find order → select vendor/items → refund breakdown/reason → confirm | Show original provider, remaining refundable amount, pending/failure result |
| Provider setup | Select adapter/test mode → write-only secrets → validate → observed test → activate | Explicit gates; saved secrets never repopulate; failed gate explains next action |
| Reconciliation | Service day → collected/refunded/vendor/venue totals → underlying rows → close/export | Difference highlights unmatched rows; locking requires balanced statement |
| Pilot setup | Venue/vendors/tables/staff → payment/recovery checks → rehearsal → service window | Incomplete gates remain blockers with responsible owner and evidence link |

Cross-cutting: browser guest without account; true document lang/dir; logical focus and spacing; tablet kitchen actions ≥44px; operations use distinct states and wording in addition to color. UI keeps fulfillment separate from financial refund state. Signed tracking tokens and private APIs are subsequent implementation gates.
