import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { getDirectLoanAccountResponse } from "../src/agents/loanAccountExplainerAgent";
import { getLoanAccountFollowUpQuestion } from "../src/orchestrator/loanAccountFollowUp";
import { createAccountServicingTools } from "../src/tools/accountServicingTools";

test("account tool schemas require every property for strict function calling", () => {
  for (const accountTool of createAccountServicingTools("CIF10001")) {
    const schema = z.toJSONSchema(accountTool.schema);
    const properties = Object.keys(
      (schema.properties ?? {}) as Record<string, unknown>,
    ).sort();
    const required = [...(schema.required ?? [])].sort();

    assert.deepEqual(required, properties, accountTool.name);
  }
});

test("explains a recorded deferment as the cause of a tenure extension", async () => {
  const response = await getDirectLoanAccountResponse(
    "Why did my loan tenure move out by a month?",
    "CIF10011",
  );

  assert.ok(response);
  assert.equal(response.intent, "loan_tenure_explanation");
  assert.match(response.message, /EMI deferment on 2026-11-20/);
  assert.match(response.message, /Rs 1,960/);
  assert.match(response.message, /EMI stays Rs 10,108/);
  assert.match(response.message, /tenure was extended/);
  assert.match(response.message, /\[DEF-02\]/);
});

test("continues a pending account question when the customer supplies a LAN", async () => {
  const question = getLoanAccountFollowUpQuestion(
    [
      { role: "user", content: "Why did my loan tenure move out by a month?" },
      {
        role: "assistant",
        content: "Please provide your loan account number (LAN).",
      },
    ],
    "lan: LN-2025-5566778",
  );

  assert.ok(question);
  assert.match(question, /Why did my loan tenure move out by a month/);
  assert.match(question, /LN-2025-5566778/);

  const response = await getDirectLoanAccountResponse(question, "CIF10011");
  assert.ok(response);
  assert.equal(response.intent, "loan_tenure_explanation");
  assert.match(response.message, /tenure was extended/);
});

test("reports an unknown LAN as not found instead of a request-format error", async () => {
  const response = await getDirectLoanAccountResponse(
    "Show my loan details: LN-2021-3310982",
    "CIF10001",
  );

  assert.ok(response);
  assert.match(response.message, /couldn't find loan account/i);
  assert.doesNotMatch(response.message, /technical|format error/i);
});

test("preserves direct lookup for a valid LAN", async () => {
  const response = await getDirectLoanAccountResponse(
    "Get my loan details: LN-2024-7731094",
    "CIF10002",
  );

  assert.ok(response);
  assert.equal(response.intent, "loan_details");
  assert.match(response.message, /auto loan/i);
  assert.match(response.message, /Outstanding principal: Rs 4,94,163/);
});

test("preserves the all-loans overview for customers with multiple loans", async () => {
  const response = await getDirectLoanAccountResponse(
    "Show me a brief overview of all my loans.",
    "CIF10008",
  );

  assert.ok(response);
  assert.equal(response.intent, "loan_overview");
  assert.match(response.message, /2 loan\(s\)/);
  assert.match(response.message, /HOME loan/);
  assert.match(response.message, /PERSONAL loan/);
});

test("does not reuse a LAN when the previous assistant turn did not ask for one", () => {
  const question = getLoanAccountFollowUpQuestion(
    [
      { role: "user", content: "What is my next payment?" },
      { role: "assistant", content: "Your next EMI is due on January 5." },
    ],
    "Also, LN-2025-5566778",
  );

  assert.equal(question, null);

  const informationalMention = getLoanAccountFollowUpQuestion(
    [
      { role: "user", content: "What is an LAN?" },
      { role: "assistant", content: "A LAN is a loan account number." },
    ],
    "LN-2025-5566778",
  );

  assert.equal(informationalMention, null);
});
