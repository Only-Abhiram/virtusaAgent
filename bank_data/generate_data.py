"""generate_data.py - builds data/loan_bank.db + JSON files with internally consistent numbers.
Run:  python generate_data.py
"""
import json
import os
import random
import sqlite3
import sys
from datetime import date

BASE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, BASE)
from calc import *  # noqa

random.seed(7)
DATA = os.path.join(BASE, "data")
os.makedirs(DATA, exist_ok=True)


def iso(d):
    return d.isoformat() if d else None


def digits(n):
    return "".join(random.choice("0123456789") for _ in range(n))


def fake_pan():
    L = "ABCDEFGHJKLMNPQRSTUVWXYZ"
    return "".join(random.choice(L) for _ in range(3)) + "P" + random.choice(L) + digits(4) + random.choice(L)


def age_of(dob):
    return TODAY.year - dob.year - ((TODAY.month, TODAY.day) < (dob.month, dob.day))


# ------------------------------------------------------------------ customers
# cif, name, dob, city, state, employment, income, cibil(now), other_emi, language
CUST = [
    ("CIF10001", "Aarav Sharma", date(1994, 3, 12), "Hyderabad", "Telangana", "SALARIED", 85000, 782, 0, "English"),
    ("CIF10002", "Priya Nair", date(1990, 7, 21), "Bengaluru", "Karnataka", "SALARIED", 70000, 698, 0, "English"),
    ("CIF10003", "Rohan Deshmukh", date(1984, 11, 2), "Pune", "Maharashtra", "SALARIED", 220000, 810, 0, "English"),
    ("CIF10004", "Sneha Reddy", date(1992, 5, 30), "Secunderabad", "Telangana", "SALARIED", 65000, 770, 0, "Telugu"),
    ("CIF10005", "Mohammed Irfan", date(1988, 1, 15), "Hyderabad", "Telangana", "SELF_EMPLOYED", 60000, 598, 0, "Hindi"),
    ("CIF10006", "Ananya Chatterjee", date(1996, 9, 8), "Kolkata", "West Bengal", "SALARIED", 75000, 738, 0, "English"),
    ("CIF10007", "Vikramjit Singh", date(1985, 4, 19), "Chandigarh", "Chandigarh", "SELF_EMPLOYED", 140000, 795, 0, "Hindi"),
    ("CIF10008", "Kavita Joshi", date(1987, 12, 25), "Ahmedabad", "Gujarat", "SALARIED", 150000, 768, 0, "English"),
    ("CIF10009", "Suresh Babu", date(1981, 8, 14), "Visakhapatnam", "Andhra Pradesh", "SALARIED", 28000, 540, 0, "Telugu"),
    ("CIF10010", "Meera Krishnan", date(2004, 2, 3), "Chennai", "Tamil Nadu", "STUDENT", 0, None, 0, "English"),
    ("CIF10011", "Neha Kulkarni", date(1993, 6, 17), "Pune", "Maharashtra", "SALARIED", 62000, 722, 0, "English"),
    ("CIF10012", "Rahul Verma", date(1991, 10, 5), "Lucknow", "Uttar Pradesh", "SELF_EMPLOYED", 48000, 662, 0, "Hindi"),
    ("CIF10013", "Divya Rao", date(1995, 2, 27), "Bengaluru", "Karnataka", "SALARIED", 60000, 730, 8000, "English"),
]
CO_APP = {"CIF10010": ("Krishnan Iyer", 90000, 749)}

customers = []
for cif, name, dob, city, state, emp, inc, cibil, oth, lang in CUST:
    co = CO_APP.get(cif, (None, None, None))
    customers.append(dict(
        cif=cif, full_name=name, dob=iso(dob), age=age_of(dob), mobile="+91-" + random.choice("6789") + digits(9),
        email=name.lower().replace(" ", ".") + "@example.com", pan=fake_pan(), city=city, state=state,
        employment_type=emp, monthly_net_income=inc, cibil_score=cibil, cibil_last_updated="2026-12-01",
        kyc_status="VERIFIED", other_monthly_emi_obligations=oth, preferred_language=lang,
        co_applicant_name=co[0], co_applicant_monthly_income=co[1], co_applicant_cibil=co[2]))

# ------------------------------------------------------------------ loan specs
INSUFF = ("NACH_INSUFFICIENT_FUNDS", "insufficient funds in the debit account", "REP-02")
EXPIRED = ("NACH_MANDATE_EXPIRED", "the auto-debit mandate had expired", "REP-04")

