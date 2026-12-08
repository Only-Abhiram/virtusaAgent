import SessionManager from "./sessionManagement/sessionManager";
import MessageManager from "./messageManager/messageManager";
import { Session } from "./sessionManagement/types";
import Orchestrator from "./orchestrator/orchestrator";

export default async function handleChat(customerId: string, message: string, sessionId: string){

  //create the session manager object
  const sessionManager = new SessionManager();
  
  let session: Session | null | undefined;
  
  // 1. Find an active conversation
  if (sessionId) {
    session = await sessionManager.getActiveSession(customerId, sessionId);
  }

  // 2. If session not found then create a new session
  if(!session){
    session = await sessionManager.createSession(customerId);
  }

  // 3. Store the incoming message
  const messageManager = new MessageManager();
  
  await messageManager.save({
    sessionId: session.sessionId,
    role: "user",
    content: message
  });


  // 4. Pass the session to the next layer
  const response = await Orchestrator.process(
    customerId,
    session.sessionId,
    message
  );

  return {
    sessionId: session.sessionId,
    response
  };
}