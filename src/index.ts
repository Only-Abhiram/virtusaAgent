import express from "express";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import "dotenv/config";
import handleChat from "./handleChat";
import {
  revokeAuthCustomerSession,
  storeAuthCustomerSession,
} from "./auth/auth";
import { verifyCifAndEmail } from "./auth/customerIdentity";
import { authenticateSessionToken } from "./auth/authMiddleware";
import {
  createSessionToken,
  getSessionTokenExpiry,
} from "./auth/sessionToken";
import { logEvent, safeErrorType } from "./logging";

const PORT = process.env.PORT || 3000;

const app = express();
const publicDirectory = fileURLToPath(new URL("../public/", import.meta.url));

app.use(express.json());
app.use(express.static(publicDirectory));

const loginRequestSchema = z.object({
  cif: z.string().trim().min(1).max(64),
  email: z.string().trim().email().max(254),
});

// Authenticate the demo login and issue a session cookie.
app.post("/api/login", async (request, response) => {
  const startedAt = Date.now();
  if (
    process.env.NODE_ENV === "production" ||
    process.env.DEMO_AUTH_ENABLED !== "true"
  ) {
    logEvent("warn", "http.request", {
      operation: "login",
      outcome: "disabled",
      durationMs: Date.now() - startedAt,
    });
    response.status(503).json({
      error: "Demo CIF/email login is disabled. Configure an approved identity provider.",
    });
    return;
  }

  const credentials = loginRequestSchema.safeParse(request.body);
  if (!credentials.success) {
    logEvent("warn", "http.request", {
      operation: "login",
      outcome: "invalid_input",
      durationMs: Date.now() - startedAt,
    });
    response.status(400).json({ error: "A valid CIF and email are required." });
    return;
  }

  try {
    const { cif, email } = credentials.data;
    if (!verifyCifAndEmail(cif, email)) {
      logEvent("warn", "http.request", {
        operation: "login",
        outcome: "rejected",
        durationMs: Date.now() - startedAt,
      });
      response.status(401).json({ error: "CIF or email is incorrect." });
      return;
    }

    const customerId = randomUUID();
    const expiresAt = getSessionTokenExpiry();
    const sessionToken = createSessionToken(customerId, expiresAt);
    await storeAuthCustomerSession(customerId, cif, expiresAt);

    response.cookie("sessionToken", sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      expires: expiresAt,
      path: "/api",
    });
    response.setHeader("Cache-Control", "no-store");
    response.json({
      authenticated: true,
      expiresAt: expiresAt.toISOString(),
    });
    logEvent("info", "http.request", {
      operation: "login",
      outcome: "success",
      durationMs: Date.now() - startedAt,
    });
  } catch (error) {
    logEvent("error", "http.request", {
      operation: "login",
      outcome: "failure",
      durationMs: Date.now() - startedAt,
      errorType: safeErrorType(error),
    });
    response.status(500).json({ error: "Unable to complete login." });
  }
});

// Return a lightweight liveness response for the service.
app.get("/api/health", (_request, response) => {
  response.json({ message: "Working fine!" });
});

app.use("/api", authenticateSessionToken);

// Confirm that the request passed session authentication.
app.get("/api/session", (request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response.json({ authenticated: true });
});

// Revoke the authenticated session and clear its cookie.
app.post("/api/logout", async (request, response) => {
  const startedAt = Date.now();
  const customerId = request.authCustomerId;
  response.clearCookie("sessionToken", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api",
  });
  response.setHeader("Cache-Control", "no-store");

  if (!customerId) {
    logEvent("warn", "http.request", {
      operation: "logout",
      outcome: "unauthenticated",
      durationMs: Date.now() - startedAt,
    });
    response.status(401).json({ error: "Authentication is required." });
    return;
  }

  try {
    await revokeAuthCustomerSession(customerId);
    response.json({ authenticated: false });
    logEvent("info", "http.request", {
      operation: "logout",
      outcome: "success",
      durationMs: Date.now() - startedAt,
    });
  } catch (error) {
    logEvent("error", "http.request", {
      operation: "logout",
      outcome: "failure",
      durationMs: Date.now() - startedAt,
      errorType: safeErrorType(error),
    });
    response.status(500).json({ error: "Unable to complete logout." });
  }
});

// Validate and dispatch without logging the message or session ID.
app.post("/api/chat", async (request, response) => {
  const startedAt = Date.now();
  const body = request.body as { message?: unknown };
  if (typeof body.message !== "string" || !body.message.trim()) {
    logEvent("warn", "http.request", {
      operation: "chat",
      outcome: "invalid_input",
      durationMs: Date.now() - startedAt,
    });
    response.status(400).json({ error: "Message is required." });
    return;
  }
  if (!request.customerCif) {
    logEvent("warn", "http.request", {
      operation: "chat",
      outcome: "unauthenticated",
      durationMs: Date.now() - startedAt,
    });
    response.status(401).json({ error: "Authentication is required." });
    return;
  }

  try {
    const result = await handleChat(
      request.customerCif,
      body.message,
      request.chatSessionId ?? "",
    );

    response.setHeader("X-Session-Id", result.sessionId);
    response.json(result);
    logEvent("info", "http.request", {
      operation: "chat",
      outcome: "success",
      durationMs: Date.now() - startedAt,
    });
  } catch (error) {
    logEvent("error", "http.request", {
      operation: "chat",
      outcome: "failure",
      durationMs: Date.now() - startedAt,
      errorType: safeErrorType(error),
    });
    response.status(500).json({ error: "Unable to process chat request." });
  }
});

// Serve the chat client page.
app.get("/chat", (_request, response) => {
  response.sendFile(
    fileURLToPath(new URL("../public/index.html", import.meta.url)),
  );
});

// Report that the HTTP server is accepting requests.
app.listen(PORT, () => {
  logEvent("info", "http.server", {
    operation: "listen",
    outcome: "ready",
    port: PORT,
  });
});