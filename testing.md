# Loan Servicing Agent - Customer Test Scenarios

These are ten sample test accounts selected from `bank_data/data/loan_bank.db`.
The dataset is fictional and frozen as of **2026-12-16**; balances, statuses, and
policies are sample data, not live banking information. CIFs and LANs are included
only to select the correct test account. Names, contact details, PANs, and dates
of birth are intentionally omitted.

## 1. CIF10001 - Performing personal loan

- **Account:** Personal loan `LN-2025-8849201`; active, 23 of 36 EMIs paid, no overdue. EMI Rs 16,488; outstanding principal Rs 200,629; active E-NACH mandate.
- **Questions to test:**
  1. "What is my next EMI and when is it due?"
  2. "How much principal do I still owe, and how many EMIs are left?"
  3. "Why was Rs 11,800 deducted from my sanctioned Rs 5 lakh before disbursement?"

## 2. CIF10002 - Auto loan with overdue EMI and charges

- **Account:** Auto loan `LN-2024-7731094`; SMA-0, 6 days past due. One EMI of Rs 18,270 is overdue; pending charges are Rs 955, total due Rs 19,225. A bounce-charge waiver ticket is open.
- **Questions to test:**
  1. "How much do I need to pay today to clear the overdue?"
  2. "Why was Rs 590 charged, and what caused my EMI to bounce?"
  3. "Can the bounce charge be waived, and is there already a waiver request?"

## 3. CIF10005 - Personal loan in SMA-1

- **Account:** Personal loan `LN-2025-9012345`; SMA-1, 41 days past due. Total due Rs 35,578; a restructuring enquiry is open.
- **Questions to test:**
  1. "What is my current overdue amount, including charges?"
  2. "Can I apply for restructuring, and what would the process involve?"
  3. "Do I already have a restructuring enquiry open?"

## 4. CIF10006 - Active personal loan with mandate-change request

- **Account:** Personal loan `LN-2026-1122334`; active, no overdue. E-NACH is active, and a bank-mandate change ticket is in progress.
- **Questions to test:**
  1. "Is my auto-debit mandate active?"
  2. "What is the status of my bank mandate change request?"
  3. "What is my next EMI and due date?"

## 5. CIF10007 - Auto loan with deferment request

- **Account:** Auto loan `LN-2026-6677889`; active, no overdue, with UPI AutoPay active. A deferment request is open.
- **Questions to test:**
  1. "Can I defer my next EMI, and what conditions or fee apply?"
  2. "Do I already have a deferment request in progress?"
  3. "How much is my next EMI, and when is it due?"

## 6. CIF10008 - Customer with two active loans

- **Accounts:** Home loan `LN-2024-4455667` (EMI Rs 41,977; 34 paid, 146 remaining) and personal loan `LN-2026-2233445` (EMI Rs 9,368; 7 paid, 17 remaining). Both are active and current.
- **Questions to test:**
  1. "Briefly list all of my loans and their key details."
  2. "How many EMIs have I paid and how many are left on each loan?"
  3. "Show me the details for my personal loan, `LN-2026-2233445`."

## 7. CIF10010 - Education loan in moratorium

- **Account:** Education loan `LN-2025-3344556`; currently in moratorium through 2027-12-31. Repayment is scheduled to start 2028-01-10; monthly moratorium interest accrual is Rs 13,125.
- **Questions to test:**
  1. "Why is interest appearing while I am not paying EMIs?"
  2. "When does my repayment start, and what EMI is recorded?"
  3. "How much interest is expected to be capitalized when the moratorium ends?"

## 8. CIF10011 - Personal loan with a prior EMI deferment

- **Account:** Personal loan `LN-2025-5566778`; one deferment has been used. The Nov-2026 deferment fee was Rs 1,180; Rs 1,960 interest was added and the tenure extended.
- **Questions to test:**
  1. "Why did my loan tenure move out by a month?"
  2. "What was the Rs 1,180 charge in November for?"
  3. "Can I defer another EMI?"

## 9. CIF10012 - Auto loan in SMA-2 with expired mandate

- **Account:** Auto loan `LN-2025-7788990`; SMA-2, 65 days past due. Total due Rs 42,471; mandate expired and a mandate-renewal ticket is open.
- **Questions to test:**
  1. "How much is due on my account today?"
  2. "Why did my auto-debit fail even though I expected it to go through?"
  3. "Is my mandate renewal request being processed?"

## 10. CIF10013 - No current loan; profile available for estimates

- **Account:** No loan account is currently listed for this CIF. The sample customer profile is available to the indicative quote and affordability tools.
- **Questions to test:**
  1. "What would the EMI be for a Rs 5 lakh personal loan over 36 months, using my profile?"
  2. "What is the maximum personal-loan amount I may be able to afford over 48 months?"
  3. "Would I definitely be approved if I apply for that amount?"

## Test expectations

- Use the CIF above to authenticate each test; do not ask the customer to provide a CIF in chat.
- When a LAN is included in a question, use that exact account number. For the two-loan customer, an all-loans request should return both accounts without asking which one.
- Account answers should reflect the sample snapshot date. Policy-based eligibility and estimates are indicative only.
- The agent can explain records and check eligibility or estimates, but must not claim to make a payment, submit a request, waive a charge, modify a mandate, or approve a loan.
