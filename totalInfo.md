# Bharat Bank Loan Servicing Agent — Architecture Handoff Notes

> **Purpose of this file:** A factual project-context handoff for preparing a formal architecture document from the repository. It follows the topics in `Sample Architecture Document.doc`, but it is not a formally approved architecture specification. Distinguish implemented prototype behavior from proposals and production requirements when reusing this material.
>
> **Project status:** Working prototype. Loan/account data is fictional sample data; login is demo-only. No production deployment, service-level target, formal security approval, or client sign-off is established by the repository.

## Document control

- Suggested project title: **Bharat Bank Loan Servicing Agent**
- Suggested component: **Conversational Loan Servicing Assistant**
- Suggested document identifier: `<Project>-<Component>-AD-<Version>` (the sample template convention; assign an actual ID/version during formal review)
- Prepared from repository state on: **2026-12-22**
- Prepared for: Architecture-document authoring handoff
- Revision history / approvers / signatures: Not established. Do not invent authors, approvals, or sign-off.
- The sample template contains Virtusa/client boilerplate and restricted-document language. Those are template-specific and should not be copied into a project document unless the parties and document classification actually apply.

## 1. Introduction

### 1.1 Purpose

The system is a conversational prototype for answering Bharat Bank customer questions about loan policies, servicing processes, and the customer's sample loan records. The application combines a browser chat UI, an HTTP backend, an LLM-based orchestrator, focused policy and account specialists, deterministic account-response paths, and retrieval/calculation tools.

This handoff captures the architecture evidenced in the current repository, the boundaries of the prototype, and suggested diagrams/sections for the formal document. It is not a claim that the system is approved for real customer or production use.

### 1.2 Scope

**Implemented / represented in the repository**

- Bharat Bank branded browser login and chat experience.
- Demo CIF/email sign-in, signed session cookie, logout, and authenticated API access.
- Chat session creation/retrieval and conversation state persisted in MongoDB.
- Orchestrator routing between policy/process and loan-account specialists.
- Policy search and exact policy lookup over local policy documents.
- Customer-scoped, read-only lookup of loans, payment details, charges, ledgers, mandates, tickets, and eligibility indicators in a local SQLite sample database.
- Some deterministic account response handling, including all-loan summaries, direct LAN-based account details, and evidence-based explanation of a tenure extension.
- Indicative calculations and eligibility checks; escalation event persistence when the orchestrator returns `ESCALATE`.
- Focused automated regression tests for recent LAN/follow-up and tenure explanation behavior.

**Out of scope / not implemented as production capability**

- Real bank identity provider, customer authentication, MFA, account recovery, or an approved identity lifecycle.
- Live core-banking, loan-origination, payment, bureau, CRM, collections, mandate, ticketing, or document-management integration.
- Executing payments, deferments, waivers, payment-date changes, restructuring requests, or loan applications. The current checks are informational/indicative and do not submit or approve changes.
- Customer document upload, scanning, validation, storage, or caseworker processing.
- Human-agent console, operational approval workflow, SLA management, or a supported escalation queue.
- Production hosting topology, HA/DR, monitoring/alerting, backup/restore, capacity plan, compliance evidence, and performance commitments.
- A production RAG/vector retrieval service. Current policy matching is local document loading and keyword scoring.

The product problem statement describes broader servicing needs than the current prototype fully executes; it should be treated as a requirement source, not as proof that every listed capability is implemented (`problemStatement.txt`, lines 1-44).

### 1.3 Definitions, acronyms, and abbreviations

| Term | Meaning in this project |
|---|---|
| Agent / LLM | Model-backed component used for intent handling, routing, and natural-language response generation. |
| Orchestrator | Main conversational component that invokes specialist tools and updates workflow state. |
| Policy & Process specialist | Agent/tool that answers general questions from bank policy documents and includes policy IDs. |
| Loan Account & Servicing specialist | Customer-scoped specialist that invokes account tools and policy retrieval as needed. |
| CIF | Customer Information File identifier. The authenticated CIF is passed from the server to account tools; the user should not be asked to authenticate by re-supplying it in chat. |
| LAN | Loan Account Number. It is the same account identifier as the loan account number, not a separate loan ID. |
| EMI | Equated Monthly Instalment. |
| DPD | Days Past Due. |
| MongoDB | Persistence store for authentication mappings, chat sessions, messages/escalations. |
| SQLite | Local read-only sample loan-bank database used by account tools. |
| ESCALATE | Orchestrator outcome indicating the response is escalated; the event and session snapshot are recorded in MongoDB. It does not itself establish that a human received or acted on the case. |
| RAG | Retrieval-Augmented Generation. Not currently implemented with embeddings/vector search; current policy retrieval uses deterministic keyword scoring. |

### 1.4 References

Primary repository sources (verify against the current branch before publishing):

