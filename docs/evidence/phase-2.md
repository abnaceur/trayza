# Phase 2 evidence — 2026-09-09

Implemented a locally runnable Next.js design reference for eight guest/operational views, bilingual content, shared primitives/tokens, original fictional food imagery, journey maps and low-fidelity structures. No real provider, production kitchen command or persisted ledger is represented as implemented by the prototype.

Executed `npm run test:ui`: **12 tests passed in 34.1 seconds** with local Google Chrome. Coverage includes three-vendor basket/modifier validation/reload recovery/Arabic financial parity, disabled hosted checkout, independent tracking preview, all eight EN desktop and AR 320px layouts, no page overflow, axe WCAG A/AA tagged checks, KDS offline guards/vendor isolation, nonpersistent secret preview and keyboard dialog focus restoration. Initial failures exposed and corrected vendor mobile overflow, financial table scroll focus, and a shared label/option association bug. Locale formatting test was corrected to the platform's actual ar-AE number format; values remain equal.

Reference screenshots were captured at 1440 × 1000 and 320 × 850, with full-page output. Guest, kitchen and Arabic payment views were visually inspected. Screenshot capture is not a pixel-diff regression test. Browser automated checks are not full WCAG certification or native Arabic sign-off.

`npm run typecheck:customer` passes. Production build results are recorded in the roadmap after the final build. CI design job is authored; no remote run is claimed.

Limitations: prototype storage/state is local, sample CSV is not a payout instruction, provider credentials must not be entered, authorization/MFA remains Phase 3, actual QR/menu/cart APIs and operational flows remain dependent phases. The photo is fictional; approved item images and real venue branding are required before launch.
