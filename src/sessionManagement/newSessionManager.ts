
import { Collection } from "mongodb";
import { getDb } from "../db/db";
import { Session, SessionSchema } from "../sessionManagement/newSessionstate";
import crypto from "crypto";

export default class SessionManager {

  // Get sessions collection
  private async getCollection(): Promise<Collection<Session>> {
    const db = await getDb();
    return db.collection<Session>("sessions");
  }

  // Create a new session with initial orchestrator state
  async createSession(customerId: string): Promise<Session> {
    try {
      const now = new Date();

      const session: Session = SessionSchema.parse({
        // Session metadata
        sessionId: crypto.randomUUID(),
        customerId,
        status: "ACTIVE",

        createdAt: now,
        updatedAt: now,
        expiresAt: new Date(now.getTime() + 30 * 60 * 1000),

        // Initial orchestrator state
        currentIntent: null,
        workflowStatus: "IDLE",
        currentStep: null,

        collectedInformation: {},
        missingInformation: [],
        toolResults: {},

        // Conversation history
        messages: [],
      });

      const sessionCollection = await this.getCollection();

      await sessionCollection.insertOne(session);

      return session;

    } catch (e) {
      console.error("Failed to create session:", e);
      throw e;
    }
  }

  // Retrieve an existing active session
  async getActiveSession(
    customerId: string,
    sessionId: string
  ): Promise<Session | null> {
    try {
      const sessionCollection = await this.getCollection();

      return await sessionCollection.findOne({
        customerId,
        sessionId,
        status: "ACTIVE",
        expiresAt: { $gt: new Date() },
      });

    } catch (e) {
      console.error("Failed to get active session:", e);
      throw e;
    }
  }

  // Update session and orchestrator state
  async updateSession(
    sessionId: string,
    updates: Partial<Session>
  ): Promise<void> {
    try {
      const sessionCollection = await this.getCollection();

      const { sessionId: _id, customerId: _customerId, createdAt: _createdAt, ...safeUpdates } = updates;

      await sessionCollection.updateOne(
        { sessionId, status: "ACTIVE" },
        {
          $set: {
            ...safeUpdates,
            updatedAt: new Date(),
          },
        }
      );

    } catch (e) {
      console.error("Failed to update session:", e);
      throw e;
    }
  }

  // Close a session
  async closeSession(
    customerId: string,
    sessionId: string
  ): Promise<boolean> {
    try {
      const sessionCollection = await this.getCollection();

      const result = await sessionCollection.updateOne(
        { customerId, sessionId, status: "ACTIVE" },
        {
          $set: {
            status: "CLOSED",
            updatedAt: new Date(),
          },
        }
      );

      return result.modifiedCount > 0;

    } catch (e) {
      console.error("Failed to close session:", e);
      throw e;
    }
  }
}
