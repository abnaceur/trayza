# ADR 0002 — UAE hosted payment candidate

Date/access date: 2026-09-09. Status: candidate; no sandbox or live account connected.

Choose Tap as the first adapter candidate, with venue as recipient merchant and internal vendor settlement statements. [Tap charge API](https://developers.tap.company/reference/create-a-charge) and [webhook verification](https://developers.tap.company/docs/webhook) document the necessary API surface. [Tap marketplace](https://www.tap.company/en-hk/products/marketplaces) describes marketplace capabilities. Availability for this merchant, wallets, fees, onboarding and settlement timing remain provider-confirmation tasks.

Alternatives reviewed: [PayTabs split payout](https://docs.paytabs.com/manuals/PT-API-Endpoints/Deposit-and-Payouts/Split-Payouts/Split-Payouts-Landing/) and [Network International](https://www.network.ae/en). Split payouts require onboarding and approval; no automatic activation based solely on API configuration.

Implement deterministic mock, stable capability-aware adapter and test/live versioned admin configuration. Verify callbacks server-side; redirects are untrusted. Retain historical adapter/config references for refunds. No startup-account custody. Activation requires merchant identity, approved settlement/invoice model and observed sandbox payment/refund/webhook evidence.

[FTA invoice guidance](https://tax.gov.ae/en/content/tax.invoices.aspx) reviewed as technical-policy reference, not a legal determination. The supplied [CBUAE rulebook link](https://rulebook.centralbank.ae/en/rulebook/retail-payment-services-and-card-schemes-regulation) could not be retrieved during this pass; current regulatory/legal review remains unresolved and must not be claimed complete.
