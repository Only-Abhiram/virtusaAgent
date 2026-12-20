"""tools.py - the "direct tools" for your agent (aspect 2) plus calculators.
Every customer-scoped function takes the AUTHENTICATED `cif` first and refuses to touch a loan
that does not belong to it. Wrap these as function-calling tools / MCP tools / LangChain tools.
"""
import os
import sqlite3
from datetime import date, timedelta

import calc
from calc import TODAY

DB = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "loan_bank.db")


def _q(sql, args=()):
    con = sqlite3.connect(DB)
    con.row_factory = sqlite3.Row
    rows = [dict(r) for r in con.execute(sql, args)]
    con.close()
    return rows


def _own(cif, lan):
    r = _q("SELECT * FROM loans WHERE lan=? AND cif=?", (lan, cif))
    if not r:
        raise PermissionError(f"Loan {lan} not found for this customer")
    return r[0]


# ------------------------------------------------------------ profile & loans
def get_customer_profile(cif):
    r = _q("SELECT cif, full_name, mobile, email, city, state, employment_type, monthly_net_income, "
           "cibil_score, kyc_status, preferred_language FROM customers WHERE cif=?", (cif,))
    return r[0] if r else None


def list_loans(cif):
    return _q("SELECT lan, product, status, sanctioned_amount, principal_outstanding, emi_amount, "
              "next_emi_date, dpd FROM loans WHERE cif=? ORDER BY disbursement_date", (cif,))


def get_loan_details(cif, lan):
    return _own(cif, lan)


def get_next_emi(cif, lan):
    _own(cif, lan)
    r = _q("SELECT no, due_date, emi FROM installments WHERE lan=? AND status='UPCOMING' ORDER BY no LIMIT 1", (lan,))
    return r[0] if r else {"message": "No upcoming EMI (loan closed)"}


def get_repayment_schedule(cif, lan, status=None):
    _own(cif, lan)
    if status:
        return _q("SELECT * FROM installments WHERE lan=? AND status=? ORDER BY no", (lan, status))
    return _q("SELECT * FROM installments WHERE lan=? ORDER BY no", (lan,))


def get_due_summary(cif, lan):
    l = _own(cif, lan)
    missed = _q("SELECT no, due_date, emi FROM installments WHERE lan=? AND status='MISSED' ORDER BY no", (lan,))
    return dict(lan=lan, status=l["status"], dpd=l["dpd"], dpd_bucket=l["dpd_bucket"],
                overdue_emi_amount=l["overdue_emi_amount"], pending_charges=l["pending_charges"],
                total_due_now=l["total_due_now"], missed_installments=missed)


def get_transactions(cif, lan, limit=6):
    _own(cif, lan)
    return _q("SELECT txn_id, date, event_type, amount, status, utr, reason_code, description FROM ledger "
              "WHERE lan=? AND event_type IN ('EMI_PAID','EMI_BOUNCED','EMI_DEFERRED') "
              "ORDER BY date DESC, txn_id DESC LIMIT ?", (lan, limit))


def get_charges(cif, lan, pending_only=False):
    _own(cif, lan)
    sql = ("SELECT txn_id, date, event_type, amount, status, reason_code, policy_ref, description FROM ledger "
           "WHERE lan=? AND event_type IN ('PROCESSING_FEE','BOUNCE_CHARGE','LATE_PAYMENT_CHARGE','DEFERMENT_FEE')")
    if pending_only:
        sql += " AND status='PENDING'"
    return _q(sql + " ORDER BY date, txn_id", (lan,))


def get_ledger(cif, lan, limit=30):
    """Full event history - the evidence the 'why was I charged / why did this happen' sub-agent explains."""
    _own(cif, lan)
    return _q("SELECT * FROM ledger WHERE lan=? ORDER BY date DESC, txn_id DESC LIMIT ?", (lan, limit))


def get_mandate(cif, lan):
    l = _own(cif, lan)
    return {k: l[k] for k in ("mandate_mode", "mandate_status", "mandate_umrn", "mandate_bank",
                              "mandate_account_masked", "mandate_ifsc")}


def get_tickets(cif, lan=None):
    if lan:
        _own(cif, lan)
        return _q("SELECT * FROM tickets WHERE cif=? AND lan=? ORDER BY created_date DESC", (cif, lan))
    return _q("SELECT * FROM tickets WHERE cif=? ORDER BY created_date DESC", (cif,))


