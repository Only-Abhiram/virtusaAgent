import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { tool } from "@langchain/core/tools";
import { z } from "zod";
import {
  assessNewLoanEligibility,
  calculateEmi,
  calculateForeclosureQuote,
  calculatePartPrepayment,
  LoanProduct,
  PrepaymentOption,
  rateForProduct,
  SAMPLE_AS_OF_DATE,
} from "./loanCalculations";

const databasePath = join(process.cwd(), "bank_data", "data", "loan_bank.db");

type LoanRecord = {
  lan: string;
  product: LoanProduct;
  status: string;
  interest_rate: number;
  sanctioned_amount: number;
  processing_fee: number;
  gst_on_fee: number;
  net_disbursed: number;
  tenure_months: number;
  total_installments: number;
  first_emi_date: string;
  emi_amount: number;
  dpd: number;
  dpd_bucket: string;
  principal_outstanding: number;
  accrued_interest: number;
  overdue_emi_amount: number;
  pending_charges: number;
  total_due_now: number;
  emis_paid: number;
  emis_remaining: number;
  next_emi_date: string;
  next_emi_amount: number;
  deferment_used: number;
  lock_in_months: number;
  mandate_mode: string | null;
  mandate_status: string | null;
};

type LoanSelection =
  | { status: "ok"; loan: LoanRecord }
  | { status: "no_loans" }
  | { status: "loan_not_found" }
  | {
      status: "loan_selection_required";
      loans: Array<{
        loanAccountNumber: string;
        product: LoanProduct;
        status: string;
      }>;
    };

type CustomerProfile = {
  age: number;
  employment_type: string;
  monthly_net_income: number;
  cibil_score: number;
  cibil_last_updated: string;
  other_monthly_emi_obligations: number;
};

const loanColumns = `lan, product, status, interest_rate, sanctioned_amount,
  processing_fee, gst_on_fee, net_disbursed, tenure_months, total_installments,
  first_emi_date, emi_amount, dpd, dpd_bucket, principal_outstanding,
  accrued_interest, overdue_emi_amount, pending_charges, total_due_now,
  emis_paid, emis_remaining, next_emi_date, next_emi_amount, deferment_used,
  lock_in_months, mandate_mode, mandate_status`;

function withReadOnlyDatabase<T>(operation: (database: DatabaseSync) => T): T {
  const database = new DatabaseSync(databasePath, { readOnly: true });
  try {
    return operation(database);
  } finally {
    database.close();
  }
}

function getOwnedLoans(database: DatabaseSync, cif: string): LoanRecord[] {
  return database
    .prepare(
      `SELECT ${loanColumns}
       FROM loans
       WHERE cif = ?
       ORDER BY disbursement_date`,
    )
    .all(cif) as LoanRecord[];
}

function normalizeLoanId(cif: string, loanId?: string): string | undefined {
  const normalized = loanId?.trim();
  return normalized && normalized.toUpperCase() !== cif.toUpperCase()
    ? normalized
    : undefined;
}

function selectLoan(
  database: DatabaseSync,
  cif: string,
  requestedLoanId?: string,
): LoanSelection {
  const loanId = normalizeLoanId(cif, requestedLoanId);
  if (loanId) {
    const loan = database
      .prepare(`SELECT ${loanColumns} FROM loans WHERE cif = ? AND lan = ?`)
      .get(cif, loanId) as LoanRecord | undefined;
    return loan ? { status: "ok", loan } : { status: "loan_not_found" };
  }

  const loans = getOwnedLoans(database, cif);
  if (loans.length === 0) return { status: "no_loans" };
  if (loans.length > 1) {
    return {
      status: "loan_selection_required",
      loans: loans.map(({ lan, product, status }) => ({
        loanAccountNumber: lan,
        product,
        status,
      })),
    };
  }
  return { status: "ok", loan: loans[0] };
}

function getCustomerProfile(
  database: DatabaseSync,
  cif: string,
): CustomerProfile | undefined {
  return database
    .prepare(
      `SELECT age, employment_type, monthly_net_income, cibil_score,
              cibil_last_updated, other_monthly_emi_obligations
       FROM customers
       WHERE cif = ?`,
    )
    .get(cif) as CustomerProfile | undefined;
}

