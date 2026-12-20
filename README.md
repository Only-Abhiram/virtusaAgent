# Loan Servicing Agent: Implementation Plan

## What exists today

- The TypeScript orchestration flow is in `src/orchestrator/orchestrator.ts`. It creates one LangChain agent, passes it the prompt and tools from `src/orchestrator/orchestratorTools.ts`, then stores the structured response and updated workflow state.
- The current prompt and registered tool are weather-specific. `src/tools/banking.tools.ts` has placeholder responses; it is not connected to the sample bank database.
- `bank_data/` contains a fictional sample bank dataset: policy Markdown, a SQLite database and JSON exports, Python data/calculation helpers, formulas, and 42 labelled test questions. The sample date is frozen at 16-Dec-2026.

The sample data is enough to prototype policy answers, document requirements, eligibility checks, and explanations grounded in payment and ledger records. It is not a production source of truth or a live connection to a real bank.

## Recommended first version

Start with **two specialist agents**, not four. Add a third only after the eligibility checks have a reliable deterministic implementation. Keep the existing orchestrator as the single entry point and preserve its structured output and session-state contract.

1. **Policy & Process** — answers general questions about products, fees, repayment, deferment, payment-date changes, and required documents using the policy files. It explains the published process; it does not submit requests or promise an outcome.
2. **Loan Account Explainer** — answers account-specific questions such as why a payment or charge changed. It uses authorized loan, installment, ledger, and service-ticket records, then retrieves any referenced policy to explain the event. It distinguishes recorded facts from interpretation and says when the records do not establish a reason.
3. **Eligibility & Options (later)** — assesses deferment, modification, and similar criteria using explicit rules and verified customer facts. It explains unmet or unknown criteria and remains an indicative assessment, not an approval.

Do not create a fourth specialist initially. Product questions can stay with Policy & Process unless evaluation later shows a distinct product-enquiry workload.

## Tools to build

Keep tools small, read-only, and narrowly scoped; let the specialists decide how to explain their results.

- **Policy retrieval:** split each policy Markdown file at its rule headings, retain the rule ID and any available version/effective-date metadata, and provide search plus exact-rule lookup. Start with a lightweight local index; the current corpus does not justify a separate vector database.
- **Customer-scoped loan reads:** expose only the records needed for the question, such as a customer's loans, installment schedule, payment ledger/charges, and service tickets. Reuse the SQLite sample data and `bank_data/tools.py` as the behavioral reference; keep the tool interface compatible with the existing TypeScript/LangChain tool registration.
- **Deterministic calculations and checks:** use the formulas and calculation helpers for schedules, charges, and eligibility criteria rather than asking the language model to do financial arithmetic. Return inputs, rule references, and a clear result for each check.

The authenticated customer identity must come from trusted application/session context, never from a customer ID or CIF in the user's message. Resolve which loan to use when a customer has multiple loans. Keep all tools read-only in this phase: “Can I defer?” may receive an explanation or assessment, but must not trigger a deferment or change a payment date.

## Execution sequence

1. **Turn the sample data into a baseline.** Review the policy rule IDs and the 42 labelled questions. Use their expected routes, tools, and policy sources as acceptance criteria; note which scenarios need a clarification, especially customers with multiple loans.
2. **Build the data tools before agents.** Add policy search/lookup and the minimum loan/ledger reads needed for the labelled questions. Add deterministic calculation/eligibility functions only where a test case needs them. Verify customer scoping, missing-record behavior, and provenance in tool results.
3. **Integrate the first two specialists.** Replace the weather-only prompt and tool registration in `src/orchestrator/orchestratorTools.ts`. Route policy/process questions to Policy & Process and record-specific “why” questions to Loan Account Explainer. Keep `Orchestrator.execute` and the existing response schema as the outer workflow; implement specialists through the current model/tool layer rather than replacing the orchestration framework.
4. **Evaluate, then add eligibility.** Run the labelled question set and compare routes, tool calls, cited policy IDs, and final answers with expectations. Fix retrieval/routing gaps before adding the Eligibility & Options specialist. Add it only when the deterministic checks can explain their inputs and outcomes.

## Completion criteria for the first milestone

- Policy answers use retrieved policy text and identify the supporting rule; missing or conflicting evidence is reported rather than guessed.
- Payment-change explanations are tied to the customer's loan records and relevant ledger/policy evidence; unsupported causes are not invented.
- Deferment, payment-date, modification, and document questions are routed to the right policy or assessment path, with a clarifying question when product/loan context is ambiguous.
- The sample question set passes its expected route/tool/policy checks, including multi-loan and missing-data cases.
- No tool can read another customer's records based on model-supplied identity, and no tool changes loan state.

## Before using real customer data

The `bank_data` examples are fictional and frozen in time. Replace them with approved, current sources; establish the authenticated identity-to-account mapping and authorization boundary; and review privacy, audit, retention, and operational requirements before connecting any production records or enabling write actions.