# ------------------------------------------------------------ calculators bound to a loan
def get_foreclosure_quote(cif, lan, as_of=TODAY):
    l = _own(cif, lan)
    if l["status"] == "CLOSED":
        return {"error": "Loan is already closed"}
    if l["product"] == "EDUCATION" and l["status"] == "MORATORIUM":
        q = calc.foreclosure_quote(l["product"], l["principal_outstanding"], l["interest_rate"], as_of, as_of,
                                   l["pending_charges"], accrued_override=l["accrued_interest"])
    else:
        last = _q("SELECT MAX(due_date) d FROM installments WHERE lan=? AND status IN ('PAID','DEFERRED')", (lan,))[0]["d"]
        q = calc.foreclosure_quote(l["product"], l["principal_outstanding"], l["interest_rate"],
                                   date.fromisoformat(last), as_of, l["pending_charges"])
    q.update(lan=lan, quote_date=as_of.isoformat(), valid_until=(as_of + timedelta(days=7)).isoformat(),
             lock_in_months=l["lock_in_months"])
    return q


def simulate_part_prepayment(cif, lan, amount, option="REDUCE_TENURE"):
    l = _own(cif, lan)
    return calc.part_prepayment(l["product"], l["principal_outstanding"], l["interest_rate"],
                                l["emis_remaining"], l["emi_amount"], amount, option)


def check_deferment_eligibility(cif, lan):
    l, reasons = _own(cif, lan), []
    if l["product"] not in ("PERSONAL", "AUTO"):
        reasons.append("EMI deferment is available only for Personal and Auto loans (DEF-01)")
    if l["emis_paid"] < calc.DEFERMENT_MIN_EMIS_PAID:
        reasons.append(f"At least {calc.DEFERMENT_MIN_EMIS_PAID} EMIs must be paid; paid so far: {l['emis_paid']}")
    if l["dpd"] > 0:
        reasons.append("Loan must have no overdue EMI (DPD = 0)")
    if l["deferment_used"]:
        reasons.append("Deferment already used once on this loan (allowed once per loan)")
    if l["status"] in ("CLOSED", "NPA"):
        reasons.append(f"Loan status is {l['status']}")
    return dict(lan=lan, eligible=not reasons, reasons=reasons,
                fee_incl_gst=round(calc.DEFERMENT_FEE * (1 + calc.GST_RATE)),
                max_months=calc.DEFERMENT_MAX_MONTHS, request_before_due_days=7)


def check_waiver_eligibility(cif, lan):
    l = _own(cif, lan)
    waivable = sum(c["amount"] for c in get_charges(cif, lan, pending_only=True)
                   if c["event_type"] in ("BOUNCE_CHARGE", "LATE_PAYMENT_CHARGE"))
    reasons = []
    if waivable == 0:
        reasons.append("No pending bounce / late payment charges")
    if l["dpd"] > 30:
        reasons.append(f"DPD is {l['dpd']}; waiver is considered only when DPD <= 30 (FEE-07)")
    cutoff = (TODAY - timedelta(days=365)).isoformat()
    prior = _q("SELECT ticket_id FROM tickets WHERE lan=? AND type LIKE '%WAIVER%' AND status='RESOLVED' "
               "AND resolution_note LIKE 'Approved%' AND resolved_date>=?", (lan, cutoff))
    if prior:
        reasons.append("A waiver was already approved in the last 12 months")
    return dict(lan=lan, eligible_to_request=not reasons, reasons=reasons, waivable_amount=waivable,
                conditions=["Overdue EMI must be paid in full first", "Approval is subject to review, not automatic"])


# ------------------------------------------------------------ not tied to a customer
def check_new_loan_eligibility(**kw):
    return calc.check_eligibility(**kw)


def emi_quote(product, cibil, amount, tenure_months):
    rate = calc.rate_for(product, cibil)
    if rate is None:
        return {"error": f"CIBIL {cibil} below minimum for {product}"}
    return dict(product=product, rate=rate, emi=calc.emi(amount, rate, tenure_months),
                total_interest=calc.emi(amount, rate, tenure_months) * tenure_months - amount)


if __name__ == "__main__":
    print(get_due_summary("CIF10002", "LN-2024-7731094"))
