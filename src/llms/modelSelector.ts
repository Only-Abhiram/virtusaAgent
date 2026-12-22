import { createAgent, tool } from "langchain";
import { ChatOpenAI } from "@langchain/openai";
import { z } from "zod";
import { AgentOutputSchema, AgentOutput } from "../orchestrator/agentOutputSchema";
import { logEvent, safeErrorType, withLoggedOperation } from "../logging";

import "dotenv/config";


export type ComplexityLevel = "low" | "medium" | "high";

const AZURE_DEPLOYED_MODELS: Record<ComplexityLevel, string> = {
  // Low: Fast & very light
  low: "gpt-4.1-mini", // deployment name from the azure foundry

  // Medium: Strong instruction-following & tool calling
  medium: "gpt-4.1-mini",

  // High: Larger model for complex multi-step reasoning
  high: "gpt-4.1-mini",
};



interface AgentOptions {
  tools?: Parameters<typeof createAgent>[0]["tools"];
  systemPrompt?: string;
}





/** Construct the configured Azure-backed agent for the requested tier. */
export function getAgent(
  complexity: ComplexityLevel,
  options: AgentOptions = {}
) {

  const endpoint = process.env.AZURE_ENDPOINT;
  const deploymentName = "gpt-4.1-mini";
  const apiKey = process.env.AZURE_API_KEY;

  if (!endpoint || !apiKey) {
    throw new Error("Missing AZURE_ENDPOINT value or AZURE_API_KEY");
  }

  let selectedDeployedModel: string;

  if (complexity === "low") {
    selectedDeployedModel = AZURE_DEPLOYED_MODELS.low;
  } else if (complexity === "medium") {
    selectedDeployedModel = AZURE_DEPLOYED_MODELS.medium;
  } else {
    selectedDeployedModel = AZURE_DEPLOYED_MODELS.high;
  }

  const llm = new ChatOpenAI({
    model: selectedDeployedModel,
    apiKey: apiKey,
    configuration: {
      baseURL: endpoint,
    },
    temperature: 0,
  });

  return createAgent({
    model: llm,
    tools: options.tools ?? [],
    systemPrompt: options.systemPrompt ?? "You are a helpful assistant.",
    responseFormat: AgentOutputSchema
  });
}








// Simple dummy tool to test tool-calling capability
const getCurrentWeather = tool(
  // Log only the tool name and outcome; never log tool arguments.
  async ({ city }: { city: string }) =>
    withLoggedOperation("tool.execution", "get_current_weather", () =>
      `The weather in ${city} is 28°C and sunny.`,
    ),
  {
    name: "get_current_weather",
    description: "Get the current weather for a given city",
    schema: z.object({
      city: z.string().describe("The city name, e.g. Hyderabad"),
    }),
  }
);

/** Run a small connectivity check without logging generated response content. */
export async function testAgent() {
  const startedAt = Date.now();
  try {
    const lowAgent = getAgent("low");
    const chatRes = await withLoggedOperation(
      "llm.agent",
      "connectivity_check",
      () =>
        lowAgent.invoke({
          messages: [
            {
              role: "user",
              content:
                "Acknowledge that Azure is connected. Return a FINAL_RESPONSE with the message 'Azure connected!'. Use null for currentIntent and currentStep, IDLE for workflowStatus, and empty objects and arrays for the remaining state fields.",
            },
          ],
        }),
    );
    logEvent("info", "llm.agent", {
      operation: "connectivity_check",
      outcome: chatRes.structuredResponse.type,
    });
  } catch (err) {
    logEvent("error", "llm.agent", {
      operation: "connectivity_check",
      outcome: "failure",
      durationMs: Date.now() - startedAt,
      errorType: safeErrorType(err),
    });
  }
}

// Run the test
// testAgent();

