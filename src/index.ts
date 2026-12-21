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

const PORT = process.env.PORT || 3000;

const app = express();
const publicDirectory = fileURLToPath(new URL("../public/", import.meta.url));

app.use(express.json());
app.use(express.static(publicDirectory));

const loginRequestSchema = z.object({
  cif: z.string().trim().min(1).max(64),
  email: z.string().trim().email().max(254),
});

app.post("/api/login", async (request, response) => {
  if (
    process.env.NODE_ENV === "production" ||
    process.env.DEMO_AUTH_ENABLED !== "true"
  ) {
    response.status(503).json({
      error: "Demo CIF/email login is disabled. Configure an approved identity provider.",
    });
    return;
  }

  const credentials = loginRequestSchema.safeParse(request.body);
  if (!credentials.success) {
    response.status(400).json({ error: "A valid CIF and email are required." });
    return;
  }

  try {
    const { cif, email } = credentials.data;
    if (!verifyCifAndEmail(cif, email)) {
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
  } catch (error) {
    console.error("Login failed:", error);
    response.status(500).json({ error: "Unable to complete login." });
  }
});

app.get("/api/health", (_request, response) => {
  response.json({ message: "Working fine!" });
});

app.use("/api", authenticateSessionToken);

app.get("/api/session", (request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response.json({ authenticated: true });
});

app.post("/api/logout", async (request, response) => {
  const customerId = request.authCustomerId;
  response.clearCookie("sessionToken", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api",
  });
  response.setHeader("Cache-Control", "no-store");

  if (!customerId) {
    response.status(401).json({ error: "Authentication is required." });
    return;
  }

  try {
    await revokeAuthCustomerSession(customerId);
    response.json({ authenticated: false });
  } catch (error) {
    console.error("Logout failed:", error);
    response.status(500).json({ error: "Unable to complete logout." });
  }
});

app.post("/api/chat", async (request, response) => {
  const body = request.body as { message?: unknown };
  if (typeof body.message !== "string" || !body.message.trim()) {
    response.status(400).json({ error: "Message is required." });
    return;
  }
  if (!request.customerCif) {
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
  } catch (error) {
    console.error("Chat request failed:", error);
    response.status(500).json({ error: "Unable to process chat request." });
  }
});

app.get("/chat", (_request, response) => {
  response.sendFile(
    fileURLToPath(new URL("../public/index.html", import.meta.url)),
  );
});

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});