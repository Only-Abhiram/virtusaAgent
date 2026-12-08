import * as z from "zod";

export const SessionSchema = z.object({
  sessionId: z.string().uuid(),
  customerId: z.string().min(1),
  status: z.enum(["ACTIVE", "EXPIRED", "CLOSED"]), // Adjust allowed statuses as needed
  workflowStatus: z.enum(["IDLE", "IN_PROGRESS", "COMPLETED", "FAILED"]), // Adjust allowed workflow states as needed
  createdAt: z.date(),
  updatedAt: z.date(),
  expiresAt: z.date(),
});

// Infer the TypeScript type directly from the Zod schema
export type Session = z.infer<typeof SessionSchema>;
