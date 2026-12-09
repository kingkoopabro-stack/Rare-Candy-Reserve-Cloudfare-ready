// Web Push sender for Cloudflare Pages Functions — no dependencies.
// Implements RFC 8291 (aes128gcm payload encryption) + RFC 8292 (VAPID)
// with WebCrypto only, so it runs in Workers and in Node 20+ for tests.
//
// Env secrets required (Cloudflare Pages → Settings → Variables, encrypted):
//   VAPID_PUBLIC_KEY       base64url raw uncompressed P-256 public key (65 bytes)
//   VAPID_PRIVATE_KEY_JWK  JSON JWK of the matching private key (kty EC, crv P-256)
//   VAPID_SUBJECT          e.g. "mailto:kingkoopabro@gmail.com"
// Generate the pair once with tools/alerts/generate-vapid.mjs (kept OUT of
// the site repo) and paste values straight into Cloudflare — never into chat,
// git, or any file in this repo.

const enc = new TextEncoder();

export function b64urlToBytes(s) {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const b64 = (s + pad).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export function bytesToB64url(bytes) {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function hkdfExpand(prkBytes, info, length) {
  // HKDF-Expand only (RFC 5869): deriveBits would Extract first, which is
  // NOT what RFC 8291 wants — so expand manually with HMAC.
  const hmacKey = await crypto.subtle.importKey(
    "raw", prkBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const out = new Uint8Array(length);
  let t = new Uint8Array(0);
  let offset = 0;
  for (let counter = 1; offset < length; counter++) {
    const data = new Uint8Array(t.length + info.length + 1);
    data.set(t, 0);
    data.set(info, t.length);
    data[data.length - 1] = counter;
    t = new Uint8Array(await crypto.subtle.sign("HMAC", hmacKey, data));
    const take = Math.min(t.length, length - offset);
    out.set(t.subarray(0, take), offset);
    offset += take;
  }
  return out;
}

async function hkdfExtract(saltBytes, ikmBytes) {
  const hmacKey = await crypto.subtle.importKey(
    "raw", saltBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", hmacKey, ikmBytes));
}

function concatBytes(...parts) {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) { out.set(p, offset); offset += p.length; }
  return out;
}

// Encrypt one payload for one subscription (RFC 8291, aes128gcm).
// subscription: { endpoint, keys: { p256dh, auth } } (base64url strings)
// Returns the full request body bytes (header + ciphertext).
export async function encryptPushPayload(subscription, payloadText) {
  const uaPublic = b64urlToBytes(subscription.keys.p256dh);
  const authSecret = b64urlToBytes(subscription.keys.auth);
  if (uaPublic.length !== 65 || uaPublic[0] !== 0x04) throw new Error("bad p256dh key");
  if (authSecret.length < 16) throw new Error("bad auth secret");

  const asKeys = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"],
  );
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", asKeys.publicKey));
  const uaKey = await crypto.subtle.importKey(
    "raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, [],
  );
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits(
    { name: "ECDH", public: uaKey }, asKeys.privateKey, 256,
  ));

  const prkKey = await hkdfExtract(authSecret, ecdhSecret);
  const keyInfo = concatBytes(enc.encode("WebPush: info"), new Uint8Array([0]), uaPublic, asPublic);
  const ikm = await hkdfExpand(prkKey, keyInfo, 32);

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hkdfExtract(salt, ikm);
  const cek = await hkdfExpand(prk, concatBytes(enc.encode("Content-Encoding: aes128gcm"), new Uint8Array([0])), 16);
  const nonce = await hkdfExpand(prk, concatBytes(enc.encode("Content-Encoding: nonce"), new Uint8Array([0])), 12);

  // Plaintext record: payload + 0x02 final-record delimiter (no extra padding).
  const plaintext = concatBytes(enc.encode(payloadText), new Uint8Array([0x02]));
  const aesKey = await crypto.subtle.importKey("raw", cek, { name: "AES-GCM" }, false, ["encrypt"]);
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: nonce, tagLength: 128 }, aesKey, plaintext,
  ));

  const rs = new Uint8Array(4);
  new DataView(rs.buffer).setUint32(0, 4096, false);
  const header = concatBytes(salt, rs, new Uint8Array([asPublic.length]), asPublic);
  return concatBytes(header, ciphertext);
}

async function vapidJwt(endpoint, env) {
  const aud = new URL(endpoint).origin;
  const header = bytesToB64url(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = bytesToB64url(enc.encode(JSON.stringify({
    aud,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: env.VAPID_SUBJECT || "mailto:kingkoopabro@gmail.com",
  })));
  const signingInput = `${header}.${claims}`;
  const jwk = JSON.parse(env.VAPID_PRIVATE_KEY_JWK);
  const key = await crypto.subtle.importKey(
    "jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"],
  );
  const sig = new Uint8Array(await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" }, key, enc.encode(signingInput),
  ));
  return `${signingInput}.${bytesToB64url(sig)}`;
}

// Send one push. Returns { ok, status, gone } — gone=true on 404/410 means
// the subscription is dead and the caller should delete it from D1.
export async function sendWebPush(subscription, payload, env) {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY_JWK) {
    return { ok: false, status: 0, gone: false, error: "vapid_not_configured" };
  }
  const body = await encryptPushPayload(subscription, JSON.stringify(payload));
  const jwt = await vapidJwt(subscription.endpoint, env);
  const res = await fetch(subscription.endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/octet-stream",
      "content-encoding": "aes128gcm",
      "content-length": String(body.length),
      ttl: "86400",
      urgency: "high",
      authorization: `vapid t=${jwt}, k=${env.VAPID_PUBLIC_KEY}`,
    },
    body,
  });
  return {
    ok: res.status >= 200 && res.status < 300,
    status: res.status,
    gone: res.status === 404 || res.status === 410,
  };
}
