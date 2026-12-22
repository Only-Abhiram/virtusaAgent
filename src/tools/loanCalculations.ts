export type LoanProduct = "PERSONAL" | "HOME" | "AUTO" | "EDUCATION";

export type PrepaymentOption = "REDUCE_TENURE" | "REDUCE_EMI";

export const SAMPLE_AS_OF_DATE = "2026-12-16";
const GST_RATE = 0.18;

const rateTable: Record<LoanProduct, Array<[number, number]>> = {
  PERSONAL: [[800, 10.5], [750, 11.5], [700, 13], [650, 15]],
  HOME: [[800, 8.5], [750, 8.75], [700, 9.25]],
  AUTO: [[800, 9], [750, 9.5], [700, 10.5], [680, 11.5]],
  EDUCATION: [[800, 9.5], [750, 10], [700, 10.5], [680, 11.5]],
};

const productRules: Record<
  LoanProduct,
  {
    minAge: number;
    maxAge: number;
    maxAgeAtMaturity: number;
    minCibil: number;
    minIncomeSalaried: number;
    minIncomeSelfEmployed: number;
    minAmount: number;
    maxAmount: number;
    minTenure: number;
    maxTenure: number;
    maxFoir: number;
    foreclosureFeePercent: number;
    prepaymentFeePercent: number;
  }
> = {
  PERSONAL: {
    minAge: 21,
    maxAge: 58,
    maxAgeAtMaturity: 60,
    minCibil: 650,
    minIncomeSalaried: 20000,
    minIncomeSelfEmployed: 30000,
    minAmount: 50000,
    maxAmount: 1500000,
    minTenure: 12,
    maxTenure: 60,
    maxFoir: 0.5,
    foreclosureFeePercent: 3,
    prepaymentFeePercent: 2,
  },
  HOME: {
    minAge: 21,
    maxAge: 65,
    maxAgeAtMaturity: 70,
    minCibil: 700,
    minIncomeSalaried: 30000,
    minIncomeSelfEmployed: 40000,
    minAmount: 500000,
    maxAmount: 50000000,
    minTenure: 60,
    maxTenure: 360,
    maxFoir: 0.55,
    foreclosureFeePercent: 0,
    prepaymentFeePercent: 0,
  },
  AUTO: {
    minAge: 21,
    maxAge: 65,
    maxAgeAtMaturity: 70,
    minCibil: 680,
    minIncomeSalaried: 25000,
    minIncomeSelfEmployed: 35000,
    minAmount: 100000,
    maxAmount: 3000000,
    minTenure: 12,
    maxTenure: 84,
    maxFoir: 0.5,
    foreclosureFeePercent: 3,
    prepaymentFeePercent: 2,
  },
  EDUCATION: {
    minAge: 21,
    maxAge: 60,
    maxAgeAtMaturity: 70,
    minCibil: 680,
    minIncomeSalaried: 25000,
    minIncomeSelfEmployed: 35000,
    minAmount: 100000,
    maxAmount: 4000000,
    minTenure: 60,
    maxTenure: 180,
    maxFoir: 0.5,
    foreclosureFeePercent: 0,
    prepaymentFeePercent: 0,
  },
};

/** Round to the nearest integer using Python-compatible half-even behavior. */
function roundLikePython(value: number): number {
  const lower = Math.floor(value);
  const fraction = value - lower;
  if (Math.abs(fraction - 0.5) < 1e-9) {
    return lower % 2 === 0 ? lower : lower + 1;
  }
  return Math.round(value);
}

/** Find the indicative annual rate for a product and credit score. */
export function rateForProduct(
  product: LoanProduct,
  cibilScore: number,
): number | null {
  return rateTable[product].find(([minimum]) => cibilScore >= minimum)?.[1] ?? null;
}

/** Calculate the monthly EMI for a principal, annual rate, and term. */
export function calculateEmi(
  principal: number,
  annualRate: number,
  months: number,
): number {
  if (!Number.isFinite(principal) || principal <= 0 || !Number.isInteger(months) || months <= 0) {
    throw new Error("Principal and tenure must be positive values.");
  }

  const monthlyRate = annualRate / 1200;
  if (monthlyRate === 0) return roundLikePython(principal / months);

  const factor = (1 + monthlyRate) ** months;
  return roundLikePython((principal * monthlyRate * factor) / (factor - 1));
}

