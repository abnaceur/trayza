# Vendor Guide

The development workflow is connected; real restaurant and payment onboarding are still required for launch. See [Vendor-to-customer workflow](vendor-customer-workflow.md) for the current portal links and rehearsal steps.

The native vendor portal now exposes **Food hall menu** and **Food hall orders**. Manage categories/items, availability, kitchen closure and fulfillment settings, then process paid customer orders through preparation and pickup. The advanced workspace below remains available for photos, modifiers and scheduling.

## Connected food menu workspace

Sign in at `/staff` and open `/menu-management`. Vendor administrators see their assigned kitchen; venue managers can select their kitchens. Create a bilingual category, then an item. Enter AED prices, VAT treatment, names/descriptions, modifiers, allergen/dietary labels and availability. Use the modifier minimum to require a choice. Upload a JPEG, PNG or WebP under 3 MiB; choose the crop focus before selecting the file. Save with a reason.

Use Service & availability for temporary closure, a timed pause, or a preparation estimate lasting one hour. Kitchen profile controls default prep time, logo, fulfillment modes, pickup instructions and weekly Dubai hours. Midnight closing is 00:00. Mark sold-out items available when service resumes. Financial/tax configuration needs the venue’s agreed policy before live use.

Use this food-specific workspace for the pilot. Native Mercur master products/offers belong to the foundation spike and do not automatically synchronize food-menu changes.

Kitchen profile also supports individual closed dates; these override weekly hours in Dubai time. Venue administrators control allowed VAT rates and whether prices include or exclude VAT. Menu edits must satisfy that policy. Changing the venue policy first checks existing active items and asks for incompatible items to be corrected.

## Daily settlement

Open `/settlements` with a vendor administrator account. Choose a Dubai service date to review your sales, confirmed refunds, commission, net amount and VAT metadata. Download the vendor CSV or your transaction rows. Other vendors' figures and the venue payment credentials are not returned. A refund or provider-fee adjustment appears on the day it is posted. The statement calculates the amount due; actual vendor payment follows the venue's agreed settlement process.

Use the kitchen ticket's “Request refund or cancellation” action to ask the venue manager for review. This does not move money or silently cancel an order. Rejection creates the same venue request automatically. A manager records the decision and processes any approved refund through Settlements.
