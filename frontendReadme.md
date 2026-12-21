# Prototype UI Plan

## Fit to the problem statement

The current backend is a reasonable working prototype for two useful slices of the servicing workflow:

- **Policy and process questions** use the Policy & Process agent and the sample policy rules.
- **Account-specific payment and charge explanations** use the Loan Account Explainer and customer-scoped sample loan records.
- **Login and chat APIs** exist. Demo login checks a sample CIF and email, sets an `HttpOnly` cookie, and chat uses a separate conversation session ID.

This is not yet an end-to-end implementation of every example in `problemStatement.txt`. Personalized modification eligibility is not implemented, and the connected tools do not submit deferment, payment-date, waiver, or modification requests. The bank data and policies are fictional demo data. For a working prototype, build the UI around the two supported query types and clearly avoid promising unsupported decisions or actions. **No additional agent is required before starting the UI.**

## Recommended small implementation

Build a responsive, single-page interface with plain HTML, CSS, and browser JavaScript, served as static assets by the existing Express application. Serving it from the same origin keeps the `HttpOnly` cookie flow simple and avoids adding a frontend framework, proxy, or CORS configuration for this prototype.

### Login screen

- CIF and email fields with basic client-side validation.
- Submit to `POST /api/login` and show a useful error for invalid credentials or disabled demo login.
- On success, switch to chat; do not read or store the auth cookie in JavaScript.
- On page load, call `GET /api/session`. Show chat immediately when the cookie is valid; otherwise show login. A valid cookie reaches the same chat view from `/` or `/chat`.
- Send API requests with same-origin cookies enabled (`credentials: "same-origin"`).

### Chat screen

- A clean, familiar assistant-chat layout: app header, scrollable conversation, distinct user/assistant messages, and a bottom-aligned multiline composer with a send button.
- Send messages to `POST /api/chat`; display the assistant's `response.message`.
- Keep the returned `sessionId` in `sessionStorage` and send it as the `X-Session-Id` header on later messages. On the first message, omit it and use the ID returned by the backend.
- Show pending, empty, network-error, and expired-login states. Disable duplicate submissions while a message is in flight.
- Provide a simple “New conversation” action by clearing the stored chat session ID; the next message will create a fresh conversation.
- Keep the UI honest about the demo: responses use fictional sample data and may explain policy or account history, but do not perform servicing actions or determine personalized modification eligibility.

### Minimal supporting integration

- Add a `public/` directory for the static page, stylesheet, and browser script; serve it from Express without changing orchestration or agent behavior.
- Add a small logout endpoint so the server can clear the `HttpOnly` cookie and revoke its MongoDB mapping (the browser cannot clear it directly). The UI should return to login when the user logs out or receives an authentication-expired response.
- Configure local demo use with `DEMO_AUTH_ENABLED=true` and a `SESSION_TOKEN_SECRET` of at least 32 bytes. Demo CIF/email authentication is not production authentication.

## Build and verify sequence

1. Serve the static UI and verify the login screen loads at the app's local URL.
2. Log in using a valid sample CIF/email pair; verify the cookie is set and invalid credentials show an error.
3. Ask a policy question and an account-specific payment question; verify both responses render and the conversation ID is reused on the next turn.
4. Test a new conversation, logout, and expired/invalid authentication behavior.
5. Run `npm run build` and manually smoke-test the end-to-end browser flow against the local backend.

Keep the first version to login and chat. Do not add a dashboard, loan-management controls, document upload, streaming, or another agent as part of this UI milestone.
