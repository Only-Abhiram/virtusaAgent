import { getDb } from "../db/db";
import { withLoggedOperation } from "../logging";

export default class MessageManager {
  /** Persist one conversation message without exposing its contents in logs. */
  async save(message: { sessionId: string; role: string; content: string }) {
    await withLoggedOperation("persistence.message", "save", async () => {
      const db = await getDb();
      const messagesCollection = db.collection("messages");

      await messagesCollection.insertOne({
        sessionId: message.sessionId,
        role: message.role,
        content: message.content,
        createdAt: new Date(),
      });
    });
  }
}

export const messageManager = new MessageManager();