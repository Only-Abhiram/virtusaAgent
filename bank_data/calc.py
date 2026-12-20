"""calc.py - formulas and business rules for the fictional "Bharat Sample Bank" (BSB).
Pure functions, no database. Numbers here MUST match the policy documents in /policies.
"""
import calendar
import math
from datetime import date, timedelta

TODAY = date(2026, 12, 16)          # frozen "today" for the demo; use date.today() in production
GST_RATE = 0.18
EBLR = 8.25                         # Bank's External Benchmark Lending Rate (%)
BOUNCE_CHARGE = 500                 # + GST
LATE_FEE_PCT_PER_MONTH = 2.0        # of overdue EMI, per 30 days or part thereof, no GST
DEFERMENT_FEE = 1000                # + GST
DEFERMENT_MIN_EMIS_PAID = 6
DEFERMENT_MAX_MONTHS = 3

# (min CIBIL, annual rate %) highest band first
RATE_TABLE = {
    "PERSONAL":  [(800, 10.50), (750, 11.50), (700, 13.00), (650, 15.00)],
    "HOME":      [(800, 8.50), (750, 8.75), (700, 9.25)],
    "AUTO":      [(800, 9.00), (750, 9.50), (700, 10.50), (680, 11.50)],
    "EDUCATION": [(800, 9.50), (750, 10.00), (700, 10.50), (680, 11.50)],
}

PRODUCTS = {
    "PERSONAL": dict(rate_type="FIXED", min_age=21, max_age=58, max_age_at_maturity=60, min_cibil=650,
                     min_income_salaried=20000, min_income_self=30000, min_amt=50000, max_amt=1500000,
                     min_tenure=12, max_tenure=60, foir=0.50, proc_fee_pct=2.0, proc_fee_cap=None,
                     foreclosure_pct=3.0, prepay_pct=2.0, lockin_months=6),
    "HOME":     dict(rate_type="FLOATING", min_age=21, max_age=65, max_age_at_maturity=70, min_cibil=700,
                     min_income_salaried=30000, min_income_self=40000, min_amt=500000, max_amt=50000000,
                     min_tenure=60, max_tenure=360, foir=0.55, proc_fee_pct=0.5, proc_fee_cap=15000,
                     foreclosure_pct=0.0, prepay_pct=0.0, lockin_months=0),
    "AUTO":     dict(rate_type="FIXED", min_age=21, max_age=65, max_age_at_maturity=70, min_cibil=680,
                     min_income_salaried=25000, min_income_self=35000, min_amt=100000, max_amt=3000000,
                     min_tenure=12, max_tenure=84, foir=0.50, proc_fee_pct=1.0, proc_fee_cap=None,
                     foreclosure_pct=3.0, prepay_pct=2.0, lockin_months=6),
    # For EDUCATION, age / income / CIBIL / FOIR are those of the CO-APPLICANT (parent/guardian)
    "EDUCATION": dict(rate_type="FLOATING", min_age=21, max_age=60, max_age_at_maturity=70, min_cibil=680,
                      min_income_salaried=25000, min_income_self=35000, min_amt=100000, max_amt=4000000,
                      min_tenure=60, max_tenure=180, foir=0.50, proc_fee_pct=0.0, proc_fee_cap=None,
                      foreclosure_pct=0.0, prepay_pct=0.0, lockin_months=0),
}


# ---------------------------------------------------------------- dates
def add_months(d, k):
    y = d.year + (d.month - 1 + k) // 12
    m = (d.month - 1 + k) % 12 + 1
    return date(y, m, min(d.day, calendar.monthrange(y, m)[1]))


# ---------------------------------------------------------------- core maths
def emi(principal, annual_rate, n):
    """EMI = P*r*(1+r)^n / ((1+r)^n - 1), r = annual_rate/12/100. Rounded to whole rupees."""
    r = annual_rate / 1200
    if r == 0:
        return round(principal / n)
    f = (1 + r) ** n
    return round(principal * r * f / (f - 1))


