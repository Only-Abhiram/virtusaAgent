import { createAgent } from "langchain";

const agent = createAgent({
  model: llm,
  tools: [
    getLoanDetails,
    getRepaymentSchedule,
    getPaymentHistory,
    checkEligibility,
    createServiceRequest,
    policyAgentTool,
    documentAnalysisAgentTool,
    eligibilityAgentTool
  ],
  systemPrompt: ORCHESTRATOR_PROMPT
});