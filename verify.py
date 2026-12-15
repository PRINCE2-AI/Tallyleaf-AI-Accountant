"""Independent workbook audit. Reads the XLSX and checks shipped data against its controls."""

import json
import sys
from decimal import Decimal
from pathlib import Path

from openpyxl import load_workbook

base = Path(__file__).parent
data = json.loads(
    (base / "dist/ledger.js")
    .read_text(encoding="utf8")
    .split("=", 1)[1]
    .strip()
    .removesuffix(";")
)
workbook = load_workbook(sys.argv[1], read_only=True, data_only=True)


def cents(x):
    return round(Decimal(str(x)) * 100)


def amount(rows, k):
    return sum(i[k] or 0 for i in rows)


checks = 0


def check(label, a, b):
    global checks
    if a != b:
        raise ValueError(f"{label}: computed {a}, control {b}")
    checks += 1


summary = list(workbook["Summary"].values)
for first, last, key in [(5, 12, "outlet"), (17, 21, "channel")]:
    for line in range(first, last + 1):
        name, *values = summary[line - 1]
        for m, value in enumerate(values[:3], 9):
            rows = [
                r for r in data["sales"] if r[key] == name and int(r["date"][5:7]) == m
            ]
            check((name, m), amount(rows, "net"), cents(value))
for line in range(26, 36):
    loc, n, *values = summary[line - 1]
    rows = [r for r in data["bills"] if r["outlet"] == loc]
    check(loc, len(rows), n)
    for value, k in zip(values, ["total", "paid", "due"]):
        check((loc, k), amount(rows, k), cents(value))
for v in list(workbook["Vendor payables"].values)[3:]:
    if not v or not str(v[0]).startswith("V"):
        continue
    rows = [r for r in data["bills"] if r["id"] == v[0]]
    check(v[0], amount(rows, "due"), cents(v[7]))
    check(
        (v[0], "overdue"),
        amount([r for r in rows if r["deadline"] < data["cutoff"]], "due"),
        sum(cents(x) for x in v[9:13]),
    )
pay = data["pay"]
for line, total in enumerate(
    [
        amount(data["bills"], "due"),
        amount(data["catering"], "due"),
        amount([r for r in pay if r["received"] is None], "expected"),
        sum(r["expected"] - r["received"] for r in pay if r["received"] is not None),
        data["bank"][-1]["balance"],
    ],
    40,
):
    check(summary[line - 1][0], total, cents(summary[line - 1][1]))
for r in data["sales"]:
    check(("POS", r["row"]), r["net"], r["gross"] - r["discount"] - r["loyalty"])
credits = set()
for r in pay:
    match = [
        b
        for b in data["sales"]
        if b["channel"] == r["channel"]
        and b["outlet"] == r["outlet"]
        and r["start"] <= b["date"] <= r["end"]
    ]
    check((r["id"], "POS for same dates"), amount(match, "net"), r["value"])
    check(
        (r["id"], "fees"),
        r["value"]
        - sum(r[k] for k in ("commission", "tax", "penalties", "ads", "tds")),
        r["expected"],
    )
    if r["received"] is not None:
        exact = [
            b
            for b in data["bank"]
            if b.get("utr") == r["utr"]
            and b["credit"] == r["received"]
            and b["date"] == r["date"]
        ]
        check((r["id"], "bank matches"), len(exact), 1)
        check((r["id"], "new reference"), r["utr"] in credits, False)
        credits.add(r["utr"])
for before, after in zip(data["bank"], data["bank"][1:]):
    check(
        ("bank", after["row"]),
        after["balance"],
        before["balance"] + (after["credit"] or 0) - (after["debit"] or 0),
    )
# All original bank credits with Zomato in the narration, independently of the settlement IDs.
original = sum(
    cents(b[5])
    for b in list(workbook["Bank statement"].values)[1:]
    if b and b[0].month == 10 and "ZOMATO" in str(b[2]).upper() and b[5]
)
check(
    "October Zomato bank credits",
    amount(
        [
            r
            for r in pay
            if r["date"].startswith("2026-10") and r["channel"] == "Zomato"
        ],
        "received",
    ),
    original,
)
print(
    f"{checks} checks passed. {len(credits)} transfers matched. October Zomato credits: INR {original/100:.2f}."
)
workbook.close()
