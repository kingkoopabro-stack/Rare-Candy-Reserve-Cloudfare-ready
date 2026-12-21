# Preview-branch gate — how site changes ship from Dec 19, 2026

Standing workflow for this repo (Chris's tap, Dec 19, 2026):

1. Every site change is pushed to the **staging** branch first — never straight to main.
2. Cloudflare Pages builds a preview deployment from staging.
3. The Playwright test suites run against the preview build (desktop + phone).
4. Only after the suites pass AND Chris taps it does the change merge to **main** (production).

Why: too many changes were reported as fixed and then failed in real use.
Nothing reaches the live site unproven again.

Notes:
- Preview deployments share the production D1/R2 bindings unless preview-specific
  bindings are configured in the Cloudflare dashboard — so the gate protects
  code, not data. Read-only test suites only against preview for now.
- Baselines/screenshots for visual comparison live in the test pack, not this repo.
