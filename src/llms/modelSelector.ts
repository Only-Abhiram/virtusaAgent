import { createAgent, tool } from "langchain";
import { ChatOpenAI } from "@langchain/openai";
import { z } from "zod";
import { AgentOutputSchema, AgentOutput } from "../orchestrator/agentOutputSchema";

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
  async ({ city }: { city: string }) => {
    return `The weather in ${city} is 28°C and sunny.`;
  },
  {
    name: "get_current_weather",
    description: "Get the current weather for a given city",
    schema: z.object({
      city: z.string().describe("The city name, e.g. Hyderabad"),
    }),
  }
);

export async function testAgent() {
  console.log("--- 1. Testing 'low' tier (basic chat, no tools) ---");
  try {
    const lowAgent = getAgent("low");
    const chatRes = await lowAgent.invoke({
      messages: [
        {
          role: "user",
          content: "Acknowledge that Azure is connected. Return a FINAL_RESPONSE with the message 'Azure connected!'. Use null for currentIntent and currentStep, IDLE for workflowStatus, and empty objects and arrays for the remaining state fields."
        }
      ]
    });

    console.log(chatRes.structuredResponse);
    // const lastMsg = chatRes.messages[chatRes.messages.length - 1];
    // console.log("Low Tier Response:", lastMsg.content);
  } catch (err) {
    console.error("Low Tier Failed:", err);
  }

  // console.log("\n--- 2. Testing 'medium' tier (with tool calling) ---");
  // try {
  //   const mediumAgent = getAgent("medium", {
  //     tools: [getCurrentWeather],
  //     systemPrompt: "Use the weather tool whenever asked about weather.",
  //   });
  //   const toolRes = await mediumAgent.invoke({
  //     messages: [
  //       { role: "user", content: "What is the weather in Hyderabad?" },
  //     ],
  //   });

  //   console.log(toolRes);
  //   // const lastToolMsg = toolRes.messages[toolRes.messages.length - 1];
  //   // console.log("Medium Tier Tool Response:", lastToolMsg.content);
  // } catch (err) {
  //   console.error("Medium Tier Tool Failed:", err);
  //  }
}

// Run the test
// testAgent();