export function getMyLoans(cif: string) {
  return withReadOnlyDatabase((database) => {
    const loans = getOwnedLoans(database, cif);
    return {
      status: loans.length > 0 ? "ok" : "no_loans",
      asOfDate: SAMPLE_AS_OF_DATE,
      loans: loans.map((loan) => ({
        loanAccountNumber: loan.lan,
        loanType: loan.product,
        status: loan.status,
        interestRate: loan.interest_rate,
        emiAmount: loan.emi_amount,
        nextEmiDate: loan.next_emi_date,
        nextEmiAmount: loan.next_emi_amount,
        principalOutstanding: loan.principal_outstanding,
        emisPaid: loan.emis_paid,
        emisRemaining: loan.emis_remaining,
        dpd: loan.dpd,
        totalDueNow: loan.total_due_now,
      })),
    };
  });
}

export function getMyLoanDetails(cif: string, loanId?: string) {
  return withReadOnlyDatabase((database) => {
    const selection = selectLoan(database, cif, loanId);
    if (selection.status !== "ok") return selection;

    const { loan } = selection;
    return {
      status: "ok",
      loanAccountNumber: loan.lan,
      product: loan.product,
      accountStatus: loan.status,
      interestRate: loan.interest_rate,
      sanctionedAmount: loan.sanctioned_amount,
      processingFee: loan.processing_fee,
      gstOnFee: loan.gst_on_fee,
      netDisbursed: loan.net_disbursed,
      tenureMonths: loan.tenure_months,
      totalInstallments: loan.total_installments,
      principalOutstanding: loan.principal_outstanding,
      accruedInterest: loan.accrued_interest,
      emisPaid: loan.emis_paid,
      emisRemaining: loan.emis_remaining,
      emiAmount: loan.emi_amount,
      dpd: loan.dpd,
      dpdBucket: loan.dpd_bucket,
      nextEmiDate: loan.next_emi_date,
      nextEmiAmount: loan.next_emi_amount,
      asOfDate: SAMPLE_AS_OF_DATE,
    };
  });
}

export function getNextEmi(cif: string, loanId?: string) {
  return withReadOnlyDatabase((database) => {
    const selection = selectLoan(database, cif, loanId);
    if (selection.status !== "ok") return selection;
    const installment = database
      .prepare(
        `SELECT no, due_date, emi
         FROM installments
         WHERE lan = ? AND status = 'UPCOMING'
         ORDER BY no
         LIMIT 1`,
      )
      .get(selection.loan.lan);
    return installment
      ? { status: "ok", loanAccountNumber: selection.loan.lan, installment }
      : { status: "no_upcoming_emi", loanAccountNumber: selection.loan.lan };
  });
}

export function getDueSummary(cif: string, loanId?: string) {
  return withReadOnlyDatabase((database) => {
    const selection = selectLoan(database, cif, loanId);
    if (selection.status !== "ok") return selection;
    const { loan } = selection;
    const missedInstallments = database
      .prepare(
        `SELECT no, due_date, emi
         FROM installments
         WHERE lan = ? AND status = 'MISSED'
         ORDER BY no`,
      )
      .all(loan.lan);
    return {
      status: "ok",
      loanAccountNumber: loan.lan,
      accountStatus: loan.status,
      dpd: loan.dpd,
      dpdBucket: loan.dpd_bucket,
      overdueEmiAmount: loan.overdue_emi_amount,
      pendingCharges: loan.pending_charges,
      totalDueNow: loan.total_due_now,
      missedInstallments,
      asOfDate: SAMPLE_AS_OF_DATE,
    };
  });
}

export function getTransactions(cif: string, loanId?: string, limit = 6) {
  return withReadOnlyDatabase((database) => {
    const selection = selectLoan(database, cif, loanId);
    if (selection.status !== "ok") return selection;
    const transactions = database
      .prepare(
        `SELECT txn_id, date, event_type, amount, status, reason_code, policy_ref, description
         FROM ledger
         WHERE lan = ? AND event_type IN ('EMI_PAID', 'EMI_BOUNCED', 'EMI_DEFERRED')
         ORDER BY date DESC, txn_id DESC
         LIMIT ?`,
      )
      .all(selection.loan.lan, limit);
    return { status: "ok", loanAccountNumber: selection.loan.lan, transactions };
  });
}

