import WorkflowStateManager from "./workFlowStateManager";
import { OrchestratorState, OrchestratorResult } from "./state";
export default class Orchestrator {

    constructor(
        private stateManager: WorkflowStateManager
    ) { }

    async process(customerId:string, sessionId:string, message:string ) {
        
        let state : OrchestratorState | null | undefined 
        
        // 1. Retrieve previous state
        state = await this.stateManager.getState(sessionId);

        // 2. Create initial state if this is a new workflow
        if (!state) {
            state = await this.stateManager.createState(customerId, sessionId);
        }

        // 3. Add incoming message
        state.messages.push({
            role: "user",
            content: message
        });

        // 4. Execute orchestration logic
        const result = await this.execute(state);

        // 5. Save updated state
        await this.stateManager.updateState(
            sessionId,
            result.updatedState
        );

        // 6. Return response
        return result.response;
    }

    async execute(
        state: OrchestratorState
    ): Promise<OrchestratorResult> {

        // 1. Prepare input for the agent
        const input = {
            messages: state.messages,
            context: {
                customerId: state.customerId,
                currentIntent: state.currentIntent,
                workflowStatus: state.workflowStatus,
                currentStep: state.currentStep,
                collectedInformation: state.collectedInformation,
                missingInformation: state.missingInformation,
                toolResults: state.toolResults
            }
        };
        // 2. Invoke the ReAct agent
        // Internally handles reasoning and tool execution
        const result = await agent.invoke(input);

        // 3. Extract structured final response
        const decision = await extractResponse(
            result.messages
        );

        // 4. Update state
        state.messages = result.messages;

        switch (decision.type) {

            case "FOLLOW_UP":
                state.workflowStatus = "WAITING_FOR_USER";
                break;

            case "FINAL_RESPONSE":
                state.workflowStatus = "COMPLETED";
                break;

            case "ESCALATE":
                state.workflowStatus = "ESCALATED";
                break;
        }

        // 5. Return to chat service
        return {
            ...decision,
            updatedState: state
        };
    }
}