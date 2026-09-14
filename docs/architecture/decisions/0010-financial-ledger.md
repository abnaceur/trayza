# ADR 0010 — Balanced journals and daily vendor statements

2026-09-09. HallLedger is the authoritative accounting projection of confirmed Hall payments and refunds. Analytics is not the source of settlement balances.

Each capture, refund and provider-fee adjustment creates a unique immutable journal and immutable debit/credit entries. PostgreSQL enforces balance at transaction commit, as well as journal ownership and vendor scope. Capture/refund postings share their business transaction: failure to post a balanced journal rolls back the local order/refund effect, allowing idempotent recovery from provider evidence. Updates and deletes are rejected; corrections require compensating entries.

Capture credits vendor liabilities and venue commission/service fees against the provider receivable. Commission is the configured percentage plus fixed amount per vendor order, capped at that vendor's gross amount. Both the configuration and exact calculated amounts are frozen. Legacy training orders created before provider configuration use zero commission, rather than applying a later rule retrospectively.

Refunds reserve item amounts before submission. Confirmed refunds reverse the original commission proportionally using cumulative integer rounding; the last refund returns the exact remaining minor units. Item VAT metadata uses cumulative proportions of the original line tax, preserving different tax rates across lines. Venue service fee and its VAT have separate refund allocations. Refunds do not rewrite fulfilled kitchen status.

Actual provider fees remain unknown until supplied by verified integration or recorded from a provider statement. The pilot UI records cumulative captured/refunded/fee/net figures and an external statement reference with actor/reason. This is manual reconciliation evidence, not independent bank verification. Differences remain visible. Corrected cumulative fees create compensating journals. The snapshotted fee policy charges either the venue or proportionally allocated vendor liabilities; vendors can have a negative balance after a refund if nonreturned provider fees are contractually allocated to them.

Reports use ledger posting dates in Asia/Dubai. The original event timestamp is retained separately. A late refund or fee correction appears on its posting service day; a closed day is not rewritten. Closing a completed service day locks a statement snapshot and refuses unmatched provider figures, missing capture postings or unresolved older refunds. Internal zero balance does not substitute for missing external statement evidence.

Venue mode computes amounts owed; the application does not transfer vendor funds. Venue staff pay vendors through their approved banking/provider process outside this pilot's settlement statement function. Provider split activation remains separately gated.
