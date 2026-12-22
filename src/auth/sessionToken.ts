import { createHmac, timingSafeEqual } from "node:crypto";

const tokenLifetimeMs = 30 * 60 * 1000;
const tokenIssuer = "loan-servicing-agent";

/** Load the configured HMAC secret or reject unsafe token configuration. */
function getTokenSecret(): string {
  const secret = process.env.SESSION_TOKEN_SECRET;
  if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error("SESSION_TOKEN_SECRET must contain at least 32 bytes.");
  }
  return secret;
}

/** Compute the default expiration timestamp for an issued session token. */
export function getSessionTokenExpiry(now = new Date()): Date {
  return new Date(now.getTime() + tokenLifetimeMs);
}

/** Create a signed, time-limited session token for the customer identifier. */
export function createSessionToken(
  customerId: string,
  expiresAt: Date,
): string {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    sub: customerId,
    exp: Math.floor(expiresAt.getTime() / 1000),
    iat: now,
    iss: tokenIssuer,
    version: 1,
  };

  if (payload.exp <= now) {
    throw new Error("Cannot issue an already-expired session token.");
  }

  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString(
    "base64url",
  );
  const signature = createHmac("sha256", getTokenSecret())
    .update(encodedPayload)
    .digest("base64url");

  return `${encodedPayload}.${signature}`;
}

/** Verify token signature and claims, returning its customer identifier. */
export function verifySessionToken(token: string): string | null {
  if (!token || token.length > 4096) return null;

  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;

  const [encodedPayload, encodedSignature] = parts;
  const expectedSignature = createHmac("sha256", getTokenSecret())
    .update(encodedPayload)
    .digest();
  const providedSignature = Buffer.from(encodedSignature, "base64url");

  if (
    providedSignature.length !== expectedSignature.length ||
    !timingSafeEqual(providedSignature, expectedSignature)
  ) {
    return null;
  }

  let payload: unknown;
  try {
    payload = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8"),
    );
  } catch {
    return null;
  }

  if (
    typeof payload !== "object" ||
    payload === null ||
    !("sub" in payload) ||
    typeof payload.sub !== "string" ||
    !("exp" in payload) ||
    typeof payload.exp !== "number" ||
    payload.exp <= Math.floor(Date.now() / 1000) ||
    !("iss" in payload) ||
    payload.iss !== tokenIssuer ||
    !("version" in payload) ||
    payload.version !== 1
  ) {
    return null;
  }

  return payload.sub;
}
