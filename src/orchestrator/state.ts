import * as z from "zod";

// 1. Define Message schema (adjust fields if you use LangChain's BaseMessage or a custom shape)
export const MessageSchema = z.object({
  role: z.enum(["user", "assistant", "system", "tool"]),
  content: z.string(),
  timestamp: z.date().optional(),
});

export type Message = z.infer<typeof MessageSchema>;

// 2. Define WorkflowStatus enum (can also be shared with your SessionSchema)
export const WorkflowStatusSchema = z.enum([
  "IDLE",
  "IN_PROGRESS",
  "WAITING_FOR_USER",
  "WAITING_FOR_APPROVAL",
  "COMPLETED",
  "ESCALATED",
]);

export type WorkflowStatus = z.infer<typeof WorkflowStatusSchema>;

// 3. Define OrchestratorState schema
export const OrchestratorStateSchema = z.object({
  sessionId: z.string(),
  customerId: z.string(),
  currentIntent: z.string().nullable(),
  workflowStatus: WorkflowStatusSchema,
  currentStep: z.string().nullable(),
  collectedInformation: z.record(z.string(), z.any()),
  missingInformation: z.array(z.string()),
  toolResults: z.record(z.string(), z.any()),
  messages: z.array(MessageSchema),
});

export type OrchestratorState = z.infer<typeof OrchestratorStateSchema>;

// 4. Define OrchestratorResult as a discriminated union on "type"
export const OrchestratorResultSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("FOLLOW_UP"),
    message: z.string(),
    updatedState: OrchestratorStateSchema,
  }),
  z.object({
    type: z.literal("FINAL_RESPONSE"),
    message: z.string(),
    updatedState: OrchestratorStateSchema,
  }),
  z.object({
    type: z.literal("ESCALATE"),
    message: z.string(),
    reason: z.string(),
    updatedState: OrchestratorStateSchema,
  }),
]);

export type OrchestratorResult = z.infer<typeof OrchestratorResultSchema>;
