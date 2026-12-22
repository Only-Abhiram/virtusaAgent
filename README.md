# Bharat Bank Loan Servicing Agent

A prototype conversational assistant for answering loan-servicing questions using fictional customer data, sample bank policies, and an Azure OpenAI-compatible model endpoint.

## Problem statement

Loan servicing questions often require an employee to gather information from multiple systems: customer and loan profiles, payment history, charges, policies, eligibility rules, and service requests. Questions such as “Why did my payment change?”, “Can I defer my next payment?”, and “What documents do I need?” require joining those facts and explaining the applicable process.

The problem statement describes an agentic, forward-deployed solution that can investigate servicing workflows, connect to enterprise systems, recommend or execute next steps, and keep people in control of decisions that require judgment or approval. Its intended users include customers, loan-servicing agents, and relationship managers.

This repository is a prototype of that direction, not an enterprise deployment. It demonstrates customer-facing chat, policy retrieval, sample account investigation, and indicative checks. It does not connect to live bank systems or execute servicing actions.

## Current solution

The Express application serves a browser-based Bharat Bank login and chat interface. Authenticated messages go through a LangChain orchestrator, which routes general policy questions to the **Policy & Process** specialist and customer-specific questions to the **Loan Account & Servicing** specialist. The account specialist uses CIF-scoped tools, calculations, and policy lookups; selected account explanations are handled deterministically from sample ledger evidence.

```text
Browser
  -> Express API and demo-cookie authentication
  -> MongoDB conversation/session persistence
  -> Orchestrator
       -> Policy & Process specialist -> local policy documents
       -> Loan Account specialist -> read-only SQLite tools/calculations
  -> Response and updated conversation state
```

### What the prototype can answer

- General questions about sample loan policies, processes, fees, and document requirements.
- Sample account overviews and details, next EMI, amounts due, payment/charge history, mandates, and service tickets.
- Indicative checks for deferment, payment-date change, waiver, restructuring, and new-loan eligibility, plus EMI, foreclosure, and part-prepayment estimates.
- Selected explanations of account changes using sample ledger events and supporting policy rules.

Tool checks and estimates are **not approvals**. The prototype does not pay, defer, modify, or otherwise change a loan, submit a request, or create a human-serviced case. `ESCALATE` records an event in MongoDB; it does not notify an employee.

### Main components

- `public/` — static login and chat UI.
- `src/index.ts` — Express routes, static hosting, and API authentication.
- `src/orchestrator/` and `src/agents/` — structured orchestration and the two specialists.
- `src/tools/` — CIF-scoped account reads, calculations, and policy search.
- `src/sessionManagement/`, `src/messageManager/`, and `src/db/` — MongoDB sessions, messages, authentication mappings, and escalation events.
- `bank_data/data/loan_bank.db` — local SQLite sample customer and loan records, opened read-only by account tools.
- `bank_data/policies/` — local Markdown policy rules, searched by keyword scoring and exact rule ID (not vector RAG).
- `tests/` — focused account-handling and tool-schema regression tests.

The sample data is fictional and frozen as of **2026-12-16**. Login verifies a CIF/email pair against that local data. Never connect real customer information to this prototype.

## Setup

### Prerequisites

- Git.
- Node.js 22.13 or newer and npm. Account tools use Node's built-in `node:sqlite`.
- A MongoDB instance reachable from the application. Start it separately or use a MongoDB Atlas connection; this project does not start MongoDB for you.
- An Azure OpenAI-compatible endpoint and API key with the configured `gpt-4.1-mini` deployment and strict tool/function-calling support.

### Clone and install

Run these commands in PowerShell:

```powershell
git clone https://github.com/Only-Abhiram/virtusaAgent.git
cd virtusaAgent
npm install
Copy-Item .env.example .env
```

On macOS/Linux, use the same `git clone`, `cd`, and `npm install` commands, then run `cp .env.example .env`.

### Configure `.env`

Edit `.env` and set the following values:

| Variable | Purpose |
|---|---|
| `MONGODB_URI` | MongoDB connection URI. Required. |
| `MONGODB_DB` | Database name; the sample uses `loanAgent`. |
| `NODE_ENV` | Use `development` for local demo login. |
| `AZURE_ENDPOINT` | Azure OpenAI-compatible API base endpoint. Required for model-backed questions. |
| `AZURE_API_KEY` | API key for the configured endpoint. Keep private. |
| `DEMO_AUTH_ENABLED` | Set to `true` for local CIF/email demo login. Login is disabled in production. |
| `SESSION_TOKEN_SECRET` | Random secret of at least 32 bytes for signing session tokens. |
| `PORT` | Optional HTTP port; defaults to `3000`. |

Generate a local session-token secret in PowerShell and copy its output into `SESSION_TOKEN_SECRET`:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

The generated value is 64 hexadecimal characters (32 random bytes). Do not commit `.env` or share its secrets. For demo login, use a CIF/email pair that matches a record in the fictional `customers` table; credentials are not reproduced in this README.

### Build, test, and start

Run the regression tests and build the TypeScript backend:

```powershell
npm test
npm run build
```

Start the development server:

```powershell
npm run dev
```

Or start the compiled server after building:

```powershell
npm start
```

Open `http://localhost:3000` (or the port configured in `PORT`). The frontend is served by the backend from the same origin. Keep the server running while using the UI.

Useful endpoints:

- `GET /api/health` — basic process liveness response; it does not verify every dependency.
- `POST /api/login` — demo CIF/email login.
- `GET /api/session` — checks the current cookie session.
- `POST /api/chat` — sends a chat message; subsequent turns use the returned session ID in `X-Session-Id`.
- `POST /api/logout` — revokes the demo session and clears the cookie.

### Troubleshooting

- **Missing `MONGODB_URI` or connection errors:** check `.env`, confirm MongoDB is running/reachable, and verify the URI and database access.
- **Missing Azure settings or model errors:** check `AZURE_ENDPOINT`, `AZURE_API_KEY`, and that the endpoint exposes the configured model with strict tool/function-calling support.
- **Demo login disabled:** use `NODE_ENV=development` and `DEMO_AUTH_ENABLED=true`; demo login is deliberately disabled in production.
- **Invalid demo credentials:** the CIF and email must match the same customer in the included sample SQLite database.
- **Session-secret error:** set `SESSION_TOKEN_SECRET` to at least 32 bytes.
- **Node SQLite warning:** `node:sqlite` may emit an experimental-feature warning depending on the Node release; this warning alone does not mean the server failed to start.

`npm test` uses the local sample database and does not require MongoDB or model credentials. Running the web app requires MongoDB; model-backed questions also require the Azure settings.

## Security and prototype limitations

- Demo CIF/email login is not bank-grade authentication and is disabled when `NODE_ENV=production`.
- The HMAC session cookie is HttpOnly and expires after 30 minutes; the CIF is resolved server-side and account reads are scoped to it.
- Account tools are read-only and query the local sample database. No live core-banking, payment, bureau, document, CRM, or case-management integration exists.
- Model output and eligibility calculations are not authoritative. Policies, criteria, and data must be validated against approved bank sources before real use.
- Conversation state and escalation snapshots are stored in MongoDB. Define production retention, access control, encryption, and data-minimization requirements before deployment.
- Backend logs use structured events. Some operation failures also print raw error objects; treat logs as potentially sensitive and sanitize that output before production.

For the full current architecture, risks, data flows, and suggested diagrams, see [`totolInfo.md`](totolInfo.md). The original requirements are in [`problemStatement.txt`](problemStatement.txt), and the tool inventory is in [`toolsInfo.md`](toolsInfo.md).
