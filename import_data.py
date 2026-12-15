"""Build a minimal, reproducible browser fixture from the original XLSX export."""

import hashlib
import json
import sys
from collections import Counter
from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

from openpyxl import load_workbook


def date(v):
    if isinstance(v, datetime):
        return v.date().isoformat()
    for fmt in ("%d/%m/%y", "%d-%m-%Y", "%d %b %Y"):
        try:
            # Source cells contain calendar dates only, with no time of day.
            return datetime.strptime(v.strip(), fmt).date().isoformat()  # noqa: DTZ007
        except ValueError:
            continue
    raise ValueError(f"Unknown date {v!r}")


def money(v):
    return int((Decimal(str(v)) * 100).quantize(Decimal(1), rounding=ROUND_HALF_UP))


def build(path):
    book = load_workbook(path, data_only=True, read_only=True)

    def rows(tab, start=2):
        return [
            (i, r)
            for i, r in enumerate(book[tab].values, 1)
            if i >= start and r and r[0] is not None
        ]

    outlets = {r[0]: r[1] for i, r in rows("Outlets") if r[5]}
    agg = {
        (a, str(r[col])): r[1]
        for i, r in rows("Outlets")
        for a, col in [("Swiggy", 5), ("Zomato", 6)]
        if r[col]
    }
    aliases = {
        **outlets,
        "Kormangala": "Koramangala",
        "Indira Nagar": "Indiranagar",
        "Malleswaram": "Malleshwaram",
    }
    vendors = {r[0]: r[1] for i, r in rows("Vendors")}
    issues = Counter()
    data = {
        "outlets": outlets,
        "cutoff": date(book["Vendor payables"]["B1"].value),
        "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
        "issues": issues,
    }

    def load(key, tab, columns, dates="", amounts="", counts="", optional=""):
        data[key] = []
        for i, r in rows(tab):
            row = {"row": i}
            for col, name in columns.items():
                j = ord(col) - 65
                v = r[j] if j < len(r) else None
                if v is None:
                    if col not in optional:
                        raise ValueError(f"Missing {tab} {col}{i}")
                elif col in dates:
                    if isinstance(v, str):
                        issues["Text dates parsed day first"] += 1
                    v = date(v)
                elif col in amounts:
                    v = money(v)
                elif col in counts:
                    v = int(v)
                else:
                    v = str(v).strip()
                row[name] = v
            if key == "pay":
                row["outlet"] = agg[row["channel"], row.pop("rid")]
                if row["received"] is None and row["status"] not in (
                    "Not received",
                    "Pending - not yet due",
                ):
                    raise ValueError(f"Unknown payout status on row {i}")
            if key == "bills":
                row["vendor"] = vendors[row["id"]]
                if r[3] != row["vendor"]:
                    issues["Bill names matched by vendor ID"] += 1
                if not r[4]:
                    issues["Bills without GSTIN"] += 1
                if row["due"] != row["total"] - row["paid"]:
                    raise ValueError(f"Balance mismatch {i}")
            if key in ("variance", "petty") and row["outlet"] in aliases:
                row["outlet"] = aliases[row["outlet"]]
                issues["Outlet names or codes standardised"] += 1
            if key == "bank":
                # Exclude account strings and free text. Retain the original row for evidence.
                memo = row.pop("memo").upper()
                row["kind"] = next(
                    (
                        k
                        for tag, k in [
                            ("OPENING", "Opening"),
                            ("ZOMATO", "Zomato"),
                            ("SWIGGY", "Swiggy"),
                            ("BULK SALARY", "Salaries"),
                            ("SI-RENT", "Rent"),
                            ("BESCOM", "Power"),
                            ("GST", "GST"),
                            ("CASH", "Cash"),
                            ("UPI", "UPI"),
                            ("MERCHANT", "Card"),
                        ]
                        if tag in memo
                    ),
                    "Other",
                )
                if row["kind"] in ("Zomato", "Swiggy"):
                    row["utr"] = memo.split("-")[-1]
            data[key].append(row)

    load(
        "sales",
        "Daily sales",
        {
            "A": "date",
            "E": "outlet",
            "F": "channel",
            "G": "orders",
            "H": "gross",
            "I": "discount",
            "J": "loyalty",
            "K": "net",
            "L": "gst",
            "M": "billed",
            "N": "cash",
            "O": "upi",
            "P": "card",
        },
        "A",
        "HIJKLMNOP",
        "G",
    )
    load(
        "pay",
        "Aggregator payouts",
        {
            "A": "id",
            "B": "channel",
            "C": "rid",
            "D": "start",
            "E": "end",
            "G": "value",
            "H": "commission",
            "I": "tax",
            "J": "penalties",
            "K": "ads",
            "L": "tds",
            "M": "expected",
            "N": "date",
            "O": "received",
            "P": "utr",
            "R": "status",
        },
        "DEN",
        "GHIJKLMO",
        optional="OP",
    )
    load(
        "bills",
        "Purchase invoices",
        {
            "A": "bill",
            "B": "date",
            "C": "id",
            "F": "outlet",
            "G": "category",
            "N": "total",
            "O": "deadline",
            "P": "paid",
            "Q": "due",
            "R": "status",
        },
        "BO",
        "NPQ",
    )
    load(
        "catering",
        "Catering invoices",
        {
            "A": "bill",
            "B": "date",
            "D": "client",
            "E": "outlet",
            "L": "total",
            "N": "deadline",
            "O": "paid",
            "Q": "due",
            "R": "status",
        },
        "BN",
        "LOQ",
    )
    load(
        "petty",
        "Petty cash",
        {"A": "date", "B": "outlet", "C": "item", "E": "amount", "F": "receipt"},
        "A",
        "E",
    )
    load(
        "variance",
        "Cash-UPI variance",
        {"A": "date", "B": "outlet", "H": "cash", "I": "upi", "J": "diff"},
        "A",
        "HIJ",
    )
    load(
        "bank",
        "Bank statement",
        {"A": "date", "C": "memo", "E": "debit", "F": "credit", "G": "balance"},
        "A",
        "EFG",
        optional="EF",
    )
    # Exact transfer references prevent counting the same deposit twice.
    bank = {r["utr"]: r for r in data["bank"] if r.get("utr")}
    for r in data["pay"]:
        b = bank.get(r["utr"])
        if b and b["date"] == r["date"] and b["credit"] == r["received"]:
            r["bankRow"] = b["row"]
        elif r["received"] is not None:
            issues["Unmatched bank credits"] += 1
    book.close()
    return data


if __name__ == "__main__":
    payload = build(Path(sys.argv[1]))
    print({k: len(v) if isinstance(v, list) else v for k, v in payload.items()})
    Path(__file__).with_name("dist").joinpath("ledger.js").write_text(
        "globalThis.LEDGER="
        + json.dumps(payload, separators=(",", ":"), allow_nan=False)
        + ";\n",
        encoding="utf8",
    )
