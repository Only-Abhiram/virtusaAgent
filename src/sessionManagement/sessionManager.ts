import { Collection } from "mongodb";
import { getDb } from "../db/db";
import { Session, SessionSchema } from "../sessionManagement/types"
import crypto from "crypto";

export default class SessionManager {
  
  //function to get the sessions collection
  private async getCollection(): Promise<Collection<Session>> {
    const db = await getDb();
    return db.collection<Session>("sessions");
  }

  async createSession(customerId: string) {
    //create a new session
    const session: Session = SessionSchema.parse({
      sessionId: crypto.randomUUID(),
      customerId,
      status: "ACTIVE",
      workflowStatus: "IDLE",
      createdAt: new Date(),
      updatedAt: new Date(),
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    });

    //get the sessions collection
    const sessionCollection = await this.getCollection();

    await sessionCollection.insertOne(session);
    return session;
  }
  catch(e: any) {
    console.log("failed to create the session\n" + e);
  }



  async getActiveSession(customerId: string, sessionId: string) {
    try {

      //get the sessions collection
      const sessionCollection = await this.getCollection();

      //find and return the active session or else NULL
      return await sessionCollection.findOne({
        customerId,
        sessionId,
        status: "ACTIVE",
        expiresAt: { $gt: new Date() },
      });
    }
    catch (e) {
      console.log("Failed to get the Active Session\n" + e);
    }
  }
}