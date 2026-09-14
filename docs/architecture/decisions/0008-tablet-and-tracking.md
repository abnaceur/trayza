# ADR 0008 — Tablet recovery, runner claims and guest tracking

Status: implemented with local verification in Phase 8. Date: 2026-09-09.

The kitchen database is authoritative. The tablet polls paginated open tickets plus recent completions and resynchronizes on reconnect/visibility changes. New-ticket alerts require an explicit sound-enabling gesture. Device heartbeats are scoped to the authenticated kitchen and expose last-seen time to venue staff. Offline commands retain a UUID and expected version; they remain visibly pending until the server confirms them. Conflicts require review rather than silently overwriting another tablet's action. Session expiration removes sensitive cached views and requires staff sign-in.

Runner claim/deliver commands lock the master/vendor order and require a current permission. One actor owns a table-delivery claim. Only that actor, or a venue manager making an attributable correction, can complete or release it. A combined delivery claims an explicit set of ready vendor orders atomically; partially ready items can be delivered separately without marking other kitchens complete.

Guests track orders using random, short-lived scoped capabilities. Tokens are hashed in the database, passed in request bodies and URL fragments, and never embedded in analytics/logged query strings. A guest session can recover access to its own paid attempt. Public receipt views contain only that purchase and its tax/merchant snapshot. Browser notifications are opt-in and support live foreground updates; background SMS requires the configured approved notification provider.
