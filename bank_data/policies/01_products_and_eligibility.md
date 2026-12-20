# Loan Products & Eligibility - Bharat Sample Bank (BSB)
*(Fictional bank for demo/testing. Effective 01-Oct-2026.)*

## ELIG-00 Products offered
BSB offers four retail loans: Personal Loan, Home Loan, Auto Loan, Education Loan.

## ELIG-01 Personal Loan eligibility
| Item | Rule |
|---|---|
| Age | 21-58 years at application; age at maturity not above 60 |
| Minimum monthly net income | Rs 20,000 (salaried), Rs 30,000 (self-employed, 2+ years in business) |
| Minimum CIBIL score | 650 |
| Loan amount | Rs 50,000 to Rs 15,00,000 (unsecured) |
| Tenure | 12 to 60 months |
| FOIR limit | 50% of monthly net income |
| Interest type | Fixed (see RATE-01) |

## ELIG-02 Home Loan eligibility
| Item | Rule |
|---|---|
| Age | 21-65 years at application; age at maturity not above 70 |
| Minimum monthly net income | Rs 30,000 (salaried), Rs 40,000 (self-employed) |
| Minimum CIBIL score | 700 |
| Loan amount | Rs 5,00,000 to Rs 5,00,00,000 |
| Tenure | 60 to 360 months |
| FOIR limit | 55% |
| LTV (loan-to-value) | up to Rs 30 lakh: 90% of property value; above Rs 30 lakh up to Rs 75 lakh: 80%; above Rs 75 lakh: 75% |
| Interest type | Floating, linked to BSB EBLR (see RATE-03) |

## ELIG-03 Auto Loan eligibility
| Item | Rule |
|---|---|
| Age | 21-65 years at application; age at maturity not above 70 |
| Minimum monthly net income | Rs 25,000 (salaried), Rs 35,000 (self-employed) |
| Minimum CIBIL score | 680 |
| Loan amount | Rs 1,00,000 to Rs 30,00,000 |
| Tenure | 12 to 84 months |
| Funding | up to 90% of on-road price for a new vehicle; up to 75% for a used vehicle |
| FOIR limit | 50% |
| Interest type | Fixed |
| Security | Vehicle hypothecated to BSB |

## ELIG-04 Education Loan eligibility
| Item | Rule |
|---|---|
| Student | Confirmed admission to a recognised course in India or abroad |
| Co-applicant | Mandatory (parent/guardian). Age, income, CIBIL and FOIR are assessed on the co-applicant |
| Co-applicant minimum | CIBIL 680; monthly net income Rs 25,000 (salaried) / Rs 35,000 (self-employed); FOIR 50% |
| Loan amount | Rs 1,00,000 to Rs 40,00,000 |
| Repayment tenure | 60 to 180 months after the moratorium ends |
| Moratorium | Course duration + 6 months (see DEF-04) |
| Interest type | Floating (see RATE-03) |

## ELIG-05 How eligibility is calculated
1. **FOIR** (Fixed Obligations to Income Ratio) = (existing monthly EMIs + proposed EMI) / monthly net income. It must not exceed the product's FOIR limit.
2. **Maximum EMI you can afford** = FOIR limit x monthly net income - existing monthly EMIs.
3. **Maximum loan amount by income** = the principal whose EMI equals the maximum EMI at the applicable rate and tenure.
4. **Final eligible amount** = the lowest of: amount by income, the product maximum, and (Home/Auto) the LTV or funding limit.
5. A customer who fails any one condition (age, income, CIBIL, amount, tenure, FOIR, LTV) is not eligible for the requested loan; the bank may offer a lower amount or longer tenure.

Example: Net income Rs 60,000, existing EMI Rs 8,000, personal loan: maximum EMI = 50% x 60,000 - 8,000 = Rs 22,000.

## ELIG-06 Existing customers
Existing BSB customers with a clean repayment record (no DPD above 0 in the last 12 months) may get a top-up or a fresh loan subject to the same checks; existing BSB EMIs count in FOIR.

## ELIG-07 Final approval
Eligibility on this page is indicative. Final sanction depends on document verification, credit appraisal, and property/vehicle valuation. The bank may decline any application.