/** Calculate the maximum principal supported by a given EMI amount. */
function maxPrincipalForEmi(
  emiAmount: number,
  annualRate: number,
  months: number,
): number {
  const monthlyRate = annualRate / 1200;
  const factor = (1 + monthlyRate) ** months;
  return Math.floor((emiAmount * (factor - 1)) / (monthlyRate * factor));
}

/** Simulate repayments to estimate term and cumulative interest. */
function simulateRepayment(
  balance: number,
  annualRate: number,
  emiAmount: number,
): { months: number; totalInterest: number } {
  const monthlyRate = annualRate / 1200;
  let months = 0;
  let totalInterest = 0;

  while (balance > 0 && months < 600) {
    const interest = roundLikePython(balance * monthlyRate);
    if (emiAmount <= interest) {
      throw new Error("The EMI is too low to reduce the principal.");
    }

    totalInterest += interest;
    balance -= Math.min(balance, emiAmount - interest);
    if (balance > 0 && balance <= 0.01 * emiAmount) balance = 0;
    months += 1;
  }

  return { months, totalInterest };
}

/** Estimate the charges and repayment impact of a part-prepayment. */
export function calculatePartPrepayment(
  product: LoanProduct,
  principalOutstanding: number,
  annualRate: number,
  remainingMonths: number,
  currentEmi: number,
  amount: number,
  option: PrepaymentOption,
) {
  if (!Number.isFinite(amount) || amount <= 0 || amount >= principalOutstanding) {
    throw new Error("Prepayment must be positive and less than the outstanding principal.");
  }

  const rules = productRules[product];
  const charge = roundLikePython((amount * rules.prepaymentFeePercent) / 100);
  const gst = roundLikePython(charge * GST_RATE);
  const newPrincipal = principalOutstanding - amount;
  const previous = simulateRepayment(principalOutstanding, annualRate, currentEmi);
  const newEmi =
    option === "REDUCE_TENURE"
      ? currentEmi
      : calculateEmi(newPrincipal, annualRate, remainingMonths);
  const next = simulateRepayment(newPrincipal, annualRate, newEmi);

  return {
    option,
    prepaidAmount: amount,
    prepaymentCharge: charge,
    gstOnCharge: gst,
    totalToPay: amount + charge + gst,
    newPrincipalOutstanding: newPrincipal,
    newEmi,
    newRemainingEmis: next.months,
    emisSaved: previous.months - next.months,
    approximateInterestSaved: previous.totalInterest - next.totalInterest,
  };
}

/** Calculate the whole-day interval between two ISO calendar dates. */
function daysBetween(firstDate: string, secondDate: string): number {
  const first = Date.parse(`${firstDate}T00:00:00Z`);
  const second = Date.parse(`${secondDate}T00:00:00Z`);
  return Math.round((second - first) / 86_400_000);
}

/** Build an indicative foreclosure quote from loan and charge inputs. */
export function calculateForeclosureQuote(input: {
  product: LoanProduct;
  principalOutstanding: number;
  annualRate: number;
  lastInstallmentDate: string;
  pendingCharges: number;
  accruedInterest?: number;
  asOfDate?: string;
}) {
  const asOfDate = input.asOfDate ?? SAMPLE_AS_OF_DATE;
  const daysSinceLastEmi = daysBetween(input.lastInstallmentDate, asOfDate);
  const accruedInterest =
    input.accruedInterest ??
    roundLikePython(
      (input.principalOutstanding * input.annualRate * daysSinceLastEmi) / 36500,
    );
  const foreclosureFee = roundLikePython(
    (input.principalOutstanding * productRules[input.product].foreclosureFeePercent) / 100,
  );
  const gstOnFee = roundLikePython(foreclosureFee * GST_RATE);
  const validUntil = new Date(`${asOfDate}T00:00:00Z`);
  validUntil.setUTCDate(validUntil.getUTCDate() + 7);

  return {
    quoteDate: asOfDate,
    validUntil: validUntil.toISOString().slice(0, 10),
    principalOutstanding: input.principalOutstanding,
    accruedInterest,
    daysSinceLastEmi,
    pendingCharges: input.pendingCharges,
    foreclosureFee,
    gstOnFee,
    totalPayable:
      input.principalOutstanding +
      accruedInterest +
      input.pendingCharges +
      foreclosureFee +
      gstOnFee,
  };
}

