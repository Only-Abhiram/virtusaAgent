import SessionManager from "./sessionManagement/newSessionManager";
import MessageManager from "./messageManager/messageManager";
import { Session } from "./sessionManagement/newSessionstate";
import Orchestrator from "./orchestrator/orchestrator";
import { OrchestratorResult } from "./orchestrator/state";

export default async function handleChat(customerId: string, message: string, sessionId: string) {

  //create the session manager object
  const sessionManager = new SessionManager();

  let session: Session | null | undefined;

  // 1. Find an active conversation
  if (sessionId) {
    session = await sessionManager.getActiveSession(customerId, sessionId);
  }

  // 2. If session not found then create a new session
  if (!session) {
    session = await sessionManager.createSession(customerId);
  }

  // 3. Store the incoming message
  const messageManager = new MessageManager();

  await messageManager.save({
    sessionId: session.sessionId,
    role: "user",
    content: message
  });

  //Create the obj of the orchestrator & Pass the session to the next layer
  const orchestrator = new Orchestrator();
  
  const response: OrchestratorResult = await orchestrator.execute(session, message);

  //1. update the session
  sessionManager.updateSession(session.sessionId, response.updatedState);

  // 2. Strip out updatedState using rest destructuring
  const { updatedState, ...publicResponse } = response;

  // 3. Return only sessionId + type, message, (and reason if ESCALATE)
  return {
    sessionId: session.sessionId,
    response: publicResponse,
  };
}