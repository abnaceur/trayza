# Kitchen Guide

Status: implementation plan, evidence pending.

Implementation pending. Required workflows: sign in to assigned kitchen; enable sound; accept/reject tickets; prepare/ready; inspect table/modifiers/notes; pause/sold-out; reconnect and synchronize; escalate late/offline issues. Cached tickets are not proof of successful offline transitions.

Kitchen routing is durable: a successful payment creates one scoped ticket per vendor through a PostgreSQL outbox. A temporary delivery failure retries and eventually appears as an operator exception. Ticket states are validated by the server. Acceptance, preparation, ready and completion are separate actions; table delivery requires runner claiming. Rejection records a refund request for venue review; it does not itself refund payment. Connected tablet controls are the next implementation phase.

Open `/kitchen` after staff sign-in. Choose the assigned kitchen, enable the order sound with one tap, and optionally enter full screen. Accept each new ticket, start preparation, then mark it ready. Confirm collection only for counter-pickup orders. Use the time adjustment, sold-out selection or 15-minute ordering pause when needed. A rejection asks for a reason and creates a venue refund request. It does not send money back automatically.

If connectivity drops, the last confirmed tickets remain visible. A saved action displays as pending until the server confirms it. Do not treat a pending action as accepted. On a conflict, discard it, inspect the current ticket and make a new deliberate action. Reopening while completely offline shows a reconnect screen. Staff sessions that lose authorization clear ticket content. Optional printing uses the browser print dialog for one selected ticket; printer hardware setup remains venue-specific.

“Test tablet notification” records a test event for the current kitchen. Within the next heartbeat, the tablet shows a confirmation banner and plays a tone if sound was enabled by a tap. The test does not create a customer order. Timing thresholds come from the venue's service settings. Offline queued review requests retain their command key so reconnecting does not duplicate the request.