export function getCharges(cif: string, loanId?: string, pendingOnly = false) {
  return withReadOnlyDatabase((database) => {
    const selection = selectLoan(database, cif, loanId);
    if (selection.status !== "ok") return selection;
    const charges = database
      .prepare(
        `SELECT txn_id, date, event_type, amount, status, reason_code, policy_ref, description
         FROM ledger
         WHERE lan = ?
           AND event_type IN ('PROCESSING_FEE', 'BOUNCE_CHARGE', 'LATE_PAYMENT_CHARGE', 'DEFERMENT_FEE')
           ${pendingOnly ? "AND status = 'PENDING'" : ""}
         ORDER BY date DESC, txn_id DESC`,
      )
      .all(selection.loan.lan);
    return { status: "ok", loanAccountNumber: selection.loan.lan, charges };
  });
}

export function getLedger(cif: string, loanId?: string, limit = 30) {
  return withReadOnlyDatabase((database) => {
    const selection = selectLoan(database, cif, loanId);
    if (selection.status !== "ok") return selection;
    const events = database
      .prepare(
        `SELECT txn_id, date, event_type, amount, status, reason_code, policy_ref, description
         FROM ledger
         WHERE lan = ?
         ORDER BY date DESC, txn_id DESC
         LIMIT ?`,
      )
      .all(selection.loan.lan, limit);
    return { status: "ok", loanAccountNumber: selection.loan.lan, events };
  });
}

export function getMandate(cif: string, loanId?: string) {
  return withReadOnlyDatabase((database) => {
    const selection = selectLoan(database, cif, loanId);
    if (selection.status !== "ok") return selection;
    return {
      status: "ok",
      loanAccountNumber: selection.loan.lan,
      mandateMode: selection.loan.mandate_mode,
      mandateStatus: selection.loan.mandate_status,
      active: selection.loan.mandate_status === "ACTIVE",
    };
  });
}

export function getTickets(cif: string, loanId?: string) {
  return withReadOnlyDatabase((database) => {
    const scopedLoanId = normalizeLoanId(cif, loanId);
    if (scopedLoanId) {
      const selection = selectLoan(database, cif, scopedLoanId);
      if (selection.status !== "ok") return selection;
    }

    const tickets = database
      .prepare(
        `SELECT ticket_id, lan, type, status, created_date, resolved_date, resolution_note
         FROM tickets
         WHERE cif = ? ${scopedLoanId ? "AND lan = ?" : ""}
         ORDER BY created_date DESC`,
      )
      .all(...(scopedLoanId ? [cif, scopedLoanId] : [cif]));
    return { status: "ok", tickets };
  });
}

export function checkDefermentEligibility(cif: string, loanId?: string) {
  return withReadOnlyDatabase((database) => {
    const selection = selectLoan(database, cif, loanId);
    if (selection.status !== "ok") return selection;
    const { loan } = selection;
    const reasons: string[] = [];
    if (loan.product !== "PERSONAL" && loan.product !== "AUTO") {
      reasons.push("Deferment is available only for Personal and Auto loans.");
    }
    if (loan.emis_paid < 6) {
      reasons.push(`At least 6 EMIs must be paid; paid so far: ${loan.emis_paid}.`);
    }
    if (loan.dpd > 0) reasons.push("The loan must have no overdue EMI (DPD = 0).");
    if (loan.deferment_used) reasons.push("Deferment has already been used once on this loan.");
    if (loan.status === "CLOSED" || loan.status === "NPA") {
      reasons.push(`The loan status is ${loan.status}.`);
    }
    const existingRequests = database
      .prepare(
        `SELECT ticket_id, status, created_date
         FROM tickets
         WHERE cif = ? AND lan = ?
           AND type LIKE '%DEFERMENT%'
           AND status != 'RESOLVED'
         ORDER BY created_date DESC`,
      )
      .all(cif, loan.lan);
    return {
      status: "ok",
      loanAccountNumber: loan.lan,
      eligible: reasons.length === 0,
      reasons,
      feeIncludingGst: 1180,
      maxMonths: 3,
      requestBeforeDueDays: 7,
      existingRequests,
      policyIds: ["DEF-01", "DEF-02", "DEF-03"],
      asOfDate: SAMPLE_AS_OF_DATE,
    };
  });
}

