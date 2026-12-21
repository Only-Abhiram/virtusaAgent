import type { Collection } from "mongodb";
import { getDb } from "../db/db";
import type { Session } from "./newSessionstate";

type EscalationRecord = {
  eventType: "ESCALATE";
  escalatedAt: Date;
  sessionId: string;
  customerId: string;
  response: {
    type: "ESCALATE";
    message: string;
    reason: string;
  };
  sessionState: Session;
};

export async function recordEscalation(
  session: Session,
  response: EscalationRecord["response"],
): Promise<void> {
  const database = await getDb();
  const collection: Collection<EscalationRecord> =
    database.collection("escalation_events");

  await collection.insertOne({
    eventType: "ESCALATE",
    escalatedAt: new Date(),
    sessionId: session.sessionId,
    customerId: session.customerId,
    response,
    sessionState: session,
  });
}
