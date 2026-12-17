// Compact character n-gram nearest-neighbour intent classifier. These examples
// label operations only. No figures, venue rankings or answers are stored here.
(function () {
  const examples = {
    sales: [
      "net sales revenue turnover",
      "busiest branch by order count",
      "top performing outlet",
      "which store did best",
      "worst location by sales",
      "compare revenue by channel",
      "discount and loyalty",
      "gross business",
      "how many orders",
      "kitni bikri hui",
      "sabse accha outlet",
      "average ticket size",
      "dine in card payments",
    ],
    pay: [
      "platform settlement breakdown",
      "what did the aggregator pay us",
      "cash received from delivery partner",
      "deposit against sales",
      "why did we get less",
      "match our sales",
      "how much was credited",
      "reconcile transfers",
      "where are the missing receipts",
      "payout versus sales",
      "kitna paisa mila",
      "which gap is biggest",
      "payout deductions",
    ],
    bills: [
      "whom do we owe money to",
      "unpaid suppliers",
      "pay all vendors this week",
      "open bills",
      "creditors left to pay",
      "bills past due",
      "overdue vendor balances",
      "who is still waiting for payment",
      "vendor ko kitna dena hai",
      "settle all outstanding accounts",
      "partially paid invoices",
    ],
    purchases: [
      "purchase cost by location",
      "how much did we spend on supplies",
      "purchase invoices by category",
      "total procurement",
      "how much have we paid vendors",
    ],
    bank: [
      "bank balance",
      "money left in the bank",
      "cash position",
      "bank deposits",
      "account withdrawals",
      "salary payments",
      "rent expense",
      "opening and closing bank",
    ],
    catering: [
      "who owes us money",
      "client receivables",
      "outstanding catering bills",
      "customers yet to pay",
      "which clients are overdue",
    ],
    variance: [
      "upi mismatch",
      "cash discrepancy",
      "cash short at closing",
      "cashier variance",
      "difference between cash and upi",
      "cash shortages",
    ],
    petty: [
      "petty cash spending",
      "missing receipts",
      "expenses without a bill",
      "no bills available",
    ],
    audit: [
      "messy data",
      "data quality issues",
      "any inconsistencies in the sheet",
      "what did you clean up",
    ],
  };
  const clean = (s) =>
    s
      .toLowerCase()
      .replace(/[’']/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  function grams(s) {
    const set = new Set();
    for (const t of clean(s).split(" ")) {
      if (
        t.length < 3 ||
        /^(the|was|and|are|how|for|did|have|our|from|what|which|much|this|that|all|who|you|any|can|with)$/.test(
          t,
        )
      )
        continue;
      const w = " " + t + " ";
      for (let i = 0; i < w.length - 2; i++) set.add(w.slice(i, i + 3));
    }
    return set;
  }
  const docs = Object.entries(examples).flatMap(([kind, items]) =>
    items.map((q) => [kind, grams(q)]),
  );
  const df = new Map();
  for (const [, terms] of docs) for (const t of terms) df.set(t, (df.get(t) || 0) + 1);
  const weight = (t) => Math.log(1 + docs.length / (df.get(t) || 1)) ** 2;
  function size(terms) {
    return Math.sqrt([...terms].reduce((v, t) => v + weight(t), 0));
  }
  function predict(q) {
    const x = grams(q),
      len = size(x);
    let score = 0,
      label;
    for (const [kind, y] of docs) {
      const sim = [...y].reduce((s, t) => s + (x.has(t) ? weight(t) : 0), 0) / (size(y) * len);
      if (sim > score) {
        score = sim;
        label = kind;
      }
    }
    return score >= 0.48 ? label : null;
  }
  const months = [
    "",
    "january",
    "february",
    "march",
    "april",
    "may",
    "june",
    "july",
    "august",
    "september",
    "october",
    "november",
    "december",
  ];
  const shortcuts = {
    hsr: "HSR Layout",
    kormangala: "Koramangala",
    "indira nagar": "Indiranagar",
    malleswaram: "Malleshwaram",
    "jp nagar": "JP Nagar",
    "j p nagar": "JP Nagar",
    "e city": "Electronic City",
    "electronic city": "Electronic City",
    ck: "Central Kitchen - Bommasandra",
    "central kitchen": "Central Kitchen - Bommasandra",
    canteen: "Staff Canteen (CK)",
  };
  const platforms = ["Zomato", "Swiggy"];
  const channels = [...platforms, "Catering", "Takeaway", "Dine-in"];
  function parse(question, previous = {}, d = globalThis.LEDGER) {
    const q = clean(question)
      .replace(/\btake away\b/g, "takeaway")
      .replace(/\bdinein\b/g, "dine in")
      .replace(/\bswigy\b/g, "swiggy");
    const has = (t) => (" " + q + " ").includes(" " + clean(t) + " ");
    const fail = (error) => ({ error });
    if (!q || /^(hi|hey|help|start|hello|namaste)$/.test(q))
      return fail(
        "Ask about sales, payouts, unpaid vendors, bank balances, catering dues, petty cash or UPI differences. Try “Which outlet did best last month?”",
      );
    if (
      /\b(profit|ebitda|margin|forecast|predict|inventory|stock price|customer retention|tips)\b/.test(
        q,
      )
    )
      return fail(
        "I can’t establish that from these records. Try net sales by outlet or recorded purchases.",
      );
    if (
      /\b(202[0-57-9]|20[13-9]\d|yesterday|today|last week|this month|this year|last year|next month|quarter)\b/.test(
        q,
      )
    )
      return fail(
        "This workbook covers September to November 2026. Please choose one of those months.",
      );
    let mo = months.flatMap((s, i) =>
      i && (has(s) || has(s.slice(0, 3)) || (i === 9 && has("sept"))) ? [i] : [],
    );
    if (/last month|pichle mahine|pichhle mahine|latest month|previous month/.test(q)) mo = [11];
    if (
      /\b(jan|feb|mar|apr|may|jun|jul|aug|dec)\b/.test(q) ||
      /\b(19\d\d|20\d\d)\b/.test(q.replace(/\b2026\b/g, ""))
    )
      return fail("Available months are September, October and November 2026.");
    if (/\b\d{1,2}\/\d{1,2}/.test(question))
      return fail("Spell out the month, for example 5 October 2026.");
    const exclusion = q.match(/\b(?:except|excluding|without(?!\s+(?:a\s+)?(?:bills?|receipts?)\b)|other than|apart from)\s+(.+)$/)?.[1];
    const growth = /\b(growth|increase|decrease|change|grew|decline)\b/.test(q);
    const iso = question.match(/\b2026-(\d\d)(?:-(\d\d))?\b/);
    if (iso) mo = [+iso[1]];
    if (iso?.[2] === "00") return fail("Please choose a valid day in that month.");
    if (mo.some((i) => i < 9 || i > 11))
      return fail("Available months are September, October and November 2026.");
    let day = iso?.[2] ? +iso[2] : null;
    if (mo.length === 1 && !day) {
      const m = months[mo[0]].slice(0, 3) + "[a-z]*";
      const found = q.match(
        new RegExp(
          "\\b(\\d{1,2})(?:st|nd|rd|th)? " + m + "\\b|\\b" + m + " (\\d{1,2})(?:st|nd|rd|th)?\\b",
        ),
      );
      if (found) day = +(found[1] || found[2]);
    }
    if (
      /\b\d{1,2} (to|through|and) \d{1,2}\b/.test(q) ||
      /\bbetween\b.*\d{1,2} [a-z]+ \band\b.*\d{1,2} [a-z]+/.test(q)
    )
      return fail("Please ask for one day or compare full months.");
    if (day && (day > 31 || (day === 31 && mo[0] !== 10)))
      return fail("Please check the day in that month.");
    if (mo.length === 2 && /through| to |till/.test(q))
      mo = [9, 10, 11].filter((x) => x >= Math.min(...mo) && x <= Math.max(...mo));
    const allPlaces = Object.values(d.outlets);
    let outlets = [
      ...new Set([
        ...allPlaces.filter(has),
        ...Object.entries({ ...shortcuts, ...d.outlets })
          .filter(([k]) => has(k))
          .map(([, v]) => v),
      ]),
    ];
    let ch = channels.filter(has);
    const id = q.match(/\bv\d{3}\b/)?.[0]?.toUpperCase();
    const category = [...new Set(d.bills.map((r) => r.category))].find(
      (c) => has(c) || has(c.split(/[ &/]/)[0]),
    );
    if (exclusion && !Object.entries({...shortcuts,...d.outlets}).some(([k])=>(" "+exclusion+" ").includes(" "+clean(k)+" ")) && !allPlaces.some(o=>exclusion.includes(clean(o)))) return fail("Which outlet should I exclude?");
    const excluded = exclusion ? outlets.filter(o => exclusion.includes(clean(o)) || Object.entries({...shortcuts,...d.outlets}).some(([k,v])=>v===o && (" "+exclusion+" ").includes(" "+clean(k)+" "))) : [];
    if (excluded.length) outlets=allPlaces.filter(o=>!excluded.includes(o));
    const nameMatch = d.bills.find((r) => has(r.vendor));
    const code = id || nameMatch?.id;
    const vendor =
      /vendor|supplier|creditor|payable|owe them|we owe|who do we owe|haven?t (we )?paid|unpaid|past due|overdue|pay them|we pay all|part paid|outstanding bill|settle them|bakaya/.test(
        q,
      ) || code;
    if (
      /\b(mumbai|delhi|mysore|pune|kolkata|hyderabad|chennai|boston|chicago|london|gurgaon|agra|blr(?!0[1-8]\b)\d+)\b/.test(
        q,
      )
    )
      return fail("That location is outside these eight Bengaluru outlets.");
    if (/\b(zepto|ubereats|uber eats|doordash|blinkit|dunzo)\b/.test(q))
      return fail("This sheet has delivery statements for Zomato and Swiggy.");
    const paidQuery = !!vendor && /\b(paid|payment|payments)\b/.test(q) && !/unpaid|havent|not paid|part paid|overdue|owe|outstanding|if we|what if/.test(q);
    const sale =
      /sales?|revenue|best|worst|busiest|turnover|bikri|orders?|ticket|discount|loyalty|gross|net amount|top outlet|perform|billed/.test(
        q,
      );
    const payout =
      /payout|settlemen|aggregator|pay us|reconcil|paid us|deposit from|commission|deduct|penalt|tds|ads|promot|short rece|not received|gap|match|kitna mila|kitna paisa/.test(
        q,
      );
    let kind;
    if (/messy|data quality|duplicates?|clean up|inconsisten|date format|gstin|messiness/.test(q))
      kind = "audit";
    else if (/petty|without (a )?(bill|receipt)|unbilled|no receipt|missing bills/.test(q))
      kind = "petty";
    else if (
      /variance|mismatch|discrepanc|shortage|cashier|cash short|cash difference|upi difference|cash upi|closing count/.test(
        q,
      ) &&
      !ch.some((c) => platforms.includes(c))
    )
      kind = "variance";
    else if (
      /receivable|owes? us|clients?|customer.*pay/.test(q) ||
      (ch.includes("Catering") && /due|unpaid|invoice|received|outstanding|balance|pending/.test(q))
    )
      kind = "catering";
    else if (/\bbuy\b|bought/.test(q)) kind = "purchases";
    else if (
      ch.some((c) => platforms.includes(c)) &&
      /overdue|unpaid|pending|owed|owe|payment|deduction/.test(q)
    )
      kind = "pay";
    else if (paidQuery) kind = "purchases";
    else if (vendor || category || /purchase|procure/.test(q)) {
      kind =
        /purchase|procure|invoiced|spent|spend|paid (to )?(our )?(vendors|suppliers)|how much did we pay/.test(
          q,
        ) && !/unpaid|havent|overdue|owe|outstanding|not paid/.test(q)
          ? "purchases"
          : "bills";
    } else if (
      payout ||
      (ch.some((c) => platforms.includes(c)) &&
        /pay|paid|received|credit|money|gave|mila|bheja|pending|transfer|sent/.test(q))
    )
      kind = "pay";
    else if (sale) kind = "sales";
    else if (
      /bank|cash position|cash left|balance|withdraw|deposit|salary|salaries|rent|power bill/.test(
        q,
      )
    )
      kind = "bank";
    else if (/upi|card|cash collection|cash sales/.test(q)) kind = "sales";
    const follow =
      previous.kind &&
      (/^(and |now |what about|how about|only |aur |just |for |same |show me (the )?(same|breakdown)|break|which (one|of)|why|split|compare (it|them)|by |then |also |what if|what happens)/.test(
        q,
      ) ||
        /\b(them|these|that|those|instead|too|there|each outlet|per outlet|outlet wise|biggest gap|that month)\b/.test(
          q,
        ) ||
        (!kind &&
          (mo.length ||
            outlets.length ||
            ch.length ||
            /highest|lowest|biggest|smallest|more detail|top \d/.test(q))));
    if (follow && !kind) kind = previous.kind;
    if (
      follow &&
      previous.kind === "pay" &&
      /why|what about|^and |biggest gap|^aur /.test(q) &&
      !sale &&
      !vendor &&
      !/bank|petty|variance/.test(q)
    )
      kind = "pay";
    if (follow && previous.kind === "bills" && /pay|settle/.test(q) && !ch.length) kind = "bills";
    if (follow && previous.kind === "catering" && vendor && !/vendor/.test(q)) kind = "catering";
    if (
      previous.kind === "pay" &&
      /^(why|show (me )?(deductions|fees)|which (ones|payments) (are|were) missing)/.test(q)
    ) {
      kind = "pay";
    }
    if (!kind) kind = predict(q);
    if (!kind && ch.length) kind = ch.some((c) => platforms.includes(c)) ? "pay" : "sales";
    if (!kind)
      return fail(
        "I couldn’t identify a supported measure. Try “October net sales by channel” or “Which vendors are overdue?”",
      );
    const carry =
      !!previous.kind &&
      kind === previous.kind &&
      (follow ||
        /^(which (ones|payments)|show (me )?(deductions|fees)|only|split|top \d|how about)/.test(
          q,
        ));
    if (!mo.length && carry && !/all months|whole period|full period/.test(q)) {
      mo = previous.mo;
      day = previous.day;
    }
    if (
      !outlets.length &&
      carry &&
      !/all (outlets|stores)|each outlet|by outlet|per outlet|outlet wise/.test(q)
    )
      outlets = previous.outlets;
    if (
      !ch.length &&
      carry &&
      !/all channels|both platforms|both aggregators|by channel|each channel/.test(q)
    )
      ch = previous.ch;
    if (kind === "pay") {
      ch = ch.filter((c) => platforms.includes(c));
      if (!ch.length) ch = platforms;
    }
    if (kind === "bank" && outlets.length)
      return fail(
        "The bank has one combined closing balance. Ask for the chain’s bank balance or sales for an outlet.",
      );
    if (kind !== "purchases" && kind !== "bills" && outlets.some((o) => !allPlaces.includes(o)))
      return fail("The central kitchen and staff canteen have purchase records only.");
    let by =
      /by channel|channels|per channel|each channel|breakdown by payment/.test(q) ||
      (ch.length > 1 && kind === "sales")
        ? "channel"
        : /by month|month wise|monthly|each month/.test(q) || mo.length > 1
          ? "month"
          : /category|categories/.test(q)
            ? "category"
            : /by vendor|per vendor|supplier wise/.test(q)
              ? "vendor"
              : "outlet";
    if (
      carry &&
      by === "outlet" &&
      !/outlet|store|location|branch/.test(q) &&
      mo.length === previous.mo.length
    )
      by = previous.by;
    let metric = Object.entries({
      orders: /orders?|busiest/,
      gross: /gross/,
      discount: /discount/,
      loyalty: /loyalty/,
      gst: /gst/,
      billed: /billed/,
      upi: /upi/,
      cash: /cash/,
      card: /card/,
      average: /average|ticket|aov/,
    })
      .filter(([, re]) => re.test(q))
      .map(([k]) => k)
      .at(-1);
    if (!metric) metric = carry && !/net|sales|revenue/.test(q) ? previous.metric : "net";
    if (growth && (kind!=="sales" || mo.length!==2 || day)) return fail("For sales growth, specify two full months, for example September to October.");
    if (/\b(?:under|above|below|more than|less than)\s*(?:rs|inr)?\s*\d/.test(q)) return fail("Amount thresholds are not supported yet. Ask for a ranking or an outlet total.");
    const bankKind = ["Rent", "Salaries", "Power", "GST", "Card", "UPI", "Cash"].find(a=>has(a)&&!(a==="Cash"&&!/deposit/.test(q))) || (/salary/.test(q)?"Salaries":null) || (carry&&!/all|balance|total bank/.test(q)?previous.bankKind:null);
    const bankMetric = /deposit|credit|inflow/.test(q)?"credit":/debit|withdraw|outflow/.test(q)?"debit":/balance/.test(q)?"balance":carry?previous.bankMetric:null;
    const overdue =
      /overdue|past due|late bill/.test(q) ||
      !!(
        carry &&
        previous.overdue &&
        !/all (vendors|bills|outstanding)|including|not yet due/.test(q)
      );
    if (kind === "sales" && /\b(upi|card|cash)\b/.test(q) && ch.some((c) => platforms.includes(c)))
      return fail("The platform collects those orders. Ask for its payouts or net sales.");
    if (kind === "bank" && mo.length === 2 && Math.abs(mo[0] - mo[1]) > 1)
      return fail("For a bank balance, please choose a single month or a continuous period.");
    return {
      kind,
      growth,
      excluded,
      paidQuery: paidQuery || (carry && previous.paidQuery && !/invoiced|purchases|outstanding/.test(q)),
      bankMetric,
      mo,
      day,
      outlets,
      ch,
      metric,
      by,
      overdue,
      code: code || (carry && !/all vendors/.test(q) ? previous.code : null),
      category: category || (carry ? previous.category : null),
      missing:
        /without|no bill|no receipt|missing/.test(q) ||
        (carry && previous.missing && !/all/.test(q)),
      low: /lowest|worst|least|smallest|bottom|weakest/.test(q),
      limit: Math.min(Number(q.match(/\b(?:top|bottom|first) (\d+)\b/)?.[1]) || 0, 100),
      bankKind,
      onlyPartial: /part(ially)? paid/.test(q),
      onlyFuture: /not yet due|not due/.test(q),
      exceptions: /missing|short|not received|unreceived|pending|exceptions|unpaid/.test(q),
      q,
    };
  }
  globalThis.parseQuestion = parse;
})();