export function checkPaymentDateChangeEligibility(cif: string, loanId?: string) {
  return withReadOnlyDatabase((database) => {
    const selection = selectLoan(database, cif, loanId);
    if (selection.status !== "ok") return selection;
    const { loan } = selection;
    const cutoff = new Date(`${SAMPLE_AS_OF_DATE}T00:00:00Z`);
    cutoff.setUTCDate(cutoff.getUTCDate() - 365);
    const priorRequest = database
      .prepare(
        `SELECT ticket_id, status, created_date
         FROM tickets
         WHERE cif = ? AND lan = ?
           AND (type LIKE '%DATE_CHANGE%' OR type LIKE '%DUE_DATE%')
           AND created_date >= ?
         ORDER BY created_date DESC
         LIMIT 1`,
      )
      .get(cif, loan.lan, cutoff.toISOString().slice(0, 10));
    const reasons: string[] = [];
    if (loan.dpd > 0) reasons.push("The account must have no overdue EMI (DPD 0).");
    if (priorRequest) reasons.push("A payment-date change request was made in the last 12 months.");
    return {
      status: "ok",
      loanAccountNumber: loan.lan,
      canRequest: reasons.length === 0,
      reasons,
      fee: 0,
      noticeBeforeDueDateWorkingDays: 7,
      processingTimeWorkingDays: 3,
      priorRequest: priorRequest ?? null,
      policyIds: ["REP-03"],
      asOfDate: SAMPLE_AS_OF_DATE,
    };
  });
}

export function checkRestructuringEligibility(cif: string, loanId?: string) {
  return withReadOnlyDatabase((database) => {
    const selection = selectLoan(database, cif, loanId);
    if (selection.status !== "ok") return selection;
    const { loan } = selection;
    const inSmaWindow = loan.dpd >= 31 && loan.dpd <= 90;
    const productMayRequestRelief = loan.product === "HOME" || inSmaWindow;
    const openRequests = database
      .prepare(
        `SELECT ticket_id, type, status, created_date
         FROM tickets
         WHERE cif = ? AND lan = ?
           AND type LIKE '%RESTRUCT%'
           AND status != 'RESOLVED'
         ORDER BY created_date DESC`,
      )
      .all(cif, loan.lan);
    const fee = Math.round(loan.principal_outstanding * 0.005);
    const gst = Math.round(fee * 0.18);

    return {
      status: "ok",
      loanAccountNumber: loan.lan,
      mayApplyForReview: productMayRequestRelief,
      basis: loan.product === "HOME" ? "HOME_LOAN" : inSmaWindow ? loan.dpd_bucket : "OUTSIDE_SMA_1_2",
      hardshipDocumentsRequired: true,
      hardshipDocuments: [
        "Evidence of job loss, medical hardship, or business loss",
        "Last 6 months of bank statements",
      ],
      decisionWithinWorkingDays: 15,
      fee,
      gstOnFee: gst,
      totalFee: fee + gst,
      bureauImpact: "A restructured account is reported to credit bureaus.",
      approvalGuaranteed: false,
      openRequests,
      policyIds: ["DEF-05"],
      asOfDate: SAMPLE_AS_OF_DATE,
    };
  });
}

export function checkWaiverEligibility(cif: string, loanId?: string) {
  return withReadOnlyDatabase((database) => {
    const selection = selectLoan(database, cif, loanId);
    if (selection.status !== "ok") return selection;
    const { loan } = selection;
    const pending = database
      .prepare(
        `SELECT COALESCE(SUM(amount), 0) AS waivableAmount
         FROM ledger
         WHERE lan = ?
           AND status = 'PENDING'
           AND event_type IN ('BOUNCE_CHARGE', 'LATE_PAYMENT_CHARGE')`,
      )
      .get(loan.lan) as { waivableAmount: number };
    const cutoff = new Date(`${SAMPLE_AS_OF_DATE}T00:00:00Z`);
    cutoff.setUTCDate(cutoff.getUTCDate() - 365);
    const previousApproval = database
      .prepare(
        `SELECT ticket_id
         FROM tickets
         WHERE lan = ?
           AND type LIKE '%WAIVER%'
           AND status = 'RESOLVED'
           AND resolution_note LIKE 'Approved%'
           AND resolved_date >= ?
         LIMIT 1`,
      )
      .get(loan.lan, cutoff.toISOString().slice(0, 10));
    const openRequests = database
      .prepare(
        `SELECT ticket_id, status, created_date
         FROM tickets
         WHERE cif = ? AND lan = ?
           AND type LIKE '%WAIVER%'
           AND status != 'RESOLVED'
         ORDER BY created_date DESC`,
      )
      .all(cif, loan.lan);
    const reasons: string[] = [];
    if (!pending.waivableAmount) reasons.push("There are no pending bounce or late-payment charges.");
    if (loan.dpd > 30) reasons.push(`DPD is ${loan.dpd}; waiver consideration requires DPD <= 30.`);
    if (previousApproval) reasons.push("A waiver was already approved in the last 12 months.");
    return {
      status: "ok",
      loanAccountNumber: loan.lan,
      eligibleToRequest: reasons.length === 0,
      reasons,
      waivableAmount: pending.waivableAmount,
      conditions: [
        "Pay the overdue EMI in full first.",
        "Waiver approval is subject to review and is not automatic.",
      ],
      openRequests,
      policyIds: ["FEE-07"],
      asOfDate: SAMPLE_AS_OF_DATE,
    };
  });
}

