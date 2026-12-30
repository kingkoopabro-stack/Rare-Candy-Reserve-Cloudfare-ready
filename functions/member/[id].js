// GET /member/:id — every member's own shareable page URL
// (rarecandyreserve.org/member/<id>).
//
// Why this file exists (Dec 30, 2026): the member page itself lives in
// the community app as the hash route #/member/<id> (community.html +
// assets/js/community.js, parseRoute). Nothing ever served the pretty
// path: there was no member.html, no _redirects rule and no function
// for /member/*, so a cold load of /member/<id> — typed, pasted,
// refreshed or shared — hit the Cloudflare Pages fallback, which
// serves the root index.html (the homepage) with HTTP 200. The
// profile only ever rendered when reached by in-app navigation from
// inside community.html, for guests and signed-in members alike
// (verified live Dec 30, 2026 ~1:29 AM ET, both signed out and signed
// in as the owner).
//
// This function makes the pretty URL a first-class route: it hands
// the browser straight to the canonical app URL for the same member.
// The app boot + router + the public GET /api/members/:id (which
// already serves guests, and already enforces the member's own
// age-gate settings server-side) do the rest, exactly as in-app
// navigation does today. A query string rides into the hash route
// (?preview=operator keeps working); /member/me resolves through the
// router as it does in-app; an unknown id lands on the member view's
// own "That member doesn't exist." state — never the homepage.
//
// 302, not 301: the pretty URL is the one members share, and a
// permanent cache would strand browsers if the target ever changes.
export async function onRequest({ request, params }) {
  const url = new URL(request.url);
  const id = String((params && params.id) || "").trim();
  if (!id) {
    return Response.redirect(url.origin + "/community#/members", 302);
  }
  const qs = url.search ? url.search.slice(1) : "";
  const target = url.origin + "/community#/member/" + encodeURIComponent(id) + (qs ? "?" + qs : "");
  return Response.redirect(target, 302);
}