def nper(principal, annual_rate, emi_amount):
    """Months needed to clear `principal` paying `emi_amount` monthly."""
    r = annual_rate / 1200
    if emi_amount <= principal * r:
        return None
    return math.ceil(-math.log(1 - principal * r / emi_amount) / math.log(1 + r))


def max_principal(emi_amount, annual_rate, n):
    """Largest loan whose EMI is <= emi_amount: P = EMI*((1+r)^n - 1) / (r*(1+r)^n)."""
    r = annual_rate / 1200
    f = (1 + r) ** n
    return int(emi_amount * (f - 1) / (r * f))


def rate_for(product, cibil):
    for floor, rate in RATE_TABLE[product]:
        if cibil is not None and cibil >= floor:
            return rate
    return None


def build_schedule(principal, annual_rate, n, first_due, deferred=()):
    """Reducing-balance schedule. A deferred installment pays nothing; that month's interest
    is added to the balance (so the loan runs slightly longer than n)."""
    r = annual_rate / 1200
    e = emi(principal, annual_rate, n)
    bal, rows, no = principal, [], 1
    target = n + len(deferred)                     # last installment absorbs rounding differences
    while bal > 0 and no < 600:
        due = add_months(first_due, no - 1)
        interest = round(bal * r)
        if no in deferred:
            rows.append(dict(no=no, due_date=due, emi=0, principal=0, interest=interest,
                             opening_balance=bal, closing_balance=bal + interest, kind="DEFERRED"))
            bal += interest
        else:
            princ, pay = e - interest, e
            if princ >= bal or no == target:       # final installment
                princ, pay = bal, bal + interest
            rows.append(dict(no=no, due_date=due, emi=pay, principal=princ, interest=interest,
                             opening_balance=bal, closing_balance=bal - princ, kind="REGULAR"))
            bal -= princ
        no += 1
    return e, rows


# ---------------------------------------------------------------- delinquency
def dpd_bucket(dpd):
    if dpd <= 0:
        return "STANDARD"
    if dpd <= 30:
        return "SMA-0"
    if dpd <= 60:
        return "SMA-1"
    if dpd <= 90:
        return "SMA-2"
    return "NPA"


def late_fee_dates(due, today=TODAY):
    """Late fee posts on due+1 and again every 30 days while the EMI stays unpaid."""
    out, d = [], due + timedelta(days=1)
    while d <= today:
        out.append(d)
        d += timedelta(days=30)
    return out


def bounce_charge_total():
    return round(BOUNCE_CHARGE * (1 + GST_RATE))     # 590


def late_fee_amount(emi_amount):
    return round(emi_amount * LATE_FEE_PCT_PER_MONTH / 100)


# ---------------------------------------------------------------- foreclosure & prepayment
def foreclosure_quote(product, principal_outstanding, annual_rate, last_emi_date, today=TODAY,
                      pending_charges=0, accrued_override=None):
    days = (today - last_emi_date).days
    accrued = accrued_override if accrued_override is not None else \
        round(principal_outstanding * annual_rate / 100 * days / 365)
    fee = round(principal_outstanding * PRODUCTS[product]["foreclosure_pct"] / 100)
    gst = round(fee * GST_RATE)
    return dict(principal_outstanding=principal_outstanding, accrued_interest=accrued,
                days_since_last_emi=days, pending_charges=pending_charges,
                foreclosure_fee=fee, gst_on_fee=gst,
                total_payable=principal_outstanding + accrued + pending_charges + fee + gst)


def _simulate(balance, annual_rate, emi_amount):
    """Pay emi_amount monthly until cleared -> (months, total_interest)."""
    r, months, interest = annual_rate / 1200, 0, 0
    while balance > 0 and months < 600:
        i = round(balance * r)
        interest += i
        balance -= min(balance, emi_amount - i)
        if 0 < balance <= 0.01 * emi_amount:       # rounding residue is absorbed by the final EMI
            balance = 0
        months += 1
    return months, interest