export function getForeclosureQuote(cif: string, loanId?: string) {
  return withReadOnlyDatabase((database) => {
    const selection = selectLoan(database, cif, loanId);
    if (selection.status !== "ok") return selection;
    const { loan } = selection;
    if (loan.status === "CLOSED") {
      return { status: "closed_loan", loanAccountNumber: loan.lan };
    }
    const lastInstallment = database
      .prepare(
        `SELECT MAX(due_date) AS dueDate
         FROM installments
         WHERE lan = ? AND status IN ('PAID', 'DEFERRED')`,
      )
      .get(loan.lan) as { dueDate: string | null };
    const educationMoratorium =
      loan.product === "EDUCATION" && loan.status === "MORATORIUM";
    const quote = calculateForeclosureQuote({
      product: loan.product,
      principalOutstanding: loan.principal_outstanding,
      annualRate: loan.interest_rate,
      lastInstallmentDate: educationMoratorium
        ? SAMPLE_AS_OF_DATE
        : lastInstallment.dueDate ?? loan.first_emi_date,
      pendingCharges: loan.pending_charges,
      accruedInterest: educationMoratorium ? loan.accrued_interest : undefined,
    });
    return {
      status: "ok",
      loanAccountNumber: loan.lan,
      lockInMonths: loan.lock_in_months,
      ...quote,
      policyIds: ["PRE-02"],
    };
  });
}

export function simulatePartPrepayment(
  cif: string,
  loanId: string | undefined,
  amount: number,
  option: PrepaymentOption,
) {
  return withReadOnlyDatabase((database) => {
    const selection = selectLoan(database, cif, loanId);
    if (selection.status !== "ok") return selection;
    const { loan } = selection;
    const minimumAmount = Math.max(10_000, loan.emi_amount);
    return {
      status: "ok",
      loanAccountNumber: loan.lan,
      policyConditions: {
        eligibleAfterSixPaidEmis: loan.emis_paid >= 6,
        noOverdueEmi: loan.dpd === 0,
        minimumAmount,
        meetsMinimumAmount: amount >= minimumAmount,
      },
      ...calculatePartPrepayment(
        loan.product,
        loan.principal_outstanding,
        loan.interest_rate,
        loan.emis_remaining,
        loan.emi_amount,
        amount,
        option,
      ),
      policyIds: ["PRE-01"],
    };
  });
}

export function quoteEmi(
  cif: string,
  product: LoanProduct,
  amount: number,
  tenureMonths: number,
) {
  return withReadOnlyDatabase((database) => {
    const profile = getCustomerProfile(database, cif);
    if (!profile) return { status: "customer_profile_not_found" };
    const rate = rateForProduct(product, profile.cibil_score);
    if (rate === null) {
      return { status: "no_available_rate", product, cibilScore: profile.cibil_score };
    }
    const emi = calculateEmi(amount, rate, tenureMonths);
    return {
      status: "ok",
      product,
      cibilScore: profile.cibil_score,
      annualRatePercent: rate,
      emi,
      totalInterest: emi * tenureMonths - amount,
      policyIds: ["RATE-01", "RATE-02", "RATE-03"],
    };
  });
}