- `Sample Architecture Document.doc` — supplied architecture-document structure and expected topics.
- `problemStatement.txt` — stated product/problem scope.
- `README.md` — repository/project overview and current plan.
- `frontendReadme.md` — frontend notes.
- `toolsInfo.md` — human-readable tool inventory and parameter/output summary.
- `src/index.ts` — Express setup and HTTP routes.
- `src/orchestrator/orchestrator.ts`, `src/orchestrator/orchestratorTools.ts`, `src/orchestrator/state.ts`, `src/orchestrator/agentOutputSchema.ts` — orchestration and state/result contracts.
- `src/agents/policyProcessAgent.ts`, `src/agents/loanAccountExplainerAgent.ts` — specialist behavior.
- `src/orchestrator/loanAccountFollowUp.ts` — LAN follow-up association logic.
- `src/tools/accountServicingTools.ts`, `src/tools/loanCalculations.ts`, `src/tools/policyRetrievalTools.ts` — data access, calculations, and policy retrieval.
- `src/auth/auth.ts`, `src/auth/authMiddleware.ts`, `src/auth/customerIdentity.ts`, `src/auth/sessionToken.ts` — demo identity/session security implementation.
- `src/sessionManagement/newSessionManager.ts`, `src/sessionManagement/newSessionstate.ts`, `src/sessionManagement/escalationManager.ts`, `src/messageManager/messageManager.ts` — persistence and session state.
- `src/db/db.ts` — MongoDB connection.
- `src/handleChat.ts` — chat request/session lifecycle.
- `src/llms/modelSelector.ts` — model selection/provider integration.
- `public/index.html`, `public/app.js`, `public/style.css` — frontend.
- `bank_data/data/loan_bank.db`, `bank_data/policies/` — local sample database and policies.
- `bank_data/tools.py` and other Python files in `bank_data/` — supplied/reference data utilities; the TypeScript runtime tools are in `src/tools/`.
- `tests/loan-account-handling.test.ts` — focused regression tests.
- `package.json`, `package-lock.json`, `tsconfig.json` — dependencies, commands, and TypeScript build configuration.

The repository includes a local `.env`; do not copy its contents into architecture material, logs, screenshots, or source control. Secret values are intentionally omitted here.

## 2. Architectural goals and constraints

The goals below describe the apparent prototype direction. Unless a requirement is explicitly stated in the repository, these are design intent or future targets—not measured or guaranteed qualities.

### 2.1 Reusability

- Account operations are separated into TypeScript tools and calculation helpers, allowing the agent layer to invoke reusable functions.
- Policy retrieval is separate from the policy specialist and can be called from both policy and account-oriented flows.
- Orchestrator state and structured output have schemas, providing a boundary between LLM decisions and application workflow data.
- The current local database adapter is tied to SQLite and the checked-in sample dataset; reuse with a bank system would require a deliberate data-access abstraction/integration layer.

### 2.2 Scalability

- No load tests, throughput targets, horizontal-scaling design, queue, cache, or capacity sizing are present.
- The Express process handles chat requests and model/tool work synchronously in the request path.
- MongoDB stores conversation state; local SQLite is opened read-only by tool operations. This is suitable for a bounded prototype dataset, not evidence of production-scale data access.
- Model provider limits, concurrency, retry policy, token budgets, and rate limiting need to be specified and tested before scaling.

### 2.3 Customizability

- The browser UI is implemented as static assets and can be visually changed independently of core account logic.
- Brand styling currently identifies the bank as Bharat Bank.
- Policy content is file-backed, and the tool inventory is modular; adding products/rules still requires data schema, retrieval, validation, and tests.
- No tenant configuration or per-bank customization framework is implemented.

### 2.4 Extensibility

- Main assistant, policy specialist, and account specialist are separated by tool interfaces.
- New capabilities can be added as typed tools or specialist agents, but the current code does not provide a plugin registry, versioned external API contract, or workflow engine.
- Tool results and workflow state are passed through structured schemas/prompts; these interfaces should be versioned and tested as the system grows.

### 2.5 Use of existing business logic

- The `bank_data` folder contains supplied sample/reference data and Python utilities. The runtime TypeScript tools access the local SQLite database and implement service behavior in `src/tools/`.
- Python reference files are not the runtime backend service.
- No bank production business-logic service is integrated. Existing sample rules in code and policy files must be validated against an authorized source before real-world use.

### 2.6 Time to market

- Current implementation favors a compact TypeScript/Node.js application, LangChain agents/tools, Express, MongoDB, and static frontend assets to make a demonstrable prototype.
- This choice does not establish that these are approved enterprise production technologies.

### 2.7 Portability

- TypeScript and Node.js are portable in principle, but the runtime expects Node features including `node:sqlite`.
- Account tools resolve the database under `bank_data/data/loan_bank.db` relative to `process.cwd()`; package scripts start from the project root. Deployment must preserve this working-directory/data-file assumption or change it explicitly.
- MongoDB is a runtime dependency. No container definition, deployment manifest, or environment portability guide was identified in the project overview.

### 2.8 Availability

- No availability target, redundant topology, health dependency checks, graceful shutdown, recovery objective, or failover plan is documented.
- `/api/health` currently returns a simple success response; it is not evidence that MongoDB, the model provider, and SQLite are all healthy.
- MongoDB, the LLM provider, and the local database are runtime dependencies/failure points.

### 2.9 Performance

