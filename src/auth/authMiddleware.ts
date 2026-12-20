import type { RequestHandler } from "express";
import { getActiveCifForCustomer } from "./auth";
import { verifySessionToken } from "./sessionToken";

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

export const authenticateSessionToken: RequestHandler = async (
  request,
  response,
  next,
) => {
  const token = getSessionTokenCookie(request.headers.cookie);
  if (!token) {
    response.status(401).json({ error: "Session token cookie is required." });
    return;
  }

  try {
    const customerId = verifySessionToken(token);
    if (!customerId) {
      response.status(401).json({ error: "Session token is invalid or expired." });
      return;
    }

    const cif = await getActiveCifForCustomer(customerId);
    if (!cif) {
      response.status(401).json({ error: "Session token is invalid or expired." });
      return;
    }

    request.authCustomerId = customerId;
    request.customerCif = cif;
    request.chatSessionId = request.get("X-Session-Id")?.trim() || undefined;
    next();
  } catch (error) {
    console.error("Session authentication failed:", error);
    response.status(500).json({ error: "Authentication service is unavailable." });
  }
};
