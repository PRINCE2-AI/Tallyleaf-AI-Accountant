// The channel passes a question and its own prior state. All money is integer paise.
(function () {
  const names = {
    sales: "Daily sales",
    pay: "Aggregator payouts",
    bills: "Purchase invoices",
    bank: "Bank statement",
    variance: "Cash-UPI variance",
    catering: "Catering invoices",
    petty: "Petty cash",
  };
  const labels = {
    net: "Net sales",
    gross: "Gross sales",
    discount: "Discounts",
    loyalty: "Loyalty redeemed",
    orders: "Orders",
    average: "Net sales per order",
    gst: "GST",
    upi: "UPI",
    cash: "Cash",
    card: "Card",
    billed: "Total billed",
  };
  const months = ["", "", "", "", "", "", "", "", "", "Sep", "Oct", "Nov", "Dec"];
  const fmt = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const money = (n) =>
    n === null ? "Unavailable" : (n < 0 ? "−" : "") + "₹" + fmt.format(Math.abs(n) / 100);
  const num = (n) => n.toLocaleString("en-IN");
  const sum = (rows, k) => rows.reduce((n, row) => n + (row[k] ?? 0), 0);
  const asDate = (s) => Number(s.slice(-2)) + " " + months[+s.slice(5, 7)];
  const group = (rows, key, calc) => {
    const g = new Map();
    for (const row of rows) {
      const id = typeof key === "function" ? key(row) : row[key];
      if (!g.has(id)) g.set(id, []);
      g.get(id).push(row);
    }
    return Array.from(g, ([key, rs]) => [key, ...calc(rs)]);
  };
  function answer(text, previous = {}, d = globalThis.LEDGER) {
    const s = parseQuestion(text, previous, d);
    const fallback = (error) => ({
      error,
      state: previous,
      suggestions: [
        "October Zomato payouts vs sales",
        "Which vendors are overdue?",
        "Best outlet last month",
      ],
    });
    if (s.error) return fallback(s.error);
    const { mo, day, ch, outlets, kind, low, limit, by, metric, q } = s;
    const period =
      (day ? day + " " : "") +
      (mo.length ? mo.map((i) => months[i]).join(" & ") : "Sep – Nov") +
      " 2026";
    const selected = (r, field = "date") =>
      (!mo.length || mo.includes(+r[field].slice(5, 7))) && (!day || day === +r[field].slice(-2));
    const place = (r) => !outlets.length || outlets.includes(r.outlet);
    const channel = (r) => !r.channel || !ch.length || ch.includes(r.channel);
    const rows =
      d[kind === "purchases" ? "bills" : kind]?.filter(
        (r) => selected(r) && place(r) && channel(r),
      ) || [];
    const empty =
      "No matching records in this selection. Try a different month, outlet or channel.";
    const month = (r) => months[+r.date.slice(5, 7)];
    const dated = by === "month" ? month : "outlet";
    const sort = (table, n = 1) => table.sort((a, b) => (a[n] - b[n]) * (low ? 1 : -1));
    const result = {
      state: s,
      scope: [period, ...outlets, ...ch].join(" · "),
      facts: [],
      note: [],
      blocks: [],
      sources: [],
      suggestions: [],
    };
    function source(key, rs, columns) {
      if (rs.length) result.sources.push({ name: names[key], columns, rows: rs });
    }
    function table(title, headers, body, format = [], limited = true) {
      const take = limited && limit ? body.slice(0, limit) : body;
      if (take.length)
        result.blocks.push({
          title,
          headers,
          rows: take.map((row) =>
            row.map((x, i) =>
              format[i] === "n" ? num(x) : format[i] === "s" || i === 0 ? x : money(x),
            ),
          ),
        });
    }
    function main(title, amount, lead, facts, notes, suggestions) {
      Object.assign(result, {
        title,
        amount,
        lead,
        facts,
        note: notes.filter(Boolean),
        suggestions,
      });
      return result;
    }
    if (kind === "audit") {
      const p = d.pay;
      result.scope = "Full workbook · 30 Nov 2026";
      table("Import checks", ["Check", "Rows"], Object.entries(d.issues), ["s", "n"]);
      source(
        "pay",
        p.filter((r) => r.status !== "Reconciled"),
        "A, N–R",
      );
      return main(
        "Bank transfers matched",
        p.filter((r) => r.bankRow).length + " of " + p.filter((r) => r.received != null).length,
        "Each received transfer was checked against its bank reference, date and amount.",
        [
          ["Missing payouts", p.filter((r) => r.status === "Not received").length],
          ["Short receipts", p.filter((r) => r.status === "Short received").length],
          ["Not yet due", p.filter((r) => r.status.startsWith("Pending")).length],
        ],
        [
          "Outlet codes and spelling variants map to the Outlets tab. Vendor IDs preserve the identity of suppliers with similar names. Missing GSTINs stay blank.",
        ],
        ["Show outstanding aggregator payouts", "Petty cash without bills"],
      );
    }
    if (kind === "pay") {
      if (!rows.length)
        return fallback(
          "No payout was scheduled for that date. Try the full month or ask for daily net sales.",
        );
      const sales = d.sales.filter((r) => selected(r) && place(r) && channel(r));
      const settled = sum(rows, "received"),
        net = sum(sales, "net"),
        gap = net - settled;
      const missing = rows.filter((r) => r.status === "Not received"),
        short = rows.filter((r) => r.status === "Short received"),
        pending = rows.filter((r) => r.status.startsWith("Pending"));
      const shortfall = sum(short, "expected") - sum(short, "received"),
        unpaid = sum(missing, "expected");
      const pendingTotal = sum(pending, "expected"),
        expected = sum(rows, "expected"),
        base = sum(rows, "value");
      const bankRows = new Set(rows.map((r) => r.bankRow).filter(Boolean));
      const bank = d.bank.filter((b) => bankRows.has(b.row));
      const entries =
        by === "month"
          ? mo.map((i) => months[i])
          : outlets.length
            ? outlets
            : Object.values(d.outlets);
      const matches = (r, id) => (by === "month" ? month(r) === id : r.outlet === id);
      const grid = sort(
        entries.map((id) => {
          const p = rows.filter((r) => matches(r, id)),
            v = sum(
              sales.filter((r) => matches(r, id)),
              "net",
            ),
            paid = sum(p, "received");
          return [
            id,
            v,
            paid,
            v - paid,
            sum(
              p.filter((r) => !r.status.startsWith("Pending")),
              "expected",
            ) - paid,
          ];
        }),
        3,
      );
      const first = grid[0],
        when = by === "month" ? "Month" : "Outlet";
      const exceptions = rows.filter((r) => r.status !== "Reconciled");
      const audit = exceptions.map((r) => [
        r.outlet,
        asDate(r.date),
        r.status,
        r.expected - (r.received ?? 0),
        r.id,
      ]);
      if (s.exceptions)
        table(
          "Settlement exceptions",
          ["Outlet", "Date", "Status", "Gap", "Settlement"],
          audit,
          ["s", "s", "s", null, "s"],
          false,
        );
      table(
        "Sales versus receipts",
        [when, "Net sales", "Received", "Sales gap", "Past shortfall"],
        grid,
      );
      table(
        "How the payout was calculated",
        ["Item", "Amount"],
        [
          ["Order value for settlement weeks", base],
          ["Commission", -sum(rows, "commission")],
          ["GST on commission", -sum(rows, "tax")],
          ["Penalties", -sum(rows, "penalties")],
          ["Ads & promotions", -sum(rows, "ads")],
          ["TDS", -sum(rows, "tds")],
          ["Expected payout", expected],
          ["Missing transfers", -unpaid],
          ["Short receipts", -shortfall],
          ["Not yet due", -pendingTotal],
          ["Received", settled],
        ],
        [],
        false,
      );
      if (!s.exceptions)
        table(
          "Settlement exceptions",
          ["Outlet", "Date", "Status", "Gap", "Settlement"],
          audit,
          ["s", "s", "s", null, "s"],
          false,
        );
      if (ch.length > 1)
        table(
          "By platform",
          ["Platform", "Expected", "Received", "Missing or short", "Not yet due"],
          group(rows, "channel", (p) => [
            sum(p, "expected"),
            sum(p, "received"),
            sum(
              p.filter((r) => !r.status.startsWith("Pending")),
              "expected",
            ) - sum(p, "received"),
            sum(
              p.filter((r) => r.status.startsWith("Pending")),
              "expected",
            ),
          ]),
        );
      source("pay", rows, "A–P, R");
      source("sales", sales, "A, D–F, K");
      source("bank", bank, "A, C, F");
      const dates = [...new Set(rows.map((r) => r.start))].sort(),
        ends = rows.map((r) => r.end).sort();
      const verified =
        bank.length === rows.filter((r) => r.received != null).length &&
        sum(bank, "credit") === settled;
      const title = ch.length === 1 ? ch[0] : "Delivery platforms";
      const key = [
        ["commission", "Commission"],
        ["penalties", "Penalties"],
        ["ads", "Ads"],
        ["tds", "TDS"],
      ].find(([k, v]) => q.includes(v.toLowerCase()) && !/payout|sales/.test(q));
      const exceptionView = s.exceptions || /outstanding|not yet due/.test(q);
      const [headline, value] = key
        ? [key[1], sum(rows, key[0])]
        : exceptionView
          ? /short/.test(q)
            ? ["Short receipts", shortfall]
            : /not yet due|pending/.test(q)
              ? ["Not yet due", pendingTotal]
              : /missing|not received/.test(q)
                ? ["Missing transfers", unpaid]
                : ["Unreceived incl. not yet due", unpaid + pendingTotal]
          : ["Received", settled];
      return main(
        title + " · " + headline,
        money(value),
        (gap === 0
          ? "Receipts match net sales. "
          : "Sales less receipts came to " + money(gap) + ". ") +
          (grid.length > 1
            ? first[0] +
              " had the " +
              (low ? "smallest" : "largest") +
              " gap at " +
              money(first[3]) +
              ". "
            : "") +
          "After fees and timing, " +
          money(unpaid + shortfall) +
          " was missing or short.",
        [
          ["Net sales", money(net)],
          ["Expected payout", money(expected)],
          ["Received", money(settled)],
        ],
        [
          "Sales use order dates. Payouts use scheduled payment dates. The selected settlements span " +
            asDate(dates[0]) +
            " to " +
            asDate(ends.at(-1)) +
            ".",
          "The gap includes " +
            money(net - base) +
            " from different sales periods, " +
            money(base - expected) +
            " in deductions, " +
            money(unpaid) +
            " missing and " +
            money(shortfall) +
            " short." +
            (pendingTotal ? " Another " + money(pendingTotal) + " was not yet due." : ""),
          verified
            ? bank.length + " bank credits matched by reference, amount and date."
            : "Some receipts could not be independently matched in the bank.",
        ],
        [
          "And " + (ch[0] === "Zomato" ? "Swiggy" : "Zomato") + "?",
          "Which outlet has the biggest gap?",
          "And in November?",
        ],
      );
    }
    if (kind === "sales") {
      if (!rows.length) return fallback(empty);
      const value = (rs) =>
        metric === "average" ? Math.round(sum(rs, "net") / sum(rs, "orders")) : sum(rs, metric);
      const show = (v) => (metric === "orders" ? num(v) : money(v));
      if(s.growth){
        const ordered=[...mo].sort((a,b)=>a-b), before=rows.filter(r=>+r.date.slice(5,7)===ordered[0]),after=rows.filter(r=>+r.date.slice(5,7)===ordered[1]);
        if(!before.length||!after.length)return fallback("There are no matching records for both months.");
        const a=value(before),b=value(after),change=b-a;
        const pct=a===0?null:change/a*100;
        source("sales",rows,"A, E–P");
        table("Monthly comparison",["Month",labels[metric]],[[months[ordered[0]],a],[months[ordered[1]],b]],["s",metric==="orders"?"n":null]);
        return main(labels[metric]+" growth",pct===null?"Undefined at zero baseline":pct.toFixed(2)+"%",
          months[ordered[0]]+" to "+months[ordered[1]]+" changed by "+show(change)+".",
          [["Starting month",show(a)],["Ending month",show(b)],["Change",show(change)]],
          ["Growth uses (ending minus starting) divided by starting. Months are compared chronologically."],
          ["Show monthly net sales","Break it down by outlet"]);
      }
      const key = by === "channel" ? "channel" : dated;
      const grid = sort(group(rows, key, (rs) => [value(rs), sum(rs, "orders"), sum(rs, "net")]));
      const label = by === "channel" ? "Channel" : by === "month" ? "Month" : "Outlet";
      const rank =
        grid.length > 1 &&
        /best|worst|top|highest|lowest|least|busiest|biggest|largest|most|perform|rank|sabse|weakest|strongest/.test(
          q,
        );
      const first = grid[0],
        val = value(rows);
      const regular = metric === "net" || metric === "orders";
      table(
        "By " + label.toLowerCase(),
        regular
          ? [label, labels[metric], metric === "orders" ? "Net sales" : "Orders"]
          : [label, labels[metric], "Orders", "Net sales"],
        regular ? grid.map(([id, v, n, z]) => [id, v, metric === "orders" ? z : n]) : grid,
        ["s", metric === "orders" ? "n" : null, regular && metric === "orders" ? null : "n"],
      );
      if (by !== "channel" && ch.length !== 1)
        table(
          "Channel mix",
          ["Channel", "Net sales", "Orders"],
          sort(group(rows, "channel", (rs) => [sum(rs, "net"), sum(rs, "orders")])),
          ["s", null, "n"],
          false,
        );
      source("sales", rows, "A, D–P");
      return main(
        rank ? first[0] + " · " + labels[metric] : labels[metric],
        show(rank ? first[1] : val),
        (grid.length > 1
          ? first[0] +
            " ranked " +
            (low ? "lowest" : "highest") +
            " by " +
            labels[metric].toLowerCase() +
            " at " +
            show(first[1]) +
            ". "
          : "") +
          (rank
            ? "The selected total was " + show(val) + "."
            : "Based on " + num(rows.length) + " sales records."),
        [
          ["Net sales", money(sum(rows, "net"))],
          ["Orders", num(sum(rows, "orders"))],
          ["Avg. per order", money(Math.round(sum(rows, "net") / sum(rows, "orders")))],
        ],
        [
          "Net sales exclude GST and subtract discounts and loyalty redemptions. “Best” defaults to net sales. Last month means November, the last complete month in the file.",
        ],
        ["Break it down by channel", "And October?", "Which outlet had the most orders?"],
      );
    }
    if (kind === "bills" || kind === "purchases" || kind === "catering") {
      const clients = kind === "catering",
        buying = kind === "purchases";
      let invoices = rows.filter(
        (r) =>
          (clients ||
            ((!s.code || r.id === s.code) && (!s.category || r.category === s.category))) &&
          (!s.onlyPartial || r.status === "Part paid"),
      );
      if (!buying)
        invoices = invoices.filter(
          (r) =>
            r.due > 0 &&
            (!s.overdue || r.deadline < d.cutoff) &&
            (!s.onlyFuture || r.deadline >= d.cutoff),
        );
      if (!invoices.length)
        return fallback(
          "No matching " +
            (buying ? "purchases" : "open bills") +
            " at the 30 Nov snapshot. Check the invoice month or outlet.",
        );
      const total = sum(invoices, "total"),
        paid = sum(invoices, "paid"),
        due = sum(invoices, "due");
      const overdue = (rs) =>
        sum(
          rs.filter((r) => r.deadline < d.cutoff),
          "due",
        );
      const late = overdue(invoices),
        closing = d.bank.at(-1).balance;
      const id = clients ? "client" : "id",
        title = clients ? "Client" : "Vendor";
      const grid = sort(
        group(invoices, id, (rs) => [
          sum(rs, "due"),
          overdue(rs),
          rs.length,
          rs.map((r) => r.deadline).sort()[0],
          rs[0].vendor,
        ]),
      );
      const full = grid.map(([k, open, od, n, old, v]) => [
        clients ? k : k + " · " + v,
        open,
        od,
        n,
        asDate(old) + (old.startsWith("2027") ? " 2027" : ""),
      ]);
      result.scope =
        (mo.length ? period + " invoices · " : "") +
        ["As of 30 Nov 2026", ...outlets, s.category].filter(Boolean).join(" · ");
      source(clients ? "catering" : "bills", invoices, clients ? "A–E, L–R" : "A–D, F–G, N–R");
      if (buying) {
        const key =
          by === "month"
            ? month
            : by === "category"
              ? "category"
              : by === "vendor"
                ? "vendor"
                : "outlet";
        table(
          "Purchases including tax",
          [
            by === "month"
              ? "Month"
              : by === "category"
                ? "Category"
                : by === "vendor"
                  ? "Vendor"
                  : "Location",
            "Invoiced",
            "Paid",
            "Balance",
          ],
          sort(group(invoices, key, (rs) => [sum(rs, "total"), sum(rs, "paid"), sum(rs, "due")])),
        );
        return main(
          s.paidQuery ? "Paid against purchase invoices" : "Purchase invoices",
          money(s.paidQuery ? paid : total),
          num(invoices.length) +
            " bills, including GST. Payments reflect the 30 November snapshot.",
          [
            ["Paid", money(paid)],
            ["Outstanding", money(due)],
            ["Overdue", money(late)],
          ],
          ["Month filters use invoice date."],
          ["By category", "By vendor", "And November?"],
        );
      }
      table(
        (s.overdue ? "Overdue " : "Open ") + (clients ? "receivables" : "bills"),
        [
          title,
          s.overdue ? "Past due" : "Balance",
          ...(s.overdue ? [] : ["Overdue"]),
          "Bills",
          "Earliest due",
        ],
        s.overdue ? full.map(([a, b, c, e, f]) => [a, b, e, f]) : full,
        s.overdue ? ["s", null, "n", "s"] : ["s", null, null, "n", "s"],
      );
      if (!clients) source("bank", [d.bank.at(-1)], "G");
      const details = clients
        ? "If collected, the bank balance would reach " + money(closing + due) + "."
        : "Paying these bills would leave " + money(closing - due) + " in the bank.";
      return main(
        (s.overdue ? "Overdue " : "Open ") + (clients ? "receivables" : "vendor bills"),
        money(due),
        invoices.length +
          (invoices.length === 1 ? " bill" : " bills") +
          " across " +
          grid.length +
          " " +
          (clients ? "client" : "vendor") +
          (grid.length === 1 ? "" : "s") +
          ". " +
          details,
        clients
          ? [
              ["Overdue", money(late)],
              ["Not yet overdue", money(due - late)],
              ["Billed", money(total)],
            ]
          : [
              ["Overdue", money(late)],
              ["Bank balance", money(closing)],
              ["After payment", money(closing - due)],
            ],
        [
          "Overdue means due before 30 Nov. Part payments reduce the balance. The scenario assumes no other cash movements.",
          !clients &&
            "The selection includes " +
              money(
                sum(
                  invoices.filter((r) => r.status === "Part paid"),
                  "due",
                ),
              ) +
              " left on part-paid bills. Grouping uses vendor IDs. Cash excludes unbanked amounts.",
        ],
        clients
          ? ["Only overdue clients", "Catering net sales by outlet"]
          : ["Only overdue vendors", "All outstanding vendors", "Purchases by category"],
      );
    }
    if (!rows.length) return fallback(empty);
    if (kind === "bank") {
      const r = s.bankKind ? rows.filter((b) => b.kind === s.bankKind) : rows;
      if (!r.length) return fallback(empty);
      const closing = rows.at(-1).balance,
        incoming = sum(rows, "credit"),
        out = sum(rows, "debit"),
        open = rows[0].balance + (rows[0].debit || 0) - (rows[0].credit || 0);
      const grid = group(
        r.filter((b) => b.kind !== "Opening"),
        "kind",
        (rs) => [sum(rs, "credit"), sum(rs, "debit")],
      );
      table("Bank movements", ["Type", "Credits", "Debits"], grid);
      source("bank", rows, "A, C, E–G");
      const key = s.bankMetric || (s.bankKind
        ? sum(r, "debit")
          ? "debit"
          : "credit"
        : /deposit|credit|inflow/.test(q)
          ? "credit"
          : /debit|withdraw|outflow/.test(q)
            ? "debit"
            : "balance");
      return main(
        (s.bankKind ? s.bankKind + " · " : "") +
          { balance: "Closing bank balance", debit: "Withdrawals", credit: "Deposits" }[key],
        money(key === "balance" ? closing : sum(r, key)),
        "The operating account closed at " +
          money(closing) +
          " on " +
          asDate(rows.at(-1).date) +
          ".",
        [
          ["Opening", money(open)],
          ["Credits", money(incoming)],
          ["Debits", money(out)],
        ],
        ["Bank entries use transaction dates. Other includes unclassified narrations."],
        ["Which vendors are overdue?", "Rent payments in November"],
      );
    }
    if (kind === "variance") {
      const grid = group(rows, dated, (rs) => [
        sum(rs, "diff"),
        sum(rs, "cash"),
        sum(rs, "upi"),
        rs.length,
      ]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
      table(
        "Largest absolute net differences",
        [by === "month" ? "Month" : "Outlet", "Net", "Cash", "UPI", "Entries"],
        grid,
        ["s", null, null, null, "n"],
      );
      source("variance", rows, "A–B, H–J");
      return main(
        "Net cash and UPI difference",
        money(sum(rows, "diff")),
        grid[0][0] + " had the largest absolute net difference at " + money(grid[0][1]) + ".",
        [
          ["Cash", money(sum(rows, "cash"))],
          ["UPI", money(sum(rows, "upi"))],
          ["Entries", rows.length],
        ],
        [
          "Signed differences compare the closing count and payment app with POS. Offsetting entries can cancel.",
        ],
        ["And October?", "Petty cash without bills"],
      );
    }
    const expenses = rows.filter((r) => !s.missing || r.receipt === "No");
    if (!expenses.length) return fallback(empty);
    const miss = expenses.filter((r) => r.receipt === "No");
    table(
      "Petty cash",
      [by === "month" ? "Month" : "Outlet", "Spend", "Without bill", "Entries"],
      sort(
        group(expenses, dated, (rs) => [
          sum(rs, "amount"),
          sum(
            rs.filter((r) => r.receipt === "No"),
            "amount",
          ),
          rs.length,
        ]),
      ),
      ["s", null, null, "n"],
    );
    source("petty", expenses, "A–C, E–F");
    return main(
      "Petty cash" + (s.missing ? " without bills" : ""),
      money(sum(expenses, "amount")),
      miss.length + " entries lack a bill.",
      [
        ["Entries", expenses.length],
        ["No bill", money(sum(miss, "amount"))],
      ],
      ["Uses the bill availability field. Outlet codes are mapped to names."],
      ["And in November?", "Cash and UPI mismatches"],
    );
  }
  globalThis.Tallyleaf = { answer, money };
})();
