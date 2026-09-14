# Pilot measurement definitions

The service date is a Dubai calendar day. Timestamps are stored in UTC. Empty samples display “No observations”; targets are never rendered as measured results.

- Paid orders: confirmed master orders paid during the selected day. Multi-vendor orders have more than one vendor order. Their share is multi-vendor count / paid count.
- Routing: vendor orders with a persisted kitchen ticket matching both venue and vendor / vendor orders from that day's paid masters. Pending routing lowers this ratio. A delivered message alone does not count as a ticket or acknowledgement.
- Scan to payment: median paid_at minus scanned_at. Rescanning during an existing session retains its original scan baseline.
- Acknowledgement: median accepted_at minus master paid_at, for observed acceptances. Outstanding NEW orders remain visible in the kitchen and service desk.
- Preparation: median ready_at minus preparing_at, falling back to accepted_at where no preparing timestamp exists. Ready to fulfillment uses fulfilled_at minus ready_at.
- Staff correction: distinct paid master orders with a destination correction or an order command performed with venue-wide correction authority. Multiple corrections to one order count once. Ordinary kitchen transitions do not count.
- Technical payment success: captures / (captures + verified failed attempts − classified issuer declines). Pending, uncertain/review and cancelled attempts are separately listed. Unknown historical failures remain in the denominator. Tap DECLINED is treated as issuer decline; this classification must be compared with actual sandbox/provider records before the live KPI is trusted. A user's retry is another attempt.
- Financial figures and vendor balances come from the ledger and its underlying transactions. Analytics cannot close a statement or clear a reconciliation exception.
- Uptime needs an external probe and an agreed service window. No local process-health check proves 99.5% availability.

The service-performance panel adds Dubai hourly order counts, top 20 products by quantity, gross item sales/AOV, kitchens per order, acceptance/rejection/cancellation counts, average preparation and late-preparation share. Vendor requests are scoped before aggregation, including lateral item expansion. Gross item sales exclude the venue service fee and are before refunds; the ledger report remains the source for net amounts. Sold-out events count explicit available-to-unavailable changes recorded after this instrumentation was installed; no historical events are inferred. Preparation lateness compares ready time with the final recorded kitchen estimate from payment time.

Independent measurement of queues or order-value uplift requires a real pilot baseline and service observations. Do not infer business success from fixture orders.