export function checkNewLoanEligibility(
  cif: string,
  input: {
    product: LoanProduct;
    tenureMonths: number;
    requestedAmount?: number;
    propertyValue?: number;
    vehiclePrice?: number;
    vehicleNew?: boolean;
  },
) {
  return withReadOnlyDatabase((database) => {
    const profile = getCustomerProfile(database, cif);
    if (!profile) return { status: "customer_profile_not_found" };
    if (input.product === "EDUCATION") {
      return {
        status: "needs_more_information",
        missingInformation: [
          "Co-applicant age is not present in the sample customer profile.",
        ],
        policyIds: ["ELIG-04", "ELIG-05"],
      };
    }
    const existing = database
      .prepare(
        `SELECT COALESCE(SUM(emi_amount), 0) AS emiAmount
         FROM loans
         WHERE cif = ? AND status != 'CLOSED'`,
      )
      .get(cif) as { emiAmount: number };
    const assessment = assessNewLoanEligibility({
      product: input.product,
      age: profile.age,
      monthlyIncome: profile.monthly_net_income,
      employmentType: profile.employment_type,
      cibilScore: profile.cibil_score,
      existingEmi: profile.other_monthly_emi_obligations + existing.emiAmount,
      tenureMonths: input.tenureMonths,
      requestedAmount: input.requestedAmount,
      propertyValue: input.propertyValue,
      vehiclePrice: input.vehiclePrice,
      vehicleNew: input.vehicleNew,
    });
    return {
      status: "ok",
      ...assessment,
      cibilLastUpdated: profile.cibil_last_updated,
      policyIds: ["ELIG-01", "ELIG-02", "ELIG-03", "ELIG-04", "ELIG-05", "ELIG-07"],
    };
  });
}

