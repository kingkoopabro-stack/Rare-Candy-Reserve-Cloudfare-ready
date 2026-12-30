// GET /member — the bare collection path. There is no member #0;
// the useful destination is the members directory, which lives in
// the community app as #/members. Same cold-load fallback problem
// as /member/:id (Dec 30, 2026): without this function the bare
// path served the homepage. Send it to the directory instead.
export async function onRequest({ request }) {
  const url = new URL(request.url);
  return Response.redirect(url.origin + "/community#/members", 302);
}
