# Loan Servicing Agent - Sample Bank Dataset (fictional "Bharat Sample Bank")

Everything is fictional and internally consistent. "Today" is frozen at **16-Dec-2026** (`calc.TODAY`).

## What is where
| Path | Purpose | Agent aspect |
|---|---|---|
| `policies/*.md` (10 files) | Eligibility, rates, fees, repayment, prepayment, deferment, delinquency, service requests, documents, FAQ. Every rule has an ID like `FEE-02`, `DEF-04` | 1 (policy RAG) and 3 (explain RAG) |
| `data/loan_bank.db` (SQLite) + `data/*.json` | 13 customers, 13 loans, 889 installments, 369 ledger events, 12 tickets | 2 (tools) and evidence for 3 |
| `tools.py` | Ready tool functions over the DB, all scoped to the logged-in `cif` | 2 |
| `calc.py` | EMI, schedule, DPD, late fee, foreclosure, prepayment, eligibility | 2 |
| `formulas.md` | All formulas with a worked example | reference / RAG |
| `test_questions.json` | 42 labelled questions with route, expected tools, policy IDs, expected answer | evaluation |
| `generate_data.py`, `build_extras.py` | Regenerate everything (`python generate_data.py && python build_extras.py`) | |

## Customer scenarios (what each tests)
| CIF | Name | Loan | State |
|---|---|---|---|
| 10001 | Aarav Sharma | Personal | Healthy, all paid |
| 10002 | Priya Nair | Auto | SMA-0, DPD 6, bounce + late charge, waiver ticket |
| 10003 | Rohan Deshmukh | Home | Healthy, interest-certificate ticket |
| 10004 | Sneha Reddy | Personal | Closed, NOC ticket |
| 10005 | Mohammed Irfan | Personal | SMA-1, DPD 41, restructuring enquiry |
| 10006 | Ananya Chatterjee | Personal | New loan, mandate-change ticket |
| 10007 | Vikramjit Singh | Auto | Eligible for deferment, request open |
| 10008 | Kavita Joshi | Home + Personal | Multi-loan customer (agent must ask which loan) |
| 10009 | Suresh Babu | Personal | NPA, DPD 102, OTS ticket |
| 10010 | Meera Krishnan | Education | Moratorium, accrued interest |
| 10011 | Neha Kulkarni | Personal | Deferment already used |
| 10012 | Rahul Verma | Auto | SMA-2, DPD 65, bounced because mandate EXPIRED |
| 10013 | Divya Rao | none | Prospect for eligibility questions |

## How to wire it
- **RAG:** chunk each policy file at its `## ID` headings (one chunk per rule), keep the ID in metadata, and have the agent cite IDs. Add `formulas.md` to the same index.
- **Tools:** expose the functions in `tools.py`. The `cif` comes from your auth/session, never from the user's text. A request for another customer's loan raises `PermissionError`.
- **Why-questions (aspect 3):** call `get_ledger` / `get_charges` first (what happened, `reason_code`, `policy_ref`), then retrieve the policy chunk for that `policy_ref` and explain in plain words.
- **Routing:** use `route` in `test_questions.json` as the ground truth for your router and check `expected_tools` / `expected_policy_sources`.

## Simplifications (deliberate)
Monthly reducing-balance interest, no part-payments in history, floating rates held constant, one NACH attempt per EMI, final EMI absorbs rounding, no collateral valuation workflow. Replace `TODAY` with `date.today()` for live use (the data will then look stale).
