// POST /api/square-pay — charge a Web Payments SDK card token.
// Body: {sourceId, amountCents, items, coupon, note, buyerEmail, idempotencyKey}
// TODO before live: recompute amountCents server-side from a server
// catalog (client total is tamperable, same as current PayPal form).
import { json } from "./_lib.js";
import { squareConfigured, squareCreatePayment } from "./_square.js";

export async function onRequestPost({request, env}){
  if(!squareConfigured(env)) return json({ok:false,error:"Square checkout isn't switched on yet — nothing was charged."},503);
  let b; try{ b=await request.json(); }catch{ return json({ok:false,error:"Bad request."},400); }
  const amountCents = Math.round(Number(b.amountCents)||0);
  if(!b.sourceId || amountCents < 100 || amountCents > 10000000)
    return json({ok:false,error:"Invalid payment amount."},400);
  const idem = String(b.idempotencyKey || crypto.randomUUID()).slice(0,45);
  const items = Array.isArray(b.items) ? b.items.slice(0,50).map(i=>`${i.id} x${i.qty}`).join(", ") : "";
  const note = `RCR cart: ${items}${b.coupon?" coupon "+b.coupon:""}${b.note?" — "+String(b.note).slice(0,120):""}`;
  const r = await squareCreatePayment(env,{sourceId:b.sourceId,amountCents,idempotencyKey:idem,note,buyerEmail:b.buyerEmail});
  if(!r.ok) return json({ok:false,error:r.error},402);
  return json({ok:true,payment_id:r.payment.id,status:r.payment.status,receipt_url:r.payment.receipt_url||null});
}
