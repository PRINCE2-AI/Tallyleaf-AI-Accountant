const test = require("node:test"),
  assert = require("node:assert/strict");
const { reply, chunks } = require("./telegram.cjs");
const { answer } = Tallyleaf;
const cases = [
  [
    "How much did Zomato pay us in October, and does it match our sales?",
    "₹23,00,066.65",
    "Whitefield",
  ],
  ["Which vendors haven’t we paid, and how much do we owe them?", "₹42,11,215.50", "41 vendors"],
  ["Which outlet did best last month?", "₹24,01,319.00", "Koramangala"],
  [
    "Which vendors are overdue, and what happens to cash if we pay them all this week?",
    "₹18,60,082.70",
    "₹1,73,04,949.25",
  ],
  ["Zomato net sales in October", "₹28,83,611.00"],
  ["Compare September and November sales", "₹2,91,67,000.00"],
  ["How much did Swiggy pay us in October?", "₹21,57,094.89"],
  ["Net sales for Kormangala last month", "₹24,01,319.00"],
  ["Indira Nagar October sales", "₹27,33,391.00"],
  ["BLR04 Sep revenue", "₹21,43,881.00"],
  ["Petty cash without receipts", "₹27,780.00"],
  ["Cash and UPI differences", "−₹12,370.00"],
  ["Purchases by category", "₹1,07,93,153.30"],
  ["Who owes us money?", "₹14,20,172.60"],
  ["Outstanding aggregator payouts", "₹11,18,173.11"],
  ["Aggregator short receipts", "₹15,710.00"],
  ["Closing bank balance", "₹1,91,65,031.95"],
  ["Top 3 outlets by orders in October", "5,378"],
  ["Show data quality checks", "190 of 190"],
  ["Which bills from V014 are outstanding?", "₹4,96,146.00"],
  ["Zomato ne October mein kitna paisa diya", "₹23,00,066.65"],
  ["November mein kitni bikri hui?", "₹1,45,88,351.00"],
];
for (const [q, amount, detail] of cases)
  test(q, () => {
    const a = answer(q);
    assert.equal(a.amount, amount, a.error);
    if (detail) assert.ok(a.lead.includes(detail));
    assert.ok(a.sources.length);
  });
test("apples-to-apples reconciliation, eight branches and exceptions", () => {
  const a = answer(
    "Compare Zomato payouts to sales for each outlet in October. Which gap is biggest?",
  );
  assert.equal(a.blocks[0].rows.length, 8);
  assert.deepEqual(a.blocks[0].rows[0], [
    "Whitefield",
    "₹3,78,344.00",
    "₹2,49,870.73",
    "₹1,28,473.27",
    "₹64,964.27",
  ]);
  assert.equal(a.sources[0].rows.length, 40);
  assert.equal(a.sources[2].rows.length, 38);
  assert.match(a.lead, /1,20,126.12/);
  assert.equal(a.blocks[2].rows.length, 3);
});
test("same query, changed row, changed result", () => {
  const d = structuredClone(LEDGER);
  d.sales.find((r) => r.channel === "Zomato" && r.date === "2026-10-02").net += 111;
  assert.equal(answer("October Zomato net sales", {}, d).amount, "₹28,83,612.11");
});
test("the last day of the snapshot is not overdue", () => {
  const a = answer("Overdue vendors");
  assert.ok(a.sources[0].rows.every((r) => r.deadline < "2026-11-30"));
  assert.equal(a.blocks[0].rows.length, 31);
});
test("do not silently return the full period for an unavailable request", () => {
  for (const q of [
    "July sales",
    "profit in October",
    "Delhi sales",
    "What is the weather?",
    "2025 revenue",
    "31 November sales",
    "Swiggy sales in Dec",
    "Uber Eats payouts",
  ])
    assert.ok(answer(q).error, q);
});
test("follow-ups retain outlet and month, including after a clarification", () => {
  let a = answer("October Zomato payouts for Whitefield");
  a = answer("weather?", a.state);
  assert.ok(a.error);
  const b = answer("And Swiggy?", a.state);
  assert.equal(b.scope, "Oct 2026 · Whitefield · Swiggy");
  assert.equal(answer("And in November?", b.state).scope, "Nov 2026 · Whitefield · Swiggy");
  const c = answer("Which vendors are overdue?");
  assert.match(answer("If we pay them this week?", c.state).lead, /1,73,04,949.25/);
});
test("private Telegram sessions are independent and replies fit message limits", () => {
  const send = (id, text, now = 10) => reply({ chat: { id, type: "private" }, text }, now);
  send(1, "Zomato October payouts");
  send(2, "Indiranagar net sales in November");
  assert.match(send(1, "And Swiggy?").lines[1], /21,57,094.89/);
  assert.match(send(2, "And October?").lines[1], /27,33,391/);
  assert.ok(chunks(send(1, "Which vendors are unpaid?").lines).every((s) => s.length < 4096));
  assert.equal(reply({ chat: { type: "group" }, text: "hello" }), null);
  assert.equal(send(2, "And October?", 1900000).lines.length, 1);
});