- No response-time, throughput, concurrency, or token-cost bounds are established.
- Requests invoke model/tool work synchronously. Policy files are loaded/scored locally; database calls are local SQLite reads; persistence operations use MongoDB.
- Establish and measure end-to-end latency by route and tool, including model time, before setting any commitments.

### 2.10 Other critical goals and constraints

- **Customer data isolation:** Account queries must remain scoped to the CIF resolved from authenticated server-side session state. LAN input is an additional selector, not an authorization credential.
- **Evidence-based responses:** Account-specific answers should be based on tool results, and policy answers should cite rule IDs. The agent must distinguish “record not found” from tool/provider/database failure.
- **No unintended financial action:** Current capability is read-only and advisory; user-facing language must not imply a request was submitted or approved.
- **Sample-data labeling:** Outputs must not be represented as live account data.
- **Data protection:** Chat transcripts and escalation snapshots may contain personal/financial information. Access, encryption, retention, deletion, and redaction controls must be defined before production.

## 3. Productization assessment

### 3.1 Reusable components

Potentially reusable within a future product after hardening:

- Customer-scoped tool pattern in `src/tools/accountServicingTools.ts`.
- Calculation functions in `src/tools/loanCalculations.ts`.
- Policy rule loading/search/exact-ID lookup in `src/tools/policyRetrievalTools.ts`.
- Specialist/orchestrator split and structured result/state schemas.
- Mongo-backed session manager and signed-cookie middleware pattern.
- Static chat UI assets and presentation behavior.

Not yet productized:

- Tools directly depend on the sample SQLite schema and sample date/records.
- Authentication is demo CIF/email verification, not a bank identity service.
- Policy scoring is a local heuristic, not a managed search/RAG service with source freshness, access controls, and evaluation.
- No reusable bank connector, tenant boundary, deployment module, operations console, or external API contract is established.

Commonality/variability analysis to perform during productization:

- Common: chat transport, orchestration envelope, policy citation format, session security controls, observability interfaces, and tool error/result conventions.
- Variable by bank/product: identity provider, customer/account data source, loan products, policy rule sets, eligibility criteria, fees, approval paths, regional language, retention, and operational escalation integration.

### 3.2 Frameworks in the repository

- Node.js with TypeScript (ES modules; strict TypeScript configuration).
- Express 5 for HTTP/static file serving.
- LangChain (`@langchain/core`, `@langchain/openai`, `langchain`) for model-backed agents and tools.
- Zod for input/output/session schemas.
- MongoDB Node driver for persistence.
- Node built-in SQLite API for read-only local account data.
- Browser-side HTML/CSS/JavaScript; no frontend build framework is indicated by package dependencies.

`package.json` commands:

- `npm run dev` — `tsx watch src/index.ts`
- `npm run build` — `tsc`
- `npm start` — `node dist/index.js`
- `npm test` — Node test runner via `tsx` against `tests/loan-account-handling.test.ts`

The TypeScript compiler includes `src/**/*` and emits to `dist`; tests are executed directly through `tsx`.

### 3.3 Open source and COTS products

Direct dependencies include Express, LangChain, OpenAI integration for LangChain, MongoDB driver, Zod, and dotenv. Development dependencies include TypeScript, tsx, Node types, and Express types. See `package.json` and `package-lock.json` for exact versions.

No formal open-source license review, software bill of materials, COTS review, vulnerability scan, or legal approval evidence is recorded in this handoff. The package manifest declares `ISC` for this application; that is not a substitute for reviewing each dependency's license and transitive dependencies.

## 4. System architecture

### 4.1 Overview

The application is a single Node.js/Express application with a browser client, synchronous HTTP chat API, model-backed orchestration, local sample data access, and MongoDB persistence. Logical layers:

1. **Presentation:** Static Bharat Bank login/chat pages and browser JavaScript/CSS.
2. **HTTP/API and authentication:** Express routes, request validation, signed session-cookie verification, customer identity resolution.
3. **Conversation/application services:** Chat handler, session/message managers, orchestrator, workflow state.
4. **Agent/tool services:** Main orchestrator, policy/process specialist, loan-account specialist, deterministic handling, tool calls and calculations.
5. **Data services:** MongoDB collections and read-only local SQLite plus local policy documents.
6. **External model dependency:** Model selected through `src/llms/modelSelector.ts`; exact deployment/provider credentials and operational contract must be confirmed from approved runtime configuration (do not publish secret values).

High-level request sequence:

`Browser -> Express API -> cookie authentication -> resolve customer/CIF -> load or create Mongo session -> save user message -> deterministic account handler or model orchestrator -> specialist/tool calls -> construct structured response -> update session -> JSON response -> browser renders response`

On `ESCALATE`, the orchestrator additionally writes an escalation event containing the response and session snapshot. This records an event; it is not an operational human handoff.

### 4.2 Logical/functional view

**Presentation components**

- Login UI: collects CIF/email and calls `/api/login`; on successful login it can proceed to the chat experience. Existing-cookie/session checks support returning an authenticated user to chat.
- Chat UI: submits user messages, carries the chat session identifier between requests, renders replies with simulated character-by-character reveal, shows a rotating three-dot/triangle loading animation, and provides logout.
- Static assets are served from `public/`.

