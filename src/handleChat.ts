import SessionManager from "./sessionManagement/newSessionManager";
import MessageManager from "./messageManager/messageManager";
import { Session } from "./sessionManagement/newSessionstate";
import Orchestrator from "./orchestrator/orchestrator";
import { OrchestratorResult } from "./orchestrator/state";
import { withLoggedOperation } from "./logging";

/** Resolve a chat session, save the turn, orchestrate it, and persist state. */
export default async function handleChat(customerId: string, message: string, sessionId: string) {
  return withLoggedOperation("chat.flow", "process", async () => {
    const sessionManager = new SessionManager();

    let session: Session | null | undefined;

    if (sessionId) {
      session = await sessionManager.getActiveSession(customerId, sessionId);
    }

    if (!session) {
      session = await sessionManager.createSession(customerId);
    }

    const messageManager = new MessageManager();

    await messageManager.save({
      sessionId: session.sessionId,
      role: "user",
      content: message,
    });

    const orchestrator = new Orchestrator();
    const response: OrchestratorResult = await orchestrator.execute(session, message);

    await sessionManager.updateSession(session.sessionId, response.updatedState);

    const { updatedState, ...publicResponse } = response;

    return {
      sessionId: session.sessionId,
      response: publicResponse,
    };
  });
}