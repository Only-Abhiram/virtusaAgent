
import { Session } from "../sessionManagement/newSessionstate";
import { OrchestratorResult } from "./state";
import { createOrchestratorTools, systemPrompt } from "./orchestratorTools";
import { getDirectLoanAccountResponse } from "../agents/loanAccountExplainerAgent";
import { getAgent } from "../llms/modelSelector";
import { AgentOutput } from "./agentOutputSchema";
import { recordEscalation } from "../sessionManagement/escalationManager";
import { getLoanAccountFollowUpQuestion } from "./loanAccountFollowUp";
import { logEvent, withLoggedOperation } from "../logging";

export default class Orchestrator {
    /** Route a conversation turn and persist the resulting orchestration state. */
    async execute(
        session: Session,
        message: string
    ): Promise<OrchestratorResult> {
      return withLoggedOperation("orchestration.turn", "execute", async () => {
        // 1. Add the incoming user message
        session.messages.push({
            role: "user",
            content: message,
            timestamp: new Date()
        });

        const directQuestion =
            getLoanAccountFollowUpQuestion(session.messages.slice(0, -1), message) ??
            message;
        const directAccountResponse = await getDirectLoanAccountResponse(
            directQuestion,
            session.customerId,
        );
        if (directAccountResponse) {
            logEvent("info", "orchestration.route", {
                operation: "loan_account",
                outcome: "direct_response",
            });
            session.messages.push({
                role: "assistant",
                content: directAccountResponse.message,
                timestamp: new Date(),
            });
            session.currentIntent = directAccountResponse.intent;
            session.currentStep = null;
            session.missingInformation = [];
            session.workflowStatus = "COMPLETED";
            session.updatedAt = new Date();

            return {
                type: "FINAL_RESPONSE",
                message: directAccountResponse.message,
                updatedState: session,
            };
        }

        // 2. Prepare context for the agent along with the System Prompt
        const contextualSystemPrompt = `${systemPrompt}

---
CURRENT SESSION STATE (use this as ground truth; update fields in your final structured output):
- Current Intent: ${session.currentIntent ?? "None"}
- Workflow Status: ${session.workflowStatus}
- Current Step: ${session.currentStep ?? "None"}
- Collected Information: ${JSON.stringify(session.collectedInformation)}
- Missing Information: ${JSON.stringify(session.missingInformation)}
- Previous Tool Results: ${JSON.stringify(session.toolResults)}
`;


        // create the Agent
        const agent = getAgent("medium", {
            tools: createOrchestratorTools(session.customerId),
            systemPrompt: contextualSystemPrompt
        })

        // Convert everything into single messages array and invoke the ReAct agent
        logEvent("info", "orchestration.route", {
            operation: "agent",
            outcome: "invoke",
        });
        const result = await withLoggedOperation(
            "orchestration.agent",
            "invoke",
            () =>
                agent.invoke({
                    messages: session.messages.map((m) => ({
                        role: m.role,
                        content: m.content,
                    })),
                }),
        );

        // 5. Extract the structured decision
        const decision: AgentOutput = result.structuredResponse;
        logEvent("info", "orchestration.decision", {
            operation: "handle_output",
            outcome: decision.type,
        });

        // 6. Save only the assistant's final message in your MessageSchema format
        session.messages.push({
            role: "assistant",
            content: decision.message,
            timestamp: new Date(),
        });

        // 7. Merge the updated state back into the session
        session.currentIntent = decision.state.currentIntent;
        session.currentStep = decision.state.currentStep;
        session.collectedInformation = {
            ...session.collectedInformation,
            ...arrayToRecord(decision.state.collectedInformation),
        };
        session.missingInformation = decision.state.missingInformation;
        session.toolResults = {
            ...session.toolResults,
            ...toolResultsToRecord(decision.state.toolResults),
        };

        session.updatedAt = new Date();

        //return the result = [response + updated Session state]
        switch (decision.type) {
            case "FOLLOW_UP":
                session.workflowStatus = "WAITING_FOR_USER";
                return {
                    type: "FOLLOW_UP",
                    message: decision.message,
                    updatedState: session,
                };

            case "FINAL_RESPONSE":
                session.workflowStatus = "COMPLETED";
                return {
                    type: "FINAL_RESPONSE",
                    message: decision.message,
                    updatedState: session,
                };

            case "ESCALATE":
                session.workflowStatus = "ESCALATED";
                const reason = decision.reason ?? "Escalated by orchestrator";
                await recordEscalation(session, {
                    type: "ESCALATE",
                    message: decision.message,
                    reason,
                });
                return {
                    type: "ESCALATE",
                    message: decision.message,
                    reason,
                    updatedState: session,
                };
        }
      });
    }
}

/** Convert structured key/value entries to the session's record format. */
function arrayToRecord(
    items: Array<{ key: string; value: string }>
): Record<string, any> {
    return Object.fromEntries(items.map((item) => [item.key, item.value]));
}

/** Convert structured tool results to the session's record format. */
function toolResultsToRecord(
    items: Array<{ toolName: string; result: string }>
): Record<string, any> {
    return Object.fromEntries(items.map((item) => [item.toolName, item.result]));
}