SPECS = [
    dict(lan="LN-2025-8849201", cif="CIF10001", product="PERSONAL", principal=500000, cibil=782, n=36,
         disb=date(2025, 1, 15), emi_day=5, mandate=("E_NACH", "ACTIVE", "HDFC Bank", "XXXXXX4321", "HDFC0001234")),
    dict(lan="LN-2024-7731094", cif="CIF10002", product="AUTO", principal=850000, cibil=705, n=60,
         disb=date(2024, 6, 10), emi_day=10, missed={30}, bounce=INSUFF,
         mandate=("NACH", "ACTIVE", "ICICI Bank", "XXXXXX8890", "ICIC0000456"),
         collateral="Vehicle: Hyundai Creta (new), hypothecated to BSB", collateral_value=950000),
    dict(lan="LN-2021-3310982", cif="CIF10003", product="HOME", principal=6500000, cibil=810, n=240,
         disb=date(2021, 3, 1), emi_day=1, mandate=("SI", "ACTIVE", "State Bank", "XXXXXX1122", "SBIN0004321"),
         collateral="Property: 3BHK apartment, Pune", collateral_value=9000000),
    dict(lan="LN-2023-5521908", cif="CIF10004", product="PERSONAL", principal=300000, cibil=755, n=36,
         disb=date(2023, 11, 5), emi_day=5, mandate=("UPI_AUTOPAY", "CANCELLED_ON_CLOSURE", "Axis Bank", "XXXXXX6543", "UTIB0000789")),
    dict(lan="LN-2025-9012345", cif="CIF10005", product="PERSONAL", principal=600000, cibil=660, n=48,
         disb=date(2025, 4, 1), emi_day=5, missed={19, 20}, bounce=INSUFF,
         mandate=("NACH", "ACTIVE", "Kotak Bank", "XXXXXX9900", "KKBK0000543")),
    dict(lan="LN-2026-1122334", cif="CIF10006", product="PERSONAL", principal=400000, cibil=738, n=24,
         disb=date(2026, 8, 20), emi_day=15, mandate=("E_NACH", "ACTIVE", "HDFC Bank", "XXXXXX3344", "HDFC0000987")),
    dict(lan="LN-2026-6677889", cif="CIF10007", product="AUTO", principal=600000, cibil=795, n=36,
         disb=date(2026, 3, 10), emi_day=10, mandate=("UPI_AUTOPAY", "ACTIVE", "Punjab National Bank", "XXXXXX7788", "PUNB0123400"),
         collateral="Vehicle: Maruti Brezza (new), hypothecated to BSB", collateral_value=700000),
    dict(lan="LN-2024-4455667", cif="CIF10008", product="HOME", principal=4200000, cibil=768, n=180,
         disb=date(2024, 2, 15), emi_day=10, mandate=("E_NACH", "ACTIVE", "ICICI Bank", "XXXXXX5566", "ICIC0000112"),
         collateral="Property: 2BHK apartment, Ahmedabad", collateral_value=6000000),
    dict(lan="LN-2026-2233445", cif="CIF10008", product="PERSONAL", principal=200000, cibil=768, n=24,
         disb=date(2026, 5, 1), emi_day=10, mandate=("E_NACH", "ACTIVE", "ICICI Bank", "XXXXXX5566", "ICIC0000112")),
    dict(lan="LN-2024-8899001", cif="CIF10009", product="PERSONAL", principal=350000, cibil=655, n=36,
         disb=date(2024, 9, 1), emi_day=5, missed={24, 25, 26, 27}, bounce=INSUFF,
         mandate=("NACH", "ACTIVE", "Canara Bank", "XXXXXX2211", "CNRB0001122")),
    dict(lan="LN-2025-3344556", cif="CIF10010", product="EDUCATION", principal=1500000, cibil=749, n=84,
         disb=date(2025, 7, 15), emi_day=10, mandate=("E_NACH", "REGISTERED_FUTURE_START", "State Bank", "XXXXXX9012", "SBIN0008899"),
         collateral="Course: MS Computer Science, Germany (co-applicant: father)", collateral_value=None),
    dict(lan="LN-2025-5566778", cif="CIF10011", product="PERSONAL", principal=300000, cibil=722, n=36,
         disb=date(2025, 6, 20), emi_day=20, deferred={17}, deferment_fee_date=date(2026, 11, 2),
         mandate=("NACH", "ACTIVE", "Bank of Baroda", "XXXXXX4410", "BARB0PUNEXX")),
    dict(lan="LN-2025-7788990", cif="CIF10012", product="AUTO", principal=500000, cibil=690, n=48,
         disb=date(2025, 5, 12), emi_day=12, missed={17, 18, 19}, bounce=EXPIRED,
         mandate=("NACH", "EXPIRED", "Union Bank", "XXXXXX3021", "UBIN0551234"),
         collateral="Vehicle: Tata Nexon (new), hypothecated to BSB", collateral_value=620000),
]

