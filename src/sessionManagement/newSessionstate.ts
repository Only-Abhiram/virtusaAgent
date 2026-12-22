import * as z from "zod";

export const MessageSchema = z.object({
  role: z.enum(["user", "assistant", "system", "tool"]),
  content: z.string(),
  // Provide a creation timestamp when one is not supplied.
  timestamp: z.date().default(() => new Date()),
});

export const WorkflowStatusSchema = z.enum([
  "IDLE",
  "IN_PROGRESS",
  "WAITING_FOR_USER",
  "WAITING_FOR_APPROVAL",
  "COMPLETED",
  "FAILED",
  "ESCALATED",
]);

export const SessionSchema = z.object({

  // Session metadata
  sessionId: z.string().uuid(),
  customerId: z.string().min(1),
  status: z.enum(["ACTIVE", "EXPIRED", "CLOSED"]),

  createdAt: z.date(),
  updatedAt: z.date(),
  expiresAt: z.date(),

  // Orchestrator state
  currentIntent: z.string().nullable(),
  workflowStatus: WorkflowStatusSchema,
  currentStep: z.string().nullable(),

  collectedInformation: z.record(
    z.string(),
    z.any()
  ),

  missingInformation: z.array(z.string()),

  toolResults: z.record(
    z.string(),
    z.any()
  ),

  // Conversation history
  messages: z.array(MessageSchema),
});

export type Session = z.infer<typeof SessionSchema>;