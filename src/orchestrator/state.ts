import * as z from "zod";
import { SessionSchema } from "../sessionManagement/newSessionstate";
// 1. Define Message schema (adjust fields if you use LangChain's BaseMessage or a custom shape)
export const MessageSchema = z.object({
  role: z.enum(["user", "assistant", "system", "tool"]),
  content: z.string(),
  timestamp: z.date().optional(),
});

export type Message = z.infer<typeof MessageSchema>;

// Define OrchestratorResult as a discriminated union on "type"
export const OrchestratorResultSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("FOLLOW_UP"),
    message: z.string(),
    updatedState: SessionSchema,
  }),
  z.object({
    type: z.literal("FINAL_RESPONSE"),
    message: z.string(),
    updatedState: SessionSchema,
  }),
  z.object({
    type: z.literal("ESCALATE"),
    message: z.string(),
    reason: z.string(),
    updatedState: SessionSchema,
  }),
]);

export type OrchestratorResult = z.infer<typeof OrchestratorResultSchema>;

