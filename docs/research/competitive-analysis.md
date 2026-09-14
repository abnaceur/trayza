# Competitive analysis

Accessed 2026-09-09. These are public provider claims and interaction references, not independent performance measurements or tested integrations. Do not reuse claimed revenue uplift in our marketing without evidence.

| Reference | Relevant public capability/pattern | Pilot application |
|---|---|---|
| [Jamezz](https://jamezz.com/industries/food-halls) | Shared QR/cart/payment, routing to individual kitchens | Venue identity at entry; vendor grouping persists through receipt |
| [me&u](https://www.meandu.com/serve/multi-vendor) | Multi-vendor ordering/payment and kitchen operations | Show vendor estimates independently; measure acknowledgement |
| [Butlaroo](https://www.butlaroo.com/business-types/food-courts) | Combined basket, vendor revenue allocation and venue fee | Explain fee and settlement ownership; no unsupported payout promise |
| [Tabski](https://tabski.com/multi-vendor-ordering/) | Multi-vendor ordering, fulfillment and operational reporting | Table versus pickup clarity and actionable ready status |
| [qlub](https://qlub.io/sg/en) | Browser-based restaurant payments/digital menus | Minimize entry and payment friction; no account requirement |
| [Opaala](https://opaala.com/) | Hospitality ordering/service flow | Keep physical destination visible across the order journey |
| [Tipz](https://www.tipz.ae/) | Hospitality payments | Local hospitality context; our differentiator must be kitchen/ledger proof |

UAE differentiation hypothesis: a single table session with independently progressing kitchens and auditable vendor-level reconciliation. Validate the hypothesis in the pilot; these references do not establish market demand.

## Technical candidates

- [Mercur repository](https://github.com/mercurjs/mercur), accessed 2026-09-09: MIT core on Medusa, vendor/admin UI and marketplace modules. Enterprise scope includes advanced split payouts/KYC. npm registry returned 2.3.3; generated starter pins Medusa 2.20.1. Suitability remains conditional on our spike.
- [Medusa recipe](https://docs.medusajs.com/resources/recipes/marketplace), accessed 2026-09-09: vendor models/API authorization and custom workflow splitting. Direct Medusa is the first fallback; not automatically selected for installer friction.
- [Medusa repository](https://github.com/medusajs/medusa), accessed 2026-09-09: source/license reference.
- [Vendure guide](https://docs.vendure.io/current/core/how-to/multi-vendor-marketplaces), accessed 2026-09-09: marketplace customization reference; owner must accept applicable license before fallback adoption.
- [TastyIgniter](https://github.com/tastyigniter/TastyIgniter), accessed 2026-09-09: restaurant ordering reference, not selected for shared marketplace accounting.

## Risks

| Risk | Mitigation / release gate |
|---|---|
| Framework numeric major-unit amounts differ from contract minor-unit model | Explicit exact-decimal boundary mapping; integer ledger; never silently multiply binary floats |
| Generic fulfillment/cart completion assumes shipping or early order creation | Inspect actual workflow and prove confirmed-payment orchestration before go decision |
| Public payout claims do not establish UAE merchant approval | Separate venue settlement from provider-approved payouts; sandbox evidence and owner decision |
| Shared vendor catalog could weaken isolation | Test seller-scoped APIs and links, not only filtered frontend views |
| Kitchens lose Wi-Fi | Outbox plus database synchronization, conservative offline UX |
| Scope larger than QR menu | Track every requirement ID; do not call an attractive demo pilot-ready |

Payment implementation research refresh, 2026-09-09: Tap's [charge API](https://developers.tap.company/reference/charges) documents hosted checkout using `src_all`; [webhook verification](https://developers.tap.company/docs/webhook) documents the HMAC fields and AED two-decimal normalization; [refund API](https://developers.tap.company/reference/refunds) documents refund references/idempotency; [retrieve charge](https://developers.tap.company/reference/retrieve-a-charges) supports server-side confirmation after return. These are provider documentation claims, not successful sandbox evidence. No documentation sample key has been used as a project merchant credential.

Payment implementation cross-check, accessed 2026-09-09: [Tap Charges](https://developers.tap.company/reference/charges) documents hosted `src_all`/`src_card` checkout, wallet source IDs, merchant destinations and server-returned charge references. [Tap Webhook](https://developers.tap.company/docs/webhook) describes limited delivery retries and server notification after capture/failure, so the application also needs its own reconciliation polling. [Tap Refund](https://developers.tap.company/reference/refunds) is the reference for refund request/verification. These are provider documentation claims, not evidence that this venue's merchant account or sandbox credentials have been approved. No documentation sample credentials are used as merchant credentials.

Payment reliability cross-check (2026-09-09): Tap's [idempotency guidance](https://developers.tap.company/docs/idempotency) limits replay protection to 24 hours. The implementation stops blind resubmission after 23 hours. Its [list charges endpoint](https://developers.tap.company/reference/list-all-charges) supports a merchant filter and is used for credential connectivity checks. These are documented capabilities; real merchant sandbox verification remains pending.