loans, installments, ledger = [], [], []


def led(lan, d, etype, amount, status, desc, reason=None, ref=None, u=None):
    ledger.append(dict(lan=lan, date=iso(d), event_type=etype, amount=amount, status=status,
                       description=desc, reason_code=reason, policy_ref=ref, utr=u))


for s in SPECS:
    lan, prod = s["lan"], s["product"]
    p = PRODUCTS[prod]
    rate = rate_for(prod, s["cibil"])
    missed, deferred = s.get("missed", set()), s.get("deferred", set())
    mode, mstatus, bank, acct, ifsc = s["mandate"]
    fee = round(s["principal"] * p["proc_fee_pct"] / 100)
    if p["proc_fee_cap"]:
        fee = min(fee, p["proc_fee_cap"])
    gst = round(fee * GST_RATE)
    net = s["principal"] - fee - gst

    led(lan, s["disb"], "DISBURSEMENT", net, "SUCCESS",
        f"Loan of Rs {s['principal']:,} disbursed; net credited Rs {net:,} after processing fee Rs {fee:,} + GST Rs {gst:,}",
        None, "FEE-01", "UTR" + digits(10))
    if fee:
        led(lan, s["disb"], "PROCESSING_FEE", fee + gst, "DEDUCTED_AT_DISBURSAL",
            f"Processing fee {p['proc_fee_pct']}%{' (capped at Rs 15,000)' if p['proc_fee_cap'] else ''} = Rs {fee:,} + 18% GST Rs {gst:,}",
            None, "FEE-01")

    accrued_interest, extra = 0, {}
    if prod == "EDUCATION":
        mor_end, start = date(2027, 12, 31), date(2028, 1, 10)
        monthly = round(s["principal"] * rate / 1200)
        k, cap_months = 0, 0
        while True:
            d = add_months(date(2025, 8, 15), k)
            if d > mor_end:
                break
            cap_months += 1
            if d <= TODAY:
                accrued_interest += monthly
                led(lan, d, "MORATORIUM_INTEREST", monthly, "ACCRUED",
                    f"Simple interest accrued during moratorium on Rs {s['principal']:,} @ {rate}% p.a. = Rs {monthly:,}",
                    None, "DEF-04")
            k += 1
        capitalised = monthly * cap_months
        e, rows = build_schedule(s["principal"] + capitalised, rate, s["n"], start)
        for r in rows:
            r["status"] = "UPCOMING"
        extra = dict(moratorium_end_date=iso(mor_end), repayment_start_date=iso(start),
                     capitalised_interest_at_moratorium_end=capitalised)
        principal_outstanding = s["principal"]
        next_row = rows[0]
        overdue_emi = dpd = 0
        status = "MORATORIUM"
    else:
        first_due = add_months(date(s["disb"].year, s["disb"].month, s["emi_day"]), 1)
        e, rows = build_schedule(s["principal"], rate, s["n"], first_due, deferred)
        total = len(rows)
        for r in rows:
            if r["due_date"] > TODAY:
                r["status"] = "UPCOMING"
            elif r["no"] in missed:
                r["status"] = "MISSED"
            elif r["kind"] == "DEFERRED":
                r["status"] = "DEFERRED"
            else:
                r["status"] = "PAID"
            d = r["due_date"]
            if r["status"] == "PAID":
                led(lan, d, "EMI_PAID", r["emi"], "SUCCESS",
                    f"EMI {r['no']}/{total} auto-debited via {mode}", None, "REP-01", "UTR" + digits(10))
            elif r["status"] == "MISSED":
                code, why, ref = s["bounce"]
                led(lan, d, "EMI_BOUNCED", r["emi"], "BOUNCED",
                    f"EMI {r['no']} of Rs {r['emi']:,} could not be debited: {why}", code, ref)
                led(lan, d, "BOUNCE_CHARGE", bounce_charge_total(), "PENDING",
                    f"Bounce charge Rs 500 + 18% GST Rs 90 for failed EMI {r['no']} debit", code, "FEE-02")
                for j, ld in enumerate(late_fee_dates(d), 1):
                    led(lan, ld, "LATE_PAYMENT_CHARGE", late_fee_amount(r["emi"]), "PENDING",
                        f"Late payment charge 2% of overdue EMI Rs {r['emi']:,} (EMI {r['no']}), 30-day period {j}",
                        "EMI_OVERDUE", "FEE-03")
            elif r["status"] == "DEFERRED":
                fd = s["deferment_fee_date"]
                led(lan, fd, "DEFERMENT_FEE", round(DEFERMENT_FEE * (1 + GST_RATE)), "PAID",
                    "EMI deferment fee Rs 1,000 + 18% GST Rs 180 for approved EMI holiday", "DEFERMENT_APPROVED", "DEF-02")
                led(lan, d, "EMI_DEFERRED", r["interest"], "DEFERRED",
                    f"EMI {r['no']} deferred (EMI holiday). Interest Rs {r['interest']:,} for the month added to outstanding "
                    f"principal; EMI stays Rs {e:,} and tenure extends",
                    "DEFERMENT_APPROVED", "DEF-02")
        pending = [r for r in rows if r["status"] in ("MISSED", "UPCOMING")]
        principal_outstanding = pending[0]["opening_balance"] if pending else 0
        miss_rows = [r for r in rows if r["status"] == "MISSED"]
        overdue_emi = sum(r["emi"] for r in miss_rows)
        dpd = (TODAY - miss_rows[0]["due_date"]).days if miss_rows else 0
        ups = [r for r in rows if r["status"] == "UPCOMING"]
        next_row = ups[0] if ups else None
        if not pending:
            status = "CLOSED"
            led(lan, rows[-1]["due_date"], "LOAN_CLOSED", 0, "CLOSED",
                "Final EMI received; loan closed. NOC is issued on request within 7 working days", None, "PRE-03")
        else:
            b = dpd_bucket(dpd)
            status = "ACTIVE" if b == "STANDARD" else b

    pending_charges = sum(x["amount"] for x in ledger if x["lan"] == lan and x["status"] == "PENDING")
    paid_rows = [r for r in rows if r["status"] == "PAID"]
    loans.append(dict(
        lan=lan, cif=s["cif"], product=prod, rate_type=p["rate_type"], sanctioned_amount=s["principal"],
        processing_fee=fee, gst_on_fee=gst, net_disbursed=net, interest_rate=rate, cibil_at_origination=s["cibil"],
        tenure_months=s["n"], total_installments=len(rows), disbursement_date=iso(s["disb"]),
        first_emi_date=iso(rows[0]["due_date"]), maturity_date=iso(rows[-1]["due_date"]),
        emi_amount=e, emi_due_day=s["emi_day"], status=status, dpd=dpd, dpd_bucket=dpd_bucket(dpd),
        principal_outstanding=principal_outstanding, accrued_interest=accrued_interest,
        overdue_emi_amount=overdue_emi, pending_charges=pending_charges,
        total_due_now=overdue_emi + pending_charges,
        emis_paid=len(paid_rows), emis_remaining=sum(1 for r in rows if r["status"] in ("MISSED", "UPCOMING")),
        next_emi_date=iso(next_row["due_date"]) if next_row else None,
        next_emi_amount=next_row["emi"] if next_row else None,
        last_payment_date=iso(paid_rows[-1]["due_date"]) if paid_rows else None,
        deferment_used=1 if deferred else 0,
        foreclosure_charge_pct=p["foreclosure_pct"], part_prepayment_charge_pct=p["prepay_pct"],
        lock_in_months=p["lockin_months"],
        collateral=s.get("collateral"), collateral_value=s.get("collateral_value"),
        ltv_at_origination_pct=round(s["principal"] / s["collateral_value"] * 100, 1)
        if prod in ("HOME", "AUTO") else None,
        mandate_mode=mode, mandate_status=mstatus, mandate_umrn=mode.split("_")[0][:4].upper() + digits(14),
        mandate_bank=bank, mandate_account_masked=acct, mandate_ifsc=ifsc,
        moratorium_end_date=extra.get("moratorium_end_date"),
        repayment_start_date=extra.get("repayment_start_date"),
        capitalised_interest_at_moratorium_end=extra.get("capitalised_interest_at_moratorium_end")))
    for r in rows:
        installments.append(dict(
            lan=lan, no=r["no"], due_date=iso(r["due_date"]), emi=r["emi"], principal=r["principal"],
            interest=r["interest"], opening_balance=r["opening_balance"], closing_balance=r["closing_balance"],
            status=r["status"], paid_date=iso(r["due_date"]) if r["status"] == "PAID" else None))

