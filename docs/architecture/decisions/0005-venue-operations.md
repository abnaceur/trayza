# ADR 0005 — Venue operations and printable QR lifecycle

Accepted 2026-09-09. Hall Operations owns venue profiles, seating zones, tables, QR generations, command replay records and operational audit entries. Hall Access remains the source of venue identity and permissions. New models are separate from native Mercur tables.

Venue mutations execute one PostgreSQL transaction inside a non-persisted Medusa workflow. The transaction serializes each venue, checks current staff permissions, checks the optimistic version, changes the record, appends an audit entry and retains the command result. Reusing the same actor/key/payload returns the previous result; a changed payload conflicts. This atomic command pattern follows ADR 0004's deliberate exception to compensating CRUD steps. Updating the venue display name touches the existing Hall Access venue record within the same local database transaction; native Mercur data is not edited by SQL.

QR tokens contain 256 random bits. They are public table locators, not staff credentials or order-tracking tokens. Only authorized table managers can list/download them. The database retains each generation; rotation revokes the prior generation and updates the table version. Inactive venues, zones and tables, expired codes and revoked codes fail resolution. Guests receive display labels, fulfillment choices and service status without internal identifiers. Opening hours are evaluated in Asia/Dubai. Empty hours mean continuously open until configured.

Tokens are persisted to permit repeatable printing. They are intentionally not password hashes: possession only identifies public seating, never proves payment, physical presence or entitlement to an existing order. Production request logs must omit QR path tokens. Scan counts measure successful resolution requests, not unique visitors; browser retries can increment them. Pilot scan-to-payment analytics must use guest sessions in Phase 6.

Printable cards are downloaded as self-contained HTML with embedded PNG QR images, quiet zones, English/Arabic table labels and the human-readable URL. They can be opened and printed to PDF without contacting an external image service. Inactive/expired codes are excluded. Physical device/printed-card scanning remains a venue rehearsal gate.

The public origin comes only from deployment configuration. Local cards use localhost and therefore require a reachable development origin before testing from a separate tablet. Production must use HTTPS. Guest resolution currently shares the broad local request limiter; trusted proxy identity and service-capacity tuning remain Phase 13 work.

Reviewed 2026-09-09: bundled Mercur 2.3.3 module/workflow/product/offer documentation, installed Next route-handler/client-component documentation, [node-qrcode official repository](https://github.com/soldair/node-qrcode). QR generation pins qrcode 1.5.4 (MIT), with @types/qrcode 1.5.6 (MIT).
