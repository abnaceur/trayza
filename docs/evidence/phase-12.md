# Phase 12 — locally verified

Implemented persistent operational language preference, shared keyboard skip navigation, contrast-checked venue branding/logo upload, active public policies and snapshot-based customer receipts/credit records. Invoice mode is explicitly gated; no test order is presented as a live tax invoice.

Executed evidence:

- Ten operations/venue/payment HTTP tests passed (105.278 s), including document-mode bounds, contrast validation and public configuration boundary.
- Connected operator accessibility matrix passed (31.8 s): Arabic preference across six applications, 320px reflow, WCAG-tagged axe checks, keyboard skip/focus and published policy page. Replaced an unsuitable network-idle wait with the actual successful application response after the first run timed out; this was a test readiness issue.
- Manually inspected generated 320px Arabic venue screenshot. Also reviewed the payment screenshot and corrected a premature empty-venue request.

Screenshots are under `docs/design/screenshots/review-*-ar-320.png`. Production credentials, actual branding/menu translations and physical tablet/assistive-technology review remain deployment rehearsal inputs.

- Twelve design/browser tests passed (37.6 s). The full staff run initially reported 12 passing and three failures: the access test had not allowed the new language preference, and image uploads restarted the development API. Corrected the expectation to allow only the language key and moved runtime assets to the watcher-excluded private directory. All six affected access/branding/guest scenarios then passed (43.4 s).
- Final connected accessibility matrix passed (27.9 s), including no payment application error banner. The assertion scopes to main content because Next exposes its own empty route-announcer alert.
- Backend production build passed (19.44 s); domain and both application type checks passed. Customer production build passed after the final payment form fix.

No claim of complete manual WCAG conformance or production tax approval: physical tablet and assistive-technology rehearsal, actual translations and merchant configuration remain launch gates.