**Backend components**

- `src/index.ts`: initializes Express, serves static files, registers login and health routes, applies API authentication, and registers session/logout/chat routes.
- Authentication modules: validate demo identity, issue/verify HMAC-signed session tokens, map token customer IDs to CIFs, and revoke mappings on logout.
- `handleChat.ts`: retrieves an active conversation or creates one, saves the incoming message, invokes the orchestrator, awaits session persistence, and strips internal session state from the API response.
- `Orchestrator`: first runs deterministic direct account handling where applicable; otherwise calls the selected model-backed agent with the available specialist tools and session context, then applies structured workflow state.
- Policy specialist: answers general policy/process questions from local policy content.
- Account specialist: customer-scoped read-only account lookups, eligibility indicators, calculations, and policy-linked explanations.
- Tool layer: account queries, eligibility rules, calculations, and local policy search/lookup.
- Persistence layer: MongoDB auth mappings, sessions, messages (where separately recorded), and escalation events; SQLite sample data is read-only.

**Agent result types**

- `FOLLOW_UP`: asks for required clarification / missing information.
- `FINAL_RESPONSE`: returns an answer.
- `ESCALATE`: returns an escalation response and persists an escalation event.

The workflow schema also includes states such as `IDLE`, `IN_PROGRESS`, `WAITING_FOR_USER`, `WAITING_FOR_APPROVAL`, `COMPLETED`, `FAILED`, and `ESCALATED`. Presence in a schema does not mean every state has a complete user-facing workflow.

### 4.3 Use case view

Central scenarios suitable for formal use-case diagrams:

1. **Demo customer sign-in**
   - User submits CIF and email.
   - Server validates the request and sample identity, creates a random customer session ID, signs a short-lived token, stores its CIF mapping in MongoDB, and sets an HttpOnly cookie.
2. **Ask a general policy/process question**
   - User asks about a policy, process, fee, or required documents.
   - Orchestrator invokes the policy specialist; specialist searches policy rules and returns a response with policy identifiers.
3. **Ask about customer-specific account information**
   - User asks about all loans, a loan's details, upcoming EMI, amount due, charges, payments, mandate, or tickets.
   - Server supplies the authenticated CIF to account tools; optional LAN selects among that customer's records.
4. **Ask an eligibility or estimate question**
   - Account specialist obtains account facts and applies local eligibility/calculation logic, optionally retrieving relevant policy rules.
   - Response is indicative, not an approval or transaction.
5. **Explain a payment/tenure change**
   - Deterministic path can inspect ledger evidence and the linked policy and explain an observed tenure extension.
6. **Continue after LAN clarification**
   - If the immediately preceding assistant message requested a loan account identifier, a user message containing the LAN can be associated with the pending question. Older/unrelated LAN context is not automatically reused.
7. **Escalate**
   - Orchestrator returns `ESCALATE`; response and session snapshot are inserted into MongoDB `escalation_events`.
8. **Logout**
   - Server clears the cookie and revokes the MongoDB identity-to-CIF mapping.

### 4.4 Implementation/system view

Repository layout of architectural significance:

- `src/index.ts` — Express entry point and routes.
- `src/auth/` — demo identity check, middleware, token logic.
- `src/agents/` — policy and account specialists.
- `src/orchestrator/` — orchestrator, prompt/tool assembly, structured output/state, LAN follow-up helper.
- `src/tools/` — account tools, calculation helpers, policy retrieval, and a legacy weather demo tool that is currently absent from the working tree.
- `src/llms/modelSelector.ts` — model selector/provider setup.
- `src/sessionManagement/` — session persistence and escalation logging.
- `src/messageManager/` — message persistence.
- `src/db/` — MongoDB client and database accessor.
- `src/handleChat.ts` — request-to-session-to-orchestrator use case.
- `public/` — static frontend.
- `bank_data/` — SQLite sample data, policy documents, and reference utilities.
- `tests/` — automated regression tests.

Notable implementation details:

- Account tools open the local SQLite file read-only and scope customer queries by CIF; LAN lookups include CIF in the database predicate.
- A single loan can be selected automatically when no LAN is supplied; multiple loans can produce `loan_selection_required`.
- The orchestrator prompt explicitly distinguishes LAN from CIF, supports plural/all-loan questions, and directs account-specific questions to the account specialist.
- The deterministic tenure path is bounded to recognized tenure/loan-end-date questions; other queries continue through the model workflow.
- `getLoanAccountFollowUpQuestion` only joins a LAN response with context when the prior assistant turn asked for an account identifier.
- Account tool schemas use required properties; values that are optional for the operation are represented as nullable and normalized to existing defaults in the handlers. This supports strict model-provider function schemas.

### 4.5 Process/thread view

**Chat request process**

