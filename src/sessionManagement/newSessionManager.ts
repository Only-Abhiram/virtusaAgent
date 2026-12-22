
import { Collection } from "mongodb";
import { getDb } from "../db/db";
import { Session, SessionSchema } from "../sessionManagement/newSessionstate";
import crypto from "crypto";
import { withLoggedOperation } from "../logging";

export default class SessionManager {

  /** Resolve the MongoDB collection that stores conversation sessions. */
  private async getCollection(): Promise<Collection<Session>> {
    const db = await getDb();
    return db.collection<Session>("sessions");
  }

  /** Create and persist a session with its initial orchestration state. */
  async createSession(customerId: string): Promise<Session> {
    return withLoggedOperation("persistence.session", "create", async () => {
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
    });
  }

  /** Retrieve an unexpired active session for the given customer. */
  async getActiveSession(
    customerId: string,
    sessionId: string
  ): Promise<Session | null> {
    return withLoggedOperation("persistence.session", "lookup_active", async () => {
      const sessionCollection = await this.getCollection();

      return await sessionCollection.findOne({
        customerId,
        sessionId,
        status: "ACTIVE",
        expiresAt: { $gt: new Date() },
      });
    });
  }

  /** Persist updated orchestration state for an active session. */
  async updateSession(
    sessionId: string,
    updates: Partial<Session>
  ): Promise<void> {
    await withLoggedOperation("persistence.session", "update", async () => {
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
    });
  }

  /** Mark an active customer session as closed. */
  async closeSession(
    customerId: string,
    sessionId: string
  ): Promise<boolean> {
    return withLoggedOperation("persistence.session", "close", async () => {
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
    });
  }
}
