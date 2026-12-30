# Internal docs — not part of the website

Everything in this folder is internal working material for Rare Candy Reserve:
the HANDOFF log, the preview-gate workflow, Square checklists, an audit, and
the D1 migration .sql files Chris pastes into the Cloudflare console.

It lives under `functions/` on purpose: Cloudflare Pages does not serve files
under `functions/` as static site assets (verified by probe on this project,
Dec 29, 2026), so these files stay in the git repo without being deployed as
public web pages. They used to sit in the repo root, where Pages served them
to anyone — they showed up in the deployment's Assets list.

⚠️ Never put a `.js` file in this folder — any .js file under `functions/`
becomes a live API endpoint. Docs and .sql only.
