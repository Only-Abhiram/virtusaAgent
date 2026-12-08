import { createAgent } from "langchain";
import { ChatOpenAI } from "@langchain/openai";
import "dotenv/config";

export type ComplexityLevel = "low" | "medium" | "high";

// Free-tier models on Cloudflare Workers AI (10,000 free Neurons/day shared)
const CLOUDFLARE_FREE_MODELS: Record<ComplexityLevel, string> = {
  // Low: Fast & very light on your daily 10k Neuron budget
  low: "@cf/meta/llama-3.1-8b-instruct-fp8-fast",

  // or llama-3.1-8b-instruct
  // Medium: Strong instruction-following & tool calling
  medium: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",

  // High: Larger model for complex multi-step reasoning
  high: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
};

interface AgentOptions {
  tools?: Parameters<typeof createAgent>[0]["tools"];
  systemPrompt?: string;
}



export function getCloudflareAgent(
  complexity: ComplexityLevel,
  options: AgentOptions = {}
) {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const apiToken = process.env.CLOUDFLARE_API_TOKEN;

  if (!accountId || !apiToken) {
    throw new Error("Missing CLOUDFLARE_ACCOUNT_ID or CLOUDFLARE_API_TOKEN");
  }

  let selectedModel: string;

  if (complexity === "low") {
    selectedModel = CLOUDFLARE_FREE_MODELS.low;
  } else if (complexity === "medium") {
    selectedModel = CLOUDFLARE_FREE_MODELS.medium;
  } else {
    selectedModel = CLOUDFLARE_FREE_MODELS.high;
  }

  // Point ChatOpenAI to Cloudflare's OpenAI-compatible Workers AI endpoint
  const llm = new ChatOpenAI({
    model: selectedModel,
    apiKey: apiToken,
    configuration: {
      baseURL: `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/v1`,
    },
    temperature: 0,
  });

  return createAgent({
    model: llm,
    tools: options.tools ?? [],
    systemPrompt: options.systemPrompt ?? "You are a helpful assistant.",
  });
}



import { tool } from "langchain";
import { z } from "zod";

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

export async function testCloudflareAgent() {
  console.log("--- 1. Testing 'low' tier (basic chat, no tools) ---");
  try {
    const lowAgent = getCloudflareAgent("low");
    const chatRes = await lowAgent.invoke({
      messages: [
        { role: "user", content: "Reply with exactly: Cloudflare connected!" },
      ],
    });
    const lastMsg = chatRes.messages[chatRes.messages.length - 1];
    console.log("Low Tier Response:", lastMsg.content);
  } catch (err) {
    console.error("Low Tier Failed:", err);
  }

  console.log("\n--- 2. Testing 'medium' tier (with tool calling) ---");
  try {
    const mediumAgent = getCloudflareAgent("medium", {
      tools: [getCurrentWeather],
      systemPrompt: "Use the weather tool whenever asked about weather.",
    });
    const toolRes = await mediumAgent.invoke({
      messages: [
        { role: "user", content: "What is the weather in Hyderabad?" },
      ],
    });
    const lastToolMsg = toolRes.messages[toolRes.messages.length - 1];
    console.log("Medium Tier Tool Response:", lastToolMsg.content);
  } catch (err) {
    console.error("Medium Tier Tool Failed:", err);
  }
}

// Run the test
testCloudflareAgent();