def part_prepayment(product, principal_outstanding, annual_rate, remaining_emis, current_emi, amount,
                    option="REDUCE_TENURE"):
    charge = round(amount * PRODUCTS[product]["prepay_pct"] / 100)
    gst = round(charge * GST_RATE)
    new_po = principal_outstanding - amount
    out = dict(prepaid_amount=amount, prepayment_charge=charge, gst_on_charge=gst,
               total_to_pay=amount + charge + gst, new_principal_outstanding=new_po)
    old_n, old_int = _simulate(principal_outstanding, annual_rate, current_emi)
    if option == "REDUCE_TENURE":
        new_e = current_emi
        new_n, new_int = _simulate(new_po, annual_rate, new_e)
    else:
        new_e = emi(new_po, annual_rate, remaining_emis)
        new_n, new_int = _simulate(new_po, annual_rate, new_e)
    out.update(option=option, new_emi=new_e, new_remaining_emis=new_n, emis_saved=old_n - new_n,
               approx_interest_saved=old_int - new_int)
    return out


# ---------------------------------------------------------------- new-loan eligibility
def home_ltv_pct(amount):
    return 90 if amount <= 3000000 else (80 if amount <= 7500000 else 75)


def check_eligibility(product, age, monthly_income, employment, cibil, existing_emi, amount,
                      tenure_months, property_value=None, vehicle_price=None, vehicle_new=True):
    """Returns a decision dict. For EDUCATION pass the co-applicant's age/income/cibil."""
    p, reasons = PRODUCTS[product], []
    if not p["min_age"] <= age <= p["max_age"]:
        reasons.append(f"Age {age} outside {p['min_age']}-{p['max_age']} (ELIG)")
    if age + tenure_months / 12 > p["max_age_at_maturity"]:
        reasons.append(f"Age at maturity exceeds {p['max_age_at_maturity']}")
    min_inc = p["min_income_self"] if employment == "SELF_EMPLOYED" else p["min_income_salaried"]
    if monthly_income < min_inc:
        reasons.append(f"Monthly income below minimum Rs {min_inc:,}")
    rate = rate_for(product, cibil)
    if rate is None or cibil < p["min_cibil"]:
        reasons.append(f"CIBIL {cibil} below minimum {p['min_cibil']}")
    if not p["min_amt"] <= amount <= p["max_amt"]:
        reasons.append(f"Amount outside Rs {p['min_amt']:,}-{p['max_amt']:,}")
    if not p["min_tenure"] <= tenure_months <= p["max_tenure"]:
        reasons.append(f"Tenure outside {p['min_tenure']}-{p['max_tenure']} months")

    res = dict(product=product, rate=rate, emi=None, foir_pct=None, max_eligible_amount=None)
    if rate is not None:
        e = emi(amount, rate, tenure_months)
        foir = (existing_emi + e) / monthly_income if monthly_income else 9.99
        max_emi = p["foir"] * monthly_income - existing_emi
        by_income = max_principal(max_emi, rate, tenure_months) if max_emi > 0 else 0
        caps = [by_income, p["max_amt"]]
        if product == "HOME" and property_value:
            ltv = home_ltv_pct(amount)
            caps.append(int(property_value * ltv / 100))
            res["ltv_limit_pct"] = ltv
            if amount > property_value * ltv / 100:
                reasons.append(f"Amount exceeds LTV limit of {ltv}% of property value")
        if product == "AUTO" and vehicle_price:
            pct = 90 if vehicle_new else 75
            caps.append(int(vehicle_price * pct / 100))
            if amount > vehicle_price * pct / 100:
                reasons.append(f"Amount exceeds {pct}% of vehicle price")
        if foir > p["foir"]:
            reasons.append(f"FOIR {foir*100:.1f}% exceeds limit {p['foir']*100:.0f}%")
        res.update(emi=e, foir_pct=round(foir * 100, 1), max_emi_allowed=max(0, round(max_emi)),
                   max_eligible_amount=min(caps))
    res.update(decision="ELIGIBLE" if not reasons else "NOT_ELIGIBLE", reasons=reasons)
    return res
