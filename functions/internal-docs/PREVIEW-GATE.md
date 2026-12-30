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

## Internal docs (Dec 29, 2026)

HANDOFF.md (this workflow's log), this file, the Square checklists, the audit
and every D1 migration .sql live in `functions/internal-docs/` — NOT the repo
root. Pages deploys the repo root as the public site, so root files were
publicly reachable (they showed in the deployment's Assets list); files under
`functions/` are not served as static assets (probed and verified on this
project, Dec 29, 2026), so the docs stay in git but off the site. When Chris
runs a migration, the path to paste from is
`functions/internal-docs/<filename>.sql` — filenames are unchanged.