1. Browser posts a message to `/api/chat` and sends the session cookie; session ID is supplied in `X-Session-Id`.
2. Authentication middleware verifies the signed token and retrieves the active CIF mapping from MongoDB.
3. Request validation rejects a missing/blank message.
4. `handleChat` retrieves the active MongoDB conversation by customer and session ID, or creates a new session.
5. The message is recorded, then the orchestrator runs.
6. Orchestrator adds the user turn to in-memory session state, attempts deterministic account response, otherwise invokes the selected LLM agent with specialist tools.
7. The response and state are generated; escalation path inserts an event record.
8. `handleChat` awaits the session update and returns the public response and session ID; persistence errors propagate to the chat route's error handler.
9. Browser renders the response.

**Authentication process**

1. `POST /api/login` is available only when `NODE_ENV` is not `production` and `DEMO_AUTH_ENABLED` is exactly `true`.
2. Input is schema-validated; demo CIF/email pair is checked against the local identity source.
3. Server creates a random customer ID and 30-minute token, persists customer ID/CIF/expiry mapping, and sets an HttpOnly `sessionToken` cookie.
4. Authenticated `/api` routes verify signature, expiry, issuer/version, and active mapping.
5. `POST /api/logout` clears the cookie and deletes the mapping.

**Execution model:** No worker queue or asynchronous job system is evidenced. Chat/model/tool execution runs in the HTTP request path. The Node event loop serves requests; SQLite tool access uses synchronous Node SQLite APIs. Exact concurrency and timeout behavior needs measurement.

### 4.6 Deployment view

**Known local/runtime arrangement**

- One Node.js process starts the Express app (default port `3000`, overrideable by `PORT`).
- Static UI assets are served by the same process.
- The same process accesses a MongoDB database using `MONGODB_URI`; database name is `MONGODB_DB` or defaults to `myDatabase`.
- Account tools read `bank_data/data/loan_bank.db` from the working directory.
- Model-backed turns require the model provider configuration expected by `src/llms/modelSelector.ts`.

**Not documented/verified**

- Production cloud, VPC/subnet, reverse proxy, TLS termination, DNS, CDN, container, VM, Kubernetes, or serverless topology.
- Separate staging/test/prod environments and deployment pipeline.
- Secret manager, network allowlists, private connectivity, MongoDB hosting/replication, backup/restore, scaling, autoscaling, health/readiness probes, or disaster recovery.
- Browser-to-server and server-to-provider network diagram.

Treat any production deployment diagram as a proposed target architecture until deployment artifacts and operational ownership are supplied. In particular, a production account-data source should replace the local SQLite sample file.

## 5. General architecture for core technical services

### 5.1 Persistence

**MongoDB**

- `auth_customer_sessions`: customer ID to CIF mapping with creation/expiry timestamps; indexes include unique customer ID and TTL on `expiresAt`.
- `sessions`: active conversation/session state, customer ID, workflow state, message history, timestamps, expiry/status.
- `escalation_events`: event type/time, session/customer IDs, response, reason, and complete session snapshot.
- `messages`: message manager persists message records separately (confirm exact collection/schema before formal publication).
- Mongo client initialization is in `src/db/db.ts`; development reuses a global client promise.

**SQLite**

- Local file: `bank_data/data/loan_bank.db`.
- Read-only connection for account tools.
- Tables used by the tool code include `customers`, `loans`, `installments`, `ledger`, and `tickets`.
- Includes account/customer attributes such as loan product/status, interest rate, principal, EMI, due/DPD, customer income/employment/credit fields, installments, transactions/charges, and service tickets.
- The sample data is static and was prepared with an as-of date of `2026-12-16`; all account outputs must be described as sample/as-of data, not live balances.

**Policy data**

- Local documents under `bank_data/policies/`; policy rules are loaded and searched by ID/title/source/content, then ranked using weighted token matches.
- `search_policy_rules` returns rule matches; `get_policy_rule` retrieves a rule by exact ID. This is keyword-based document retrieval, not embedding-based RAG.

**Trade-offs / gaps**

- Build/reuse: MongoDB driver and SQLite are reused products; schemas and data-access logic are custom.
- Mongo is suitable for flexible conversational state but no retention, encryption-at-rest, backup, sharding, or deletion policy is documented.
- SQLite is simple and portable for a local demo, but unsuitable as evidence of a live bank data integration.
- Session updates are awaited so persistence errors reach the chat error handler. Session creation, message save, orchestration, escalation write, and session update remain separate operations and are not atomic.

### 5.2 Inter-process communication

- Browser communicates with Express through JSON HTTP API endpoints.
- Chat request body contains `message`; `X-Session-Id` identifies a continuing conversation; `sessionToken` cookie authenticates the customer.
- Express-to-MongoDB communication uses the MongoDB Node driver.
- Agent-to-tool communication occurs inside the Node process using LangChain tool calls; no separate agent service or message broker is evidenced.
- The LLM provider is an external runtime dependency selected/configured through `src/llms/modelSelector.ts`; document its exact provider/model/API and egress controls from approved deployment configuration.
- No public API versioning, request idempotency, message broker, or service-to-service authentication scheme is documented.

### 5.3 Authentication and authorization

**Current prototype**