# sort ledger and assign ids
ledger.sort(key=lambda x: (x["lan"], x["date"]))
for i, x in enumerate(ledger, 1):
    x["txn_id"] = f"TXN{i:06d}"

L = {s["cif"] + "|" + s["product"]: s["lan"] for s in SPECS}

# ------------------------------------------------------------------ tickets
T = [
    ("SR-2026-1042", "CIF10002", "LN-2024-7731094", "BOUNCE_CHARGE_WAIVER", "OPEN", "2026-12-12", None, None),
    ("SR-2026-0988", "CIF10003", "LN-2021-3310982", "INTEREST_CERTIFICATE_REQUEST", "IN_PROGRESS", "2026-12-10", None, None),
    ("SR-2026-1015", "CIF10004", "LN-2023-5521908", "NOC_CLOSURE_LETTER", "IN_PROGRESS", "2026-12-08", None, None),
    ("SR-2026-1055", "CIF10005", "LN-2025-9012345", "RESTRUCTURING_ENQUIRY", "OPEN", "2026-12-14", None, None),
    ("SR-2026-1030", "CIF10006", "LN-2026-1122334", "BANK_MANDATE_CHANGE", "IN_PROGRESS", "2026-12-11", None, None),
    ("SR-2026-1048", "CIF10007", "LN-2026-6677889", "DEFERMENT_REQUEST", "OPEN", "2026-12-13", None, None),
    ("SR-2026-0891", "CIF10009", "LN-2024-8899001", "SETTLEMENT_OTS_REQUEST", "ESCALATED_COLLECTIONS", "2026-11-28", None, None),
    ("SR-2026-1060", "CIF10010", "LN-2025-3344556", "EMI_START_DATE_ENQUIRY", "OPEN", "2026-12-15", None, None),
    ("SR-2026-0955", "CIF10011", "LN-2025-5566778", "DEFERMENT_REQUEST", "RESOLVED", "2026-10-28", "2026-11-02",
     "Approved: Nov-2026 EMI deferred by 1 month. Fee Rs 1,180 charged. Interest for the month added to outstanding."),
    ("SR-2026-1051", "CIF10012", "LN-2025-7788990", "MANDATE_RENEWAL", "OPEN", "2026-12-14", None, None),
    ("SR-2026-0700", "CIF10008", "LN-2024-4455667", "ADDRESS_UPDATE", "RESOLVED", "2026-08-02", "2026-08-04",
     "Address updated after OTP verification."),
    ("SR-2026-0612", "CIF10001", "LN-2025-8849201", "REPAYMENT_SCHEDULE_REQUEST", "RESOLVED", "2026-06-18", "2026-06-18",
     "Schedule sent to registered email."),
]
tickets = [dict(ticket_id=a, cif=b, lan=c, type=d, status=e, created_date=f, resolved_date=g, resolution_note=h)
           for a, b, c, d, e, f, g, h in T]

# ------------------------------------------------------------------ write DB + JSON
TABLES = dict(customers=customers, loans=loans, installments=installments, ledger=ledger, tickets=tickets)
dbp = os.path.join(DATA, "loan_bank.db")
if os.path.exists(dbp):
    os.remove(dbp)
con = sqlite3.connect(dbp)
for name, rows in TABLES.items():
    cols = list(rows[0].keys())
    con.execute(f"CREATE TABLE {name} ({', '.join(cols)})")
    con.executemany(f"INSERT INTO {name} VALUES ({','.join('?' * len(cols))})",
                    [tuple(r[c] for c in cols) for r in rows])
    with open(os.path.join(DATA, name + ".json"), "w", encoding="utf-8") as f:
        json.dump(rows, f, indent=2, ensure_ascii=False)
con.commit()
con.close()
print({k: len(v) for k, v in TABLES.items()})
