# ADR 0011 — guest documents, branding and language

Date: 2026-09-10. The pilot supports a venue merchant-of-record model. Payment receipts use the immutable captured supplier/settings snapshot; later configuration edits cannot rewrite them. Approved live venue simplified invoices require supplier identity/address/TRN and an explicit invoice-model approval. Mock and sandbox orders remain training receipts. Transactions over AED 10,000 stay receipts pending staff review rather than silently applying the simplified model to an unknown recipient. Credit documents come only from successful refund journals and include the original document reference and exact VAT reversal.

This is a technical document mode, not a legal compliance assertion. The venue must approve its supplier/agency structure and invoicing process with its adviser before launch. B2B/full recipient invoices and agency-specific vendor invoices are not silently inferred from a guest checkout.

Reference reviewed 2026-09-10: [FTA tax invoices](https://tax.gov.ae/Datafolder/Files/Pdf/2023/Knowledge%20Center%20Page/VAT11%20-%20Tax%20invoices%20En.pdf). The FTA guidance describes supplier identity, date, supply description and consideration/VAT information for simplified invoices. Current legal applicability remains an owner launch decision.

Public policy pages read only the active configuration's published text and business contact. Checkout retains the policy version and snapshot. Staff language preference persists across pages; customer ordering also preserves its language on payment/tracking recovery. Shared skip navigation targets each page's main landmark.

Guest accent colors must meet 4.5:1 contrast against white button text. Operational status colors remain fixed. Venue logos use the existing immutable image pipeline and venue-scoped asset ownership checks; the operator uploads into its first authorized kitchen asset library. Images are publicly displayed branding, not private vendor records. Replacing a logo creates a new asset and a versioned venue update.