- Demo login requires a CIF/email pair validated by `verifyCifAndEmail`.
- Login is disabled in production mode and unless `DEMO_AUTH_ENABLED=true`.
- Server creates a random customer ID, issues an HMAC-SHA256 signed token with a 30-minute lifetime, and stores the customer ID/CIF/expiry association in MongoDB.
- Token verification checks signature with timing-safe comparison, token size/shape, expiration, issuer, and version.
- Cookie is `HttpOnly`, `SameSite=Lax`, scoped to `/api`, and set `Secure` when `NODE_ENV=production`.
- Middleware resolves the active CIF from MongoDB; account tools do not trust a CIF supplied in chat text.
- Account queries scope LAN selection by the authenticated CIF.

**Required production design work**

- Replace demo identity with bank-approved identity provider and MFA/session lifecycle.
- Define authorization policy, customer-to-account entitlements, staff/admin access, audit access, token revocation, session/device management, and abuse/rate limits.
- Define CSRF controls for cookie-authenticated state-changing routes (even though current loan tools are read-only, login/logout/chat are POST routes).
- Ensure production TLS, secure secret storage/rotation, cookie policy, origin/CORS policy, and security headers. No complete production hardening configuration is established here.
- Review session replay, fixation, brute force, account enumeration, logout semantics, and MongoDB TTL/index behavior.
- Do not present sample CIF/email authentication as suitable for real customer use.

### 5.4 Error handling

- Login, authentication, and chat route handlers catch errors, emit contextual server-side logs, and return generic HTTP errors to the client.
- Input validation returns 400 for invalid login credentials shape or missing chat message; invalid/expired authentication returns 401; demo login disabled returns 503.
- Account selectors can return statuses such as `no_loans`, `loan_not_found`, and `loan_selection_required`; these are business/data outcomes and should not be described as infrastructure failure.
- Database exceptions are not equivalent to “loan not found”; do not convert infrastructure errors into success-shaped empty results.
- Orchestrator outcomes are structured as follow-up/final/escalate.
- Account tool schemas are sent to the model provider using strict function validation. Every property must be required; operation-optional inputs are nullable, and handlers apply defaults or convert null to undefined.
- Production requirements still needed: common error taxonomy, correlation/request IDs, model/tool timeouts, retry rules, circuit breaker behavior, safe user messaging, alerting, and recovery procedures.

### 5.5 Logging and audit

- Backend flow logs are single-line JSON events with operation, outcome, and duration for HTTP, authentication, orchestration, tool, and persistence operations. Failure events include a bounded error type; they avoid logging CIFs, LANs, tokens, user messages, and full tool results.
- `withLoggedOperation` currently also writes the raw error object to the console on failure, which can add stack traces and provider/request metadata beyond the structured record. Remove or sanitize that raw dump before production.
- An escalation inserts one MongoDB `escalation_events` document with event metadata, response/reason, customer/session IDs, and full session snapshot.
- Chat/session content may contain financial and personal data. No comprehensive data redaction, log retention, access control, audit review workflow, or escalation-record TTL is established.
- Define a privacy-minimizing event schema, retention/deletion policy, access audit, encryption, and correlation IDs before production; avoid copying full conversation state unless justified and approved.
- Tool calls/results and policy citations should be auditable in a privacy-safe manner; current complete observability/tracing is not evidenced.

### 5.6 Transaction management

- No distributed transaction spans MongoDB, SQLite, and model calls.
- SQLite operations are reads, opened read-only and closed after the operation.
- MongoDB operations write session/auth/message/escalation records independently.
- No financial transaction execution is implemented. Eligibility/calculation checks do not change a loan.
- Session creation, message persistence, orchestration, escalation write, and session update are separate operations; partial completion/retry behavior is not atomic. Session updates are awaited, but earlier writes are not rolled back if a later step fails.
- If future commands change accounts or initiate requests, introduce explicit idempotency, approval, audit, transaction boundaries, and compensating/reconciliation behavior.

### 5.7 Other technical services

- **Validation:** Zod is used for login, tool, session, and structured response schemas. Chat message currently has direct string/nonblank validation.
- **Model tool schemas:** All account-tool input properties are required for strict function calling. Inputs that may be absent are represented as nullable, with defaults applied in the tool handlers.
- **Calculations:** Custom TypeScript helpers for EMI, foreclosure quote, part prepayment, rate/product rules, and new-loan eligibility. Treat results as estimates and verify independently against bank rules.
- **Policy retrieval:** Local file parsing and weighted keyword ranking; rules include policy IDs/source text. No semantic embedding index or freshness pipeline.
- **Frontend presentation:** EB Garamond typography is used and has been enlarged across the login and chat interfaces. Responses use simulated character-by-character reveal, not token streaming from the model.
- **Loading feedback:** Rotating three-dot/triangle animation.
- **Localization/accessibility:** No complete multilingual, locale/currency formatting policy, accessibility audit, or localization framework is documented.
- **Caching:** No material cache is documented.
- **Fault tolerance:** No retry/circuit-breaker/queue/HA strategy is documented.
- **Weather tool:** A weather demo tool existed earlier in the prototype but `src/tools/weatherTool.ts` is currently absent from the working tree; it is not a current loan-servicing capability.
- **Legacy/demo stub:** `src/tools/banking.tools.ts` contains hard-coded illustrative responses; do not treat it as a live banking integration.