export function createAccountServicingTools(authenticatedCif: string) {
  if (!authenticatedCif.trim()) {
    throw new Error("An authenticated customer identity is required.");
  }

  const loanSelector = z.object({
    loanAccountNumber: z.string().min(2).optional().describe(
      "The customer's exact loan account number (LAN). LAN, loan account number, and loan ID mean the same thing. Use a number the user supplied unchanged; omit to select automatically or list all loans.",
    ),
  });
  const product = z.enum(["PERSONAL", "HOME", "AUTO", "EDUCATION"]);

  return [
    tool(async () => JSON.stringify(getMyLoans(authenticatedCif)), {
      name: "list_loans",
      description:
        "List ALL loans belonging to the authenticated customer, with product, balance, EMI paid/remaining, next payment date/amount, and due total. Use for requests such as 'all my loans', 'all loan types', or 'next payments for all my loans'; do not ask which fields they want. The CIF is already bound.",
      schema: z.object({}),
    }),
    tool(
      async ({ loanAccountNumber }) =>
        JSON.stringify(getMyLoanDetails(authenticatedCif, loanAccountNumber)),
      {
        name: "get_loan_details",
        description:
          "Get balance, EMI counts, rate, disbursed amount, and status. The loanAccountNumber argument is the loan account number/LAN itself; do not request a second ID. Selects a single owned loan automatically if omitted.",
        schema: loanSelector,
      },
    ),
    tool(
      async ({ loanAccountNumber }) =>
        JSON.stringify(getNextEmi(authenticatedCif, loanAccountNumber)),
      {
        name: "get_next_emi",
        description:
          "Get the next upcoming EMI amount and due date. Pass a user-provided loan account number/LAN unchanged as loanAccountNumber; do not ask for another identifier.",
        schema: loanSelector,
      },
    ),
    tool(
      async ({ loanAccountNumber }) =>
        JSON.stringify(getDueSummary(authenticatedCif, loanAccountNumber)),
      {
        name: "get_due_summary",
        description:
          "Get exact total due today, overdue EMIs, pending charges, DPD and account status. Pass a provided loan account number/LAN unchanged; if omitted, selects a single loan or returns choices.",
        schema: loanSelector,
      },
    ),
    tool(
      async ({ loanAccountNumber, limit }) =>
        JSON.stringify(getTransactions(authenticatedCif, loanAccountNumber, limit)),
      {
        name: "get_transactions",
        description: "Get recent paid, bounced, or deferred EMI events.",
        schema: loanSelector.extend({
          limit: z.number().int().min(1).max(30).optional().default(6),
        }),
      },
    ),
    tool(
      async ({ loanAccountNumber, pendingOnly }) =>
        JSON.stringify(getCharges(authenticatedCif, loanAccountNumber, pendingOnly)),
      {
        name: "get_charges",
        description:
          "Get charge amounts, dates, status, reason codes, and policy references.",
        schema: loanSelector.extend({
          pendingOnly: z.boolean().optional().default(false),
        }),
      },
    ),
    tool(
      async ({ loanAccountNumber, limit }) =>
        JSON.stringify(getLedger(authenticatedCif, loanAccountNumber, limit)),
      {
        name: "get_ledger",
        description:
          "Get recent account events with amounts, reason codes, and policy references.",
        schema: loanSelector.extend({
          limit: z.number().int().min(1).max(30).optional().default(30),
        }),
      },
    ),
    tool(
      async ({ loanAccountNumber }) =>
        JSON.stringify(getMandate(authenticatedCif, loanAccountNumber)),
      {
        name: "get_mandate",
        description: "Check payment mandate mode and active/expired status.",
        schema: loanSelector,
      },
    ),
    tool(
      async ({ loanAccountNumber }) =>
        JSON.stringify(getTickets(authenticatedCif, loanAccountNumber)),
      {
        name: "get_tickets",
        description: "List service request IDs, types, dates, and statuses for the customer.",
        schema: loanSelector,
      },
    ),
    tool(
      async ({ loanAccountNumber }) =>
        JSON.stringify(checkDefermentEligibility(authenticatedCif, loanAccountNumber)),
      {
        name: "check_deferment_eligibility",
        description:
          "Check sample-policy criteria for requesting EMI deferment. This does not submit or approve a request.",
        schema: loanSelector,
      },
    ),
    tool(
      async ({ loanAccountNumber }) =>
        JSON.stringify(checkPaymentDateChangeEligibility(authenticatedCif, loanAccountNumber)),
      {
        name: "check_emi_date_change_eligibility",
        description:
          "Check the customer's DPD and recent payment-date-change history against sample policy REP-03. Does not submit a request.",
        schema: loanSelector,
      },
    ),
    tool(
      async ({ loanAccountNumber }) =>
        JSON.stringify(checkRestructuringEligibility(authenticatedCif, loanAccountNumber)),
      {
        name: "check_restructuring_eligibility",
        description:
          "Check whether the customer's loan may apply for a hardship restructuring review and return required documents, fee, timing, and existing open requests. Does not submit or approve a request.",
        schema: loanSelector,
      },
    ),
    tool(
      async ({ loanAccountNumber }) =>
        JSON.stringify(checkWaiverEligibility(authenticatedCif, loanAccountNumber)),
      {
        name: "check_waiver_eligibility",
        description:
          "Check whether pending bounce/late charges may be requested for waiver. This does not waive charges or submit a request.",
        schema: loanSelector,
      },
    ),
    tool(
      async ({ loanAccountNumber }) =>
        JSON.stringify(getForeclosureQuote(authenticatedCif, loanAccountNumber)),
      {
        name: "get_foreclosure_quote",
        description: "Estimate loan closure amount from sample account data and formulas.",
        schema: loanSelector,
      },
    ),
    tool(
      async ({ loanAccountNumber, amount, option }) =>
        JSON.stringify(
          simulatePartPrepayment(authenticatedCif, loanAccountNumber, amount, option),
        ),
      {
        name: "simulate_part_prepayment",
        description: "Simulate part-prepayment charges and EMI/tenure impact; does not initiate a payment.",
        schema: loanSelector.extend({
          amount: z.number().positive(),
          option: z.enum(["REDUCE_TENURE", "REDUCE_EMI"]).optional().default("REDUCE_TENURE"),
        }),
      },
    ),
    tool(
      async ({ product: selectedProduct, amount, tenureMonths }) =>
        JSON.stringify(
          quoteEmi(authenticatedCif, selectedProduct, amount, tenureMonths),
        ),
      {
        name: "emi_quote",
        description: "Estimate EMI using the authenticated customer's current sample CIBIL score.",
        schema: z.object({
          product,
          amount: z.number().positive(),
          tenureMonths: z.number().int().positive(),
        }),
      },
    ),
    tool(
      async ({ product: selectedProduct, tenureMonths, requestedAmount, propertyValue, vehiclePrice, vehicleNew }) =>
        JSON.stringify(
          checkNewLoanEligibility(authenticatedCif, {
            product: selectedProduct,
            tenureMonths,
            requestedAmount,
            propertyValue,
            vehiclePrice,
            vehicleNew,
          }),
        ),
      {
        name: "check_new_loan_eligibility",
        description:
          "Calculate indicative new-loan affordability using the authenticated customer's profile and existing obligations. This is not final approval.",
        schema: z.object({
          product,
          tenureMonths: z.number().int().positive(),
          requestedAmount: z.number().positive().optional(),
          propertyValue: z.number().positive().optional(),
          vehiclePrice: z.number().positive().optional(),
          vehicleNew: z.boolean().optional().default(true),
        }),
      },
    ),
  ];
}
