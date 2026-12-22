import type { RequestHandler } from "express";
import { getActiveCifForCustomer } from "./auth";
import { verifySessionToken } from "./sessionToken";
import { logEvent, safeErrorType } from "../logging";

/** Extract one unambiguous session token cookie without exposing its value. */
function getSessionTokenCookie(cookieHeader: string | undefined): string | null {
  if (!cookieHeader) return null;

  let token: string | null = null;
  for (const cookie of cookieHeader.split(";")) {
    const separator = cookie.indexOf("=");
    if (separator < 0 || cookie.slice(0, separator).trim() !== "sessionToken") {
      continue;
    }

    if (token !== null) return null;
    token = cookie.slice(separator + 1).trim();
  }

  return token;
}

declare global {
  namespace Express {
    interface Request {
      authCustomerId?: string;
      customerCif?: string;
      chatSessionId?: string;
    }
  }
}

/** Authenticate API requests and attach the verified customer identity. */
export const authenticateSessionToken: RequestHandler = async (
  request,
  response,
  next,
) => {
  const startedAt = Date.now();
  const token = getSessionTokenCookie(request.headers.cookie);
  if (!token) {
    logEvent("warn", "auth.session", {
      operation: "authenticate",
      outcome: "missing_cookie",
      durationMs: Date.now() - startedAt,
    });
    response.status(401).json({ error: "Session token cookie is required." });
    return;
  }

  try {
    const customerId = verifySessionToken(token);
    if (!customerId) {
      logEvent("warn", "auth.session", {
        operation: "authenticate",
        outcome: "invalid_token",
        durationMs: Date.now() - startedAt,
      });
      response.status(401).json({ error: "Session token is invalid or expired." });
      return;
    }

    const cif = await getActiveCifForCustomer(customerId);
    if (!cif) {
      logEvent("warn", "auth.session", {
        operation: "authenticate",
        outcome: "inactive_session",
        durationMs: Date.now() - startedAt,
      });
      response.status(401).json({ error: "Session token is invalid or expired." });
      return;
    }

    request.authCustomerId = customerId;
    request.customerCif = cif;
    request.chatSessionId = request.get("X-Session-Id")?.trim() || undefined;
    next();
    logEvent("info", "auth.session", {
      operation: "authenticate",
      outcome: "success",
      durationMs: Date.now() - startedAt,
    });
  } catch (error) {
    logEvent("error", "auth.session", {
      operation: "authenticate",
      outcome: "failure",
      durationMs: Date.now() - startedAt,
      errorType: safeErrorType(error),
    });
    response.status(500).json({ error: "Authentication service is unavailable." });
  }
};