## 6. Risks and limitations

1. **Fictional/static data:** Account results come from a local sample SQLite database with a fixed as-of date. They are not live customer financial records.
2. **Demo identity:** CIF/email verification is not a bank-grade identity system. Production login is intentionally disabled by the current route guard.
3. **No transaction execution:** Eligibility is not approval. No payment, deferment, waiver, date-change, restructuring, or application is submitted or executed.
4. **LLM correctness:** Model routing, interpretation, and final wording can fail or be inconsistent. Deterministic paths cover only selected queries; use evidence-based responses and evaluated test cases.
5. **Policy freshness and ranking:** Local keyword scoring can miss relevant policy text or rank an incomplete match; policy source/version/effective dates need governed ingestion and validation.
6. **Cross-system partial completion:** Mongo and SQLite/model operations are not atomic. Session updates are awaited, but earlier writes are not rolled back if a later operation fails.
7. **Escalation is only a record:** Writing `escalation_events` does not notify an employee or create a managed case.
8. **Sensitive transcript storage:** Full conversation state is retained in session and escalation records without documented retention, redaction, consent, or access-review controls.
9. **Availability and performance:** No production SLO, tested capacity, external-provider timeout/retry policy, or failover plan.
10. **Operational/security hardening:** No verified production deployment, monitoring/alerting, WAF/rate limits, security headers, CSRF design, CI/CD, dependency audit, backup/DR, or incident-response process.
11. **Tool/data schema coupling:** Tool queries are coupled to local SQLite tables and current sample schema; a production connector and contract tests are needed.
12. **Model/provider dependency:** Provider/model selection, credentials management, egress, data processing terms, model retention, and regional compliance need explicit approval.
13. **Potential data disclosure through tool output:** Specialist prompts and tool outputs must be checked to ensure only data needed for the authenticated customer is returned and that sensitive fields are minimized.
14. **Test coverage boundary:** Current automated tests focus on account handling regressions and do not establish full route/auth/security/integration/performance coverage.

## 7. Alternative solutions considered / documentation of decisions

The repository does not contain a formal architecture decision record. The following are observed current choices and reasonable alternatives to document, not evidence of a completed architecture review:

| Concern | Current prototype choice | Alternatives to assess before production |
|---|---|---|
| UI | Static browser files served by Express | Separate SPA/CDN, bank mobile app integration |
| API/runtime | Single Node.js/Express process | API gateway + horizontally scaled services, serverless, or platform-standard service runtime |
| Agent design | One orchestrator with policy and account specialists/tools | Deterministic intent/workflow engine for sensitive paths; specialist services; hybrid policy rules plus LLM explanation |
| Policy access | Local file load + weighted keyword search | Managed search index, hybrid lexical/semantic RAG, curated policy API |
| Account data | Read-only local SQLite sample DB | Bank-authorized service APIs, read replicas, domain service, or governed data platform |
| Session persistence | MongoDB document/session storage | Existing bank session store, relational store, managed cache+durable store |
| Identity | Demo CIF/email + signed session cookie | Bank SSO/OIDC/OAuth, customer identity platform, MFA |
| Escalation | Insert full event snapshot in MongoDB | Case-management/ticket integration with data minimization, assignment, SLA, and delivery status |
| Response rendering | Simulated character reveal | Actual server-sent events/WebSockets if true incremental streaming is needed |

For each future decision, document business/security constraints, option assessment, decision owner, consequences, and date rather than claiming an undocumented alternative was formally rejected.

## Appendix

### A. Expected software response / current capability map

Examples of query categories the prototype is intended to handle using sample data:

- General policy/process questions: eligibility rules, policy requirements, fees, deferment/payment-date change/restructuring/waiver process, and required documents, where represented in local policy content.
- Customer/account overview: list all loans; loan details by LAN; next EMI(s); due/overdue summary; recent payments/bounces/deferments; charges; repayment mandate; support tickets.
- Indicative customer/account checks: deferment, payment date change, restructuring, waiver eligibility; EMI/new-loan affordability and prepayment/foreclosure estimates where supported by tools.
- Evidence-grounded explanation: explain selected ledger changes such as why a tenure moved, using the account ledger plus associated policy IDs.
- Clarifying follow-up: ask for LAN when a multi-loan choice is necessary; continue with the LAN supplied in response to a just-issued account-identifier question.
- Escalation: return an escalation response and save the event and session snapshot.

The agent should say when it cannot find evidence, distinguish tool failure from missing records, identify outputs as sample/indicative, and never claim to have approved or completed a servicing action.

### B. Performance bounds

No numeric bounds have been approved or measured. Formal documentation should leave target values explicitly “TBD” until product and operations owners define them. Measure:

- p50/p95/p99 login, session lookup, first-response, and end-to-end chat latency.
- Model/provider and tool latency independently.
- Error rate, timeout rate, MongoDB/SQLite latency, tokens/request, and cost/request.
- Concurrent authenticated sessions and sustained/peak request throughput.
- Policy corpus size/search latency and account record volume.

### C. Critical components for testing

