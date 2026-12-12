// Square Web Payments — staged replacement for Stripe card checkout.
// Secrets ONLY via Cloudflare env: SQUARE_ACCESS_TOKEN (secret),
// SQUARE_APPLICATION_ID + SQUARE_LOCATION_ID (public identifiers),
// SQUARE_ENV = "sandbox" | "production". No keys in code.
export function squareConfigured(env){
  return Boolean(env && env.SQUARE_ACCESS_TOKEN && env.SQUARE_APPLICATION_ID && env.SQUARE_LOCATION_ID);
}
export function squarePublicConfig(env){
  const sandbox = String(env?.SQUARE_ENV || "sandbox") !== "production";
  return {
    square_enabled: squareConfigured(env),
    square_application_id: env?.SQUARE_APPLICATION_ID || null,
    square_location_id: env?.SQUARE_LOCATION_ID || null,
    square_env: sandbox ? "sandbox" : "production",
  };
}
export async function squareCreatePayment(env, {sourceId, amountCents, idempotencyKey, note, buyerEmail}){
  const sandbox = String(env.SQUARE_ENV || "sandbox") !== "production";
  const base = sandbox ? "https://connect.squareupsandbox.com" : "https://connect.squareup.com";
  let res;
  try{
    res = await fetch(base + "/v2/payments", {
      method:"POST",
      headers:{
        "Authorization":"Bearer " + env.SQUARE_ACCESS_TOKEN,
        "Content-Type":"application/json",
        "Square-Version":"2025-01-23",
      },
      body: JSON.stringify({
        source_id: sourceId,
        idempotency_key: idempotencyKey,
        amount_money:{amount: amountCents, currency:"USD"},
        location_id: env.SQUARE_LOCATION_ID,
        autocomplete:true,
        note: (note || "Rare Candy Reserve order").slice(0,500),
        ...(buyerEmail ? {buyer_email_address: buyerEmail} : {}),
      }),
      signal: AbortSignal.timeout(15000),
    });
  }catch(e){ return {ok:false, error:"Couldn't reach Square — nothing was charged."}; }
  let data=null; try{ data=await res.json(); }catch{}
  if(!res.ok){
    const msg = data?.errors?.[0]?.detail || data?.errors?.[0]?.code || ("Square error " + res.status);
    return {ok:false, error:msg};
  }
  return {ok:true, payment:data.payment};
}
