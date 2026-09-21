/**
 * Signs the ES256 JWT Apple requires as bearer auth on every APNs HTTP/2
 * request, from a token-signing (.p8) key. No JWT library needed — Deno's
 * Web Crypto API signs ECDSA/P-256 directly in the raw (r||s) format a JWT's
 * signature segment expects, so this is just base64url encoding plus one
 * `crypto.subtle.sign` call.
 */

function base64url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64urlFromString(value: string): string {
  return base64url(new TextEncoder().encode(value));
}

/** Apple's .p8 key is PKCS8 PEM — strip the header/footer and decode the body. */
function pemToPkcs8(pem: string): ArrayBuffer {
  const b64 = pem
    .replace(/-----BEGIN PRIVATE KEY-----/, "")
    .replace(/-----END PRIVATE KEY-----/, "")
    .replace(/\s+/g, "");
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

export interface ApnsJwt {
  token: string;
  /** Unix seconds this token was minted at — callers cache and reuse for ~50 min. */
  issuedAt: number;
}

/** One ES256-signed `{iss, iat}` JWT, valid for an hour per Apple's rules. */
export async function signApnsJwt(opts: {
  key: string;
  keyId: string;
  teamId: string;
}): Promise<ApnsJwt> {
  const issuedAt = Math.floor(Date.now() / 1000);
  const header = { alg: "ES256", kid: opts.keyId };
  const payload = { iss: opts.teamId, iat: issuedAt };
  const signingInput = `${base64urlFromString(JSON.stringify(header))}.${base64urlFromString(
    JSON.stringify(payload),
  )}`;

  const cryptoKey = await crypto.subtle.importKey(
    "pkcs8",
    pemToPkcs8(opts.key),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    cryptoKey,
    new TextEncoder().encode(signingInput),
  );

  return { token: `${signingInput}.${base64url(new Uint8Array(signature))}`, issuedAt };
}