- Cookie parsing, token signing/verification/expiry/revocation, and CIF-to-customer binding.
- Authorization boundaries: cross-CIF LAN access must never reveal another customer's account.
- Multi-loan selection, all-loan requests, LAN follow-up binding, unknown LAN, and no unrelated prior-turn reuse.
- Deterministic tenure explanation: ledger event, amount/date, interest impact, and cited policy must match sample evidence.
- Policy matching, exact policy-ID lookup, no-match handling, citation correctness, and source freshness.
- Eligibility/calculation boundaries and clear distinction between “may request,” “eligible to request,” and approved.
- Escalation persistence, privacy minimization, awaited session update behavior, and database failure handling.
- Model unavailable/timeout, tool failure, malformed structured response, and retry behavior.
- Frontend session recovery, expired-cookie redirect, logout, and safe rendering of model output.

### D. Review comments on architectural POC

Repository includes focused regression tests in `tests/loan-account-handling.test.ts`, including account-follow-up/tenure cases and a check that every account tool schema marks all properties required for strict function calling. The tests and TypeScript build pass on the current worktree. No full security assessment, live Azure/model-backed end-to-end test, load test, or production deployment review is evidenced here. Treat test results as point-in-time and rerun against the selected revision.

### E. Changes from earlier architecture / implementation history

- Orchestration routes general policy questions to the policy/process specialist and customer-specific servicing questions to the account specialist.
- Account tools use `loanAccountNumber`/LAN consistently; CIF is obtained from authenticated server state.
- Deterministic all-loan/account detail handling and LAN follow-up association address repeated clarification and identifier confusion.
- A deterministic evidence path explains selected tenure extensions from ledger and policy data.
- Escalation outcomes write a MongoDB event record with a snapshot.
- Structured JSON flow/error logging was added across backend HTTP, auth, orchestration, tool, and persistence operations; the raw error-object dump remains a production-hardening item.
- Account tool schemas were changed to required-but-nullable inputs for strict model-provider validation, while handlers preserve optional-selector/default behavior.
- Session updates are now awaited so write failures are surfaced to the chat route.
- Frontend branding and presentation include Bharat Bank, larger EB Garamond typography, simulated character-by-character replies, triangle loader, starter prompts, and logout.
- These changes do not remove the prototype limitations described above.

## Suggested diagrams and flows for the formal architecture document

The sample template calls for logical, use-case, implementation, process, and deployment views; it suggests diagrams in SVG. Use these as proposed diagram deliverables, not as diagrams already present in the repository.

1. **System context diagram (SVG):** Customer/browser, Express application, MongoDB, local sample SQLite/policy files, external model provider, and explicitly missing future bank systems (shown as future integrations).
2. **Logical component/layer diagram (SVG):** UI, HTTP/auth, chat/session service, orchestrator, policy/account specialists, tool/calculation layer, persistence and data sources. Mark in-process versus external dependencies.
3. **Use-case diagram:** Sign in/out, ask policy question, inspect all/specific loans, check dues/eligibility, request explanation, clarify LAN, and escalate.
4. **Sequence diagram — authenticated chat:** Browser -> API middleware -> CIF resolution -> session manager -> orchestrator -> specialist -> tools -> SQLite/policies/MongoDB -> browser.
5. **Sequence diagram — demo login/logout:** Include gating flag, token issuance/verification, Mongo mapping, cookie attributes, expiry, and revocation.
6. **Activity/decision flow — orchestration:** Direct deterministic account path, policy specialist path, account specialist path, follow-up, final response, and escalation branch.
7. **Data-flow / trust-boundary diagram:** CIF, LAN, session token, conversation/transcript, tool results, and escalation snapshot; highlight where personal/financial data is stored and processed.
8. **Deployment diagram (current and target separately):** Current single-process local prototype; target deployment must be supplied/approved and should show TLS termination, secret manager, approved identity provider, MongoDB, bank service APIs, model egress, network zones, and monitoring.
9. **Data model/ER diagram:** Customer, loans, installments, ledger, tickets, policy rules; separate Mongo auth mapping, session, message, escalation records.
10. **Failure/sequence flow:** MongoDB unavailable, model/tool timeout, invalid/expired cookie, unknown LAN, and escalation persistence failure. Specify which errors reach the user and which are logged.

## Questions to resolve before a formal architecture is approved

- What is the target runtime/deployment platform and network topology?
- Which identity provider, MFA, customer/account authorization model, and session lifetime are approved?
- Which production banking APIs are authoritative for balances, payment due, ledger, eligibility, policies, and service requests?
- Should the application only advise, or eventually submit servicing requests? Which actions require human approval?
- What is the approved policy source of truth, content owner, effective-date handling, and retrieval/evaluation approach?
- What conversation, account, and escalation data may be stored; for how long; who can access it; and what deletion/redaction rules apply?
- Is storing the full session snapshot on escalation necessary, or should a minimized event/case reference be used?
- What are availability, latency, throughput, model cost, and recovery objectives?
- Which model/provider is approved, and what are the model's data retention, region, and egress constraints?
- What audit, compliance, threat-model, accessibility, localization, and operational approval processes apply?
