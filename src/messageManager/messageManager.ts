import { getDb } from "../db/db";

export default class MessageManager {

  async save(message: { sessionId: string; role: string; content: string }) {
    
    const db = getDb();

    //get sessions collection
    const messagesCollection = (await db).collection("messages");

    await messagesCollection.insertOne({
      sessionId: message.sessionId,
      role: message.role,
      content: message.content,
      createdAt: new Date()
    });
  }
}

export const messageManager = new MessageManager();