/** Assess new-loan affordability against the configured sample criteria. */
export function assessNewLoanEligibility(input: {
  product: LoanProduct;
  age: number;
  monthlyIncome: number;
  employmentType: string;
  cibilScore: number;
  existingEmi: number;
  tenureMonths: number;
  requestedAmount?: number;
  propertyValue?: number;
  vehiclePrice?: number;
  vehicleNew?: boolean;
}) {
  const rules = productRules[input.product];
  const reasons: string[] = [];

  if (input.age < rules.minAge || input.age > rules.maxAge) {
    reasons.push(`Age must be between ${rules.minAge} and ${rules.maxAge} at application.`);
  }
  if (input.age + input.tenureMonths / 12 > rules.maxAgeAtMaturity) {
    reasons.push(`Age at maturity must not exceed ${rules.maxAgeAtMaturity}.`);
  }

  const minimumIncome =
    input.employmentType === "SELF_EMPLOYED"
      ? rules.minIncomeSelfEmployed
      : rules.minIncomeSalaried;
  if (input.monthlyIncome < minimumIncome) {
    reasons.push(`Monthly income is below the minimum of Rs ${minimumIncome}.`);
  }

  const rate = rateForProduct(input.product, input.cibilScore);
  if (rate === null || input.cibilScore < rules.minCibil) {
    reasons.push(`CIBIL score must be at least ${rules.minCibil}.`);
  }
  if (
    input.tenureMonths < rules.minTenure ||
    input.tenureMonths > rules.maxTenure
  ) {
    reasons.push(
      `Tenure must be between ${rules.minTenure} and ${rules.maxTenure} months.`,
    );
  }

  const maxEmiAllowed = Math.max(
    0,
    roundLikePython(rules.maxFoir * input.monthlyIncome - input.existingEmi),
  );

  if (input.requestedAmount !== undefined) {
    if (
      input.requestedAmount < rules.minAmount ||
      input.requestedAmount > rules.maxAmount
    ) {
      reasons.push(
        `Requested amount must be between Rs ${rules.minAmount} and Rs ${rules.maxAmount}.`,
      );
    }
  }

  let maxEligibleAmount = 0;
  let requestedEmi: number | null = null;
  let foirPercent: number | null = null;
  if (rate !== null) {
    const incomeBasedAmount =
      maxEmiAllowed > 0
        ? maxPrincipalForEmi(maxEmiAllowed, rate, input.tenureMonths)
        : 0;
    const caps = [incomeBasedAmount, rules.maxAmount];

    if (input.product === "HOME" && input.propertyValue) {
      const ltv =
        input.requestedAmount !== undefined && input.requestedAmount <= 3_000_000
          ? 90
          : input.requestedAmount !== undefined && input.requestedAmount <= 7_500_000
            ? 80
            : 75;
      caps.push(Math.floor((input.propertyValue * ltv) / 100));
      if (
        input.requestedAmount !== undefined &&
        input.requestedAmount > (input.propertyValue * ltv) / 100
      ) {
        reasons.push(`Requested amount exceeds the ${ltv}% property LTV limit.`);
      }
    }

    if (input.product === "AUTO" && input.vehiclePrice) {
      const fundingLimit = input.vehicleNew === false ? 75 : 90;
      caps.push(Math.floor((input.vehiclePrice * fundingLimit) / 100));
      if (
        input.requestedAmount !== undefined &&
        input.requestedAmount > (input.vehiclePrice * fundingLimit) / 100
      ) {
        reasons.push(`Requested amount exceeds the ${fundingLimit}% vehicle funding limit.`);
      }
    }

    maxEligibleAmount = Math.max(0, Math.min(...caps));
    if (input.requestedAmount !== undefined) {
      requestedEmi = calculateEmi(input.requestedAmount, rate, input.tenureMonths);
      foirPercent = roundLikePython(
        ((input.existingEmi + requestedEmi) / input.monthlyIncome) * 1000,
      ) / 10;
      if (foirPercent > rules.maxFoir * 100) {
        reasons.push(
          `FOIR ${foirPercent}% exceeds the ${rules.maxFoir * 100}% limit.`,
        );
      }
    }
  }

  return {
    product: input.product,
    rate,
    requestedEmi,
    foirPercent,
    maxEmiAllowed,
    maxEligibleAmount,
    decision:
      input.requestedAmount === undefined
        ? "INDICATIVE_MAXIMUM"
        : reasons.length === 0
          ? "ELIGIBLE"
          : "NOT_ELIGIBLE",
    reasons,
    finalApprovalRequired: true,
  };
}
