# Formulas & Calculation Rules (all implemented in calc.py)

Notation: P = principal, R = annual rate %, r = R/12/100 (monthly rate), n = months.

| # | Item | Formula |
|---|---|---|
| 1 | EMI | `EMI = P*r*(1+r)^n / ((1+r)^n - 1)` |
| 2 | Monthly interest | `interest = opening_balance * r` |
| 3 | Principal part of an EMI | `principal = EMI - interest` |
| 4 | Closing balance | `closing = opening - principal` |
| 5 | Months to clear (nper) | `n = -ln(1 - P*r/EMI) / ln(1+r)`, rounded up |
| 6 | Max loan for an EMI | `P = EMI*((1+r)^n - 1) / (r*(1+r)^n)` |
| 7 | FOIR | `(existing EMIs + new EMI) / monthly net income` |
| 8 | Max affordable EMI | `FOIR_limit * income - existing EMIs` |
| 9 | LTV (Home) | `loan / property value`; limit 90% (<=30L), 80% (<=75L), 75% (>75L) |
| 10 | Processing fee | `min(P*pct, cap) + 18% GST`; net disbursed = P - fee - GST |
| 11 | Bounce charge | `500 + 18% GST = 590` per failed debit |
| 12 | Late payment charge | `2% * overdue EMI` per 30 days or part; first on due+1; no GST |
| 13 | DPD | `today - due date of oldest unpaid EMI` (0 if none) |
| 14 | Bucket | 0 Standard, 1-30 SMA-0, 31-60 SMA-1, 61-90 SMA-2, 91+ NPA |
| 15 | Total due now | `overdue EMIs + pending bounce + late charges` |
| 16 | Accrued interest (foreclosure) | `outstanding * R/100 * days_since_last_EMI / 365` |
| 17 | Foreclosure amount | `outstanding + accrued interest + pending charges + fee + GST on fee` |
| 18 | Foreclosure fee | Personal/Auto 3% of outstanding; Home/Education 0; + 18% GST |
| 19 | Part-prepayment charge | Personal/Auto 2% of amount prepaid + GST; Home/Education 0 |
| 20 | After prepayment (reduce tenure) | `new outstanding = outstanding - amount`; EMI unchanged; new n by formula 5 |
| 21 | After prepayment (reduce EMI) | `new EMI = formula 1 on new outstanding and same remaining months` |
| 22 | Deferment | fee 1,000 + GST = 1,180; month's interest added to outstanding; EMI same; tenure + ~1 |
| 23 | Education moratorium interest | `monthly = P*r` (simple); capitalised at moratorium end; EMI from formula 1 on P + capitalised interest |

## Worked example (Personal loan Rs 5,00,000, 11.5%, 36 months)
- r = 11.5/12/100 = 0.0095833
- EMI = Rs 16,488
- Month 1: interest = 5,00,000 x 0.0095833 = Rs 4,792; principal = 16,488 - 4,792 = Rs 11,696; closing balance = Rs 488,304
- Total interest over the loan = 16,488 x 36 - 5,00,000 = about Rs 93,568
- Processing fee 2% = Rs 10,000 + GST Rs 1,800 -> net credited Rs 4,88,200

## Worked example (late payment)
EMI Rs 18,270 missed on 10-Dec, today 16-Dec: bounce charge Rs 590; late charge 2% x 18,270 = Rs 365 (posted 11-Dec). Total charges Rs 955; total due now = 18,270 + 955 = Rs 19,225.
