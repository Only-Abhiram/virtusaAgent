
import * as z from "zod";

export const AgentOutputSchema = z.object({
    type: z.enum([
        "FOLLOW_UP",
        "FINAL_RESPONSE",
        "ESCALATE"
    ]),

    message: z.string(),

    reason: z.string().nullable(),

    state: z.object({
        currentIntent: z.string().nullable(),

        workflowStatus: z.enum([
            "IDLE",
            "IN_PROGRESS",
            "WAITING_FOR_USER",
            "WAITING_FOR_APPROVAL",
            "COMPLETED",
            "FAILED",
            "ESCALATED"
        ]),

        currentStep: z.string().nullable(),
        collectedInformation: z.array(
            z.object({
                key: z.string(),
                value: z.string()
            })
        ),

        missingInformation: z.array(z.string()),

        toolResults: z.array(
            z.object({
                toolName: z.string(),
                result: z.string()
            })
        )
    })
});

export type AgentOutput = z.infer<
    typeof AgentOutputSchema
>;