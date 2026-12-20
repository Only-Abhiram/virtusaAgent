import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { tool } from "@langchain/core/tools";
import { z } from "zod";

const databasePath = join(process.cwd(), "bank_data", "data", "loan_bank.db");

function withReadOnlyDatabase<T>(operation: (database: DatabaseSync) => T): T {
  const database = new DatabaseSync(databasePath, { readOnly: true });

  try {
    return operation(database);
  } finally {
    database.close();
  }
}

export function listLoansForCustomer(authenticatedCif: string) {
  return withReadOnlyDatabase((database) => {
    const loans = database
      .prepare(
        `SELECT lan, product, status, rate_type, interest_rate, emi_amount,
                next_emi_date, next_emi_amount, principal_outstanding, dpd
         FROM loans
         WHERE cif = ?
         ORDER BY disbursement_date`,
      )
      .all(authenticatedCif);

    return {
      status: loans.length > 0 ? "ok" : "no_loans",
      loans,
    };
  });
}

export function getLoanAccountEvidence(authenticatedCif: string, loanId: string) {
  return withReadOnlyDatabase((database) => {
    const loans = database
      .prepare(
        `SELECT lan, product, status, rate_type, interest_rate, emi_amount,
                next_emi_date, next_emi_amount, principal_outstanding,
                accrued_interest, overdue_emi_amount, pending_charges,
                total_due_now, dpd, dpd_bucket
         FROM loans
         WHERE cif = ? AND lan = ?`,
      )
      .all(authenticatedCif, loanId);

    if (loans.length === 0) {
      return { status: "not_found" };
    }

    const ledger = database
      .prepare(
        `SELECT event.txn_id, event.date, event.event_type, event.amount,
                event.status, event.reason_code, event.policy_ref, event.description
         FROM ledger AS event
         INNER JOIN loans AS loan ON loan.lan = event.lan
         WHERE loan.cif = ? AND loan.lan = ?
         ORDER BY event.date DESC, event.txn_id DESC
         LIMIT 30`,
      )
      .all(authenticatedCif, loanId);

    const installments = database
      .prepare(
        `SELECT installment.no, installment.due_date, installment.emi,
                installment.principal, installment.interest,
                installment.status, installment.paid_date
         FROM installments AS installment
         INNER JOIN loans AS loan ON loan.lan = installment.lan
         WHERE loan.cif = ? AND loan.lan = ?
         ORDER BY installment.due_date DESC
         LIMIT 12`,
      )
      .all(authenticatedCif, loanId);

    const tickets = database
      .prepare(
        `SELECT ticket_id, type, status, created_date, resolved_date, resolution_note
         FROM tickets
         WHERE cif = ? AND lan = ?
         ORDER BY created_date DESC`,
      )
      .all(authenticatedCif, loanId);

    return {
      status: "ok",
      loan: loans[0],
      ledger,
      installments,
      tickets,
    };
  });
}

export function createLoanAccountTools(authenticatedCif: string) {
  if (!authenticatedCif.trim()) {
    throw new Error("An authenticated customer identity is required.");
  }

  const listCustomerLoansTool = tool(
    async () => JSON.stringify(listLoansForCustomer(authenticatedCif)),
    {
      name: "list_customer_loans",
      description:
        "List the loans belonging to the authenticated customer for this session. Takes no customer ID. Use first to establish which loan the user means.",
      schema: z.object({}),
    },
  );

  const getLoanAccountEvidenceTool = tool(
    async ({ loanId }) =>
      JSON.stringify(getLoanAccountEvidence(authenticatedCif, loanId)),
    {
      name: "get_loan_account_evidence",
      description:
        "Retrieve a loan's summary, recent payment ledger events, installments, and related service tickets. Only returns a loan belonging to the authenticated customer for this session.",
      schema: z.object({
        loanId: z.string().min(2).describe("Loan account number from the customer's loan list."),
      }),
    },
  );

  return [listCustomerLoansTool, getLoanAccountEvidenceTool];
}
