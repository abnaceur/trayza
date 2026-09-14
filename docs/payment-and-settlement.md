# Payment And Settlement

Status: implementation plan, evidence pending.

Default candidate: venue merchant receives hosted checkout funds; platform posts vendor liabilities and venue fees. Tap candidate pending sandbox validation. No automatic payouts or live activation before provider approval. Secrets versioned/write-only/encrypted. Ledger append-only. Capture/refund/provider references unique. Reconciliation and rounding evidence pending Phase 10.

The Phase 7 confirmation workflow accepts only an internal payment-attempt ID and retrieves provider evidence. It checks amount, AED and external/attempt references, then atomically commits the captured attempt and Hall master/vendor orders. An unresolved payment locks its cart; only verified terminal non-capture unlocks it, invalidating old consent. Provider timeouts remain pending. A mismatch remains operator-review work and never becomes a successful order. The current mock transaction workflow refuses production and requires explicit local enablement outside tests. It is not evidence of Tap sandbox connectivity.

## Configuring checkout

Open `/payments` as a venue administrator (or MFA-verified platform administrator). Enter the current password and a reason for each configuration action. Save a version, validate connectivity, then activate it. Tap secret values are write-only; deployment references must use `HALL_TAP_SECRET_*`. `HALL_PAYMENT_ENCRYPTION_KEY` is a separate 32-byte hexadecimal encryption key. Production requires HTTPS `HALL_WEB_ORIGIN` and `HALL_PUBLIC_API_ORIGIN`.

Mock checkout is available only in automated tests or with explicit `HALL_ENABLE_MOCK=true` outside production. The local training environment enables it; production rejects it even if the flag is present. Demo screens state that no money is charged. Wallet availability comes from the approved merchant configuration and guest device, not a promise made by the application.

Active service fees and bilingual policy versions enter the guest quote before consent. Changing payment configuration invalidates the previous quote. The payment attempt freezes vendor amounts, terms, fee configuration and merchant identity for later reporting. The fee row shows its VAT-inclusive total separately from item VAT.

Refunds use `/hall/operations/refunds`: select item amounts and an optional venue fee amount. Requests are authorized, idempotent and reserved against all non-failed refunds. A provider timeout means pending investigation, not a failed refund. The periodic recovery worker rechecks pending transactions and signed-webhook events. See [ADR 0009](architecture/decisions/0009-payment-configuration.md) for retry and credential history rules.

Outstanding release gates: real Tap sandbox charge/refund/webhook rehearsal; approved live merchant structure; verified split destinations if enabled later; live notifications; ledger/settlement implementation and external statement comparison.

## Ledger and daily reports

`/settlements` provides daily vendor sales, confirmed refunds, commission, net balance, item VAT metadata and transaction exports. Venue administrators also see provider receivables, venue fees, known provider expenses, internal ledger difference and missing/mismatched provider statements. Vendor administrators receive only their own financial rows and portions of master orders.

Use **Refund items** to select specific item amounts or every remaining item/service fee. Pending refunds reduce the available refund amount immediately; they do not reduce confirmed balances until provider success. Use **Record provider statement** to enter the cumulative charge figures and the provider report reference. The page distinguishes this recorded evidence from a bank transfer. Corrections are appended and fee differences create compensating entries.

Close a service day only after midnight Dubai time and after reconciliation checks pass. A locked snapshot remains unchanged; subsequent refunds and provider-fee corrections appear in the day they are posted. CSV downloads escape formula-like text. Full details: [ADR 0010](architecture/decisions/0010-financial-ledger.md).

Deployment upgrade step: run `node scripts/backend.mjs ledger` after migrations to recover any older confirmed orders missing ledger entries. The periodic ledger recovery worker also performs this idempotently. Backfill posts to the current posting day while retaining original capture timestamps; do not infer the posting date from the original order date.

## Customer documents

The tracking receipt uses captured supplier identity and tax/fee amounts, including service-fee VAT. Confirmed refunds expose compensating credit records with their original document reference and VAT reversal. The venue can configure an approved simplified tax-invoice mode; sandbox/mock orders remain receipts and larger transactions require staff review. See ADR 0011 for the explicit limits and required owner tax-model decision. Policy links now open the administrator's published terms/refund/privacy text, and checkout retains the accepted version.
