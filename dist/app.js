const $ = (s) => document.querySelector(s);
const glyphs = {
  x: "M6 6l12 12M6 18 18 6",
  plus: "M12 5v14M5 12h14",
  menu: "M3 5h18M3 12h18M3 19h18",
  shop: "M4 11v10h16V11M2 8l3-5h14l3 5a3.33 3.33 0 0 1-6.66 0 3.33 3.33 0 0 1-6.66 0A3.33 3.33 0 0 1 2 8ZM9 21v-6h6v6",
  calendar: "M4 5h16v16H4zM8 3v5m8-5v5M4 11h16",
  chat: "M21 12a9 9 0 0 1-13 8L3 21l1-5a9 9 0 1 1 17-4Z",
  book: "M12 6Q8 3 2 5v15q6-2 10 1 4-3 10-1V5q-6-2-10 1v15",
  db: "M3 6a9 3.5 0 1 1 18 0 9 3.5 0 1 1-18 0v12a9 3.5 0 1 0 18 0V6M3 12a9 3.5 0 1 0 18 0",
  mic: "M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v4",
  send: "M3 3l18 9-18 9 3-9zM6 12h15",
  receipt: "M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2zM9 9h6m-6 5h4",
  compare: "M3 19h18M6 15V8m6 7V4m6 11v-5",
  wallet: "M20 9V7H5a2 2 0 0 1 0-4h12v4M3 5v13a2 2 0 0 0 2 2h15v-4M21 11h-5a2 2 0 0 0 0 5h5z",
  copy: "M9 9h12v12H9zM15 5V3H3v12h2",
  print: "M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6z",
  down: "M5 9l7 7 7-7",
  download: "M12 3v12m-4-4 4 4 4-4M4 17v4h16v-4",
};
function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML =
    '<path stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" fill="none" d="' +
    glyphs[name] +
    '"/>';
  return svg;
}
for (const el of document.querySelectorAll("[data-icon]")) el.prepend(icon(el.dataset.icon));
function add(parent, tag, text, cls) {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (cls) el.className = cls;
  parent.append(el);
  return el;
}
function btn(p, text, fn, cls, ico) {
  const b = add(p, "button", text, cls);
  b.type = "button";
  b.onclick = fn;
  if (ico) b.prepend(icon(ico));
  return b;
}
const welcome = [
  "How much did Zomato pay us in October?",
  "Which vendors haven’t we paid yet?",
  "Which outlet did best last month?",
];
const more = [
  "Compare October Zomato payouts to sales by outlet",
  "Which vendors are overdue and what if we pay them?",
  "Compare September and November sales",
  "Top 3 outlets by orders in October",
  "Swiggy commission in November",
  "Outstanding catering invoices",
  "October bank deposits",
  "Petty cash without bills",
  "Cash and UPI mismatches by outlet",
  "Purchases by category",
  "Show data quality issues",
];
const log = $("#log"),
  input = $("#input"),
  modal = $("dialog"),
  content = $("#content"),
  scrollbox = $("#scroll");
let chats = [],
  current = null,
  state = {},
  sessionOK = true;
try {
  chats = JSON.parse(localStorage.getItem("leaf.1") || "[]");
  if (!Array.isArray(chats)) chats = [];
} catch {
  sessionOK = false;
}
function persist() {
  try {
    localStorage.setItem("leaf.1", JSON.stringify(chats));
  } catch {
    sessionOK = false;
  }
}
const hide = () => document.body.classList.remove("open");
$("#menu").onclick = () => document.body.classList.add("open");
$("#shade").onclick = $("#close").onclick = hide;
function recent() {
  const p = $("#recent");
  p.replaceChildren();
  if (!chats.length) add(p, "p", "Your chats will appear here.");
  for (const c of chats) {
    const b = btn(p, "", () => select(c), c === current ? "active" : "", "chat");
    b.title = c[0];
    add(b, "span", c[0]);
  }
  if (chats.length)
    btn(p, "Clear chats", () => {
      if (confirm("Remove all saved chats from this browser?")) {
        chats = [];
        persist();
        select(null);
      }
    });
}
function select(c) {
  hide();
  current = c;
  state = {};
  log.replaceChildren();
  $("#home").hidden = !!c;
  input.value = "";
  resize();
  if (c) for (const q of c) render(q);
  recent();
  scrollbox.scrollTop = c ? log.lastChild.offsetTop - log.offsetTop : 0;
  input.focus();
}
function ask(question) {
  const q = question.trim().slice(0, 600);
  if (!q) return;
  if (modal.open) modal.close();
  hide();
  $("#home").hidden = true;
  $("#notice").textContent = "";
  if (!current) current = [];
  current.push(q);
  chats = [current, ...chats.filter((c) => c !== current)].slice(0, 15);
  persist();
  recent();
  input.value = "";
  resize();
  render(q);
  log.lastChild.scrollIntoView({ block: "start" });
}
function show(title) {
  hide();
  content.replaceChildren();
  $("dialog h2").textContent = title;
  modal.showModal();
  modal.scrollTop = 0;
}
$(".dialogtop button").onclick = () => modal.close();
function ideas(root, list) {
  list.forEach((q, i) => {
    const b = btn(root, q, () => ask(q), "idea");
    const tile = document.createElement("span");
    tile.className = "tile";
    tile.append(icon(["wallet", "receipt", "compare"][i % 3]));
    b.prepend(tile);
  });
}
ideas($("#ideas"), welcome);
$("#guide").onclick = () => {
  show("Try a question");
  add(
    content,
    "p",
    "Choose a starting point, then try a follow-up like “And in November?” or “Only Whitefield”.",
  );
  ideas(content, more);
};
$("#how").onclick =
  $("#period").onclick =
  $("#info").onclick =
    () => {
      show("About the data");
      for (const [t, p] of [
        [
          "Namma Oota Kitchens",
          "A fictional Bengaluru chain. This read-only sample covers 1 September to 30 November 2026. “Last month” refers to November 2026.",
        ],
        [
          "Payouts and sales",
          "Order dates determine sales. Scheduled payment dates determine payouts. Weekly periods can cross months. Received amounts are checked against bank credits using the transfer reference, date and amount.",
        ],
        [
          "Bills and cash",
          "Open balances include partially paid bills. Overdue means due before 30 November. Payment scenarios start with the closing bank balance and assume no other movements.",
        ],
        [
          "Source rows",
          "Each answer is calculated in paise. Open Source rows below an answer to see the matching sheet rows or download a CSV.",
        ],
        [
          "Privacy",
          "Typed questions run in this browser. Recent chats stay on this device. Optional dictation may use your browser’s speech service.",
        ],
      ]) {
        add(content, "h3", t);
        add(content, "p", p);
      }
      ideas(content, ["Show data quality issues"]);
    };
function grid(root, headers, rows, max = 5) {
  const wrap = add(root, "div", null, "data"),
    t = add(wrap, "table"),
    h = add(t.createTHead(), "tr");
  headers.forEach((k) => add(h, "th", k));
  const body = t.createTBody();
  let count = 0;
  function expand(n) {
    for (const row of rows.slice(count, n)) {
      const tr = add(body, "tr");
      row.forEach((v) => add(tr, "td", v ?? "—"));
      count++;
    }
  }
  expand(max);
  if (rows.length > max) {
    const b = btn(
      root,
      "Show all " + rows.length + " rows",
      () => {
        expand(rows.length);
        b.remove();
      },
      "more",
    );
    b.dataset.expand = "true";
  }
}
function proof(a) {
  show("Source rows");
  add(
    content,
    "p",
    a.scope + ". Row numbers refer to the original workbook. Monetary values below are INR.",
  );
  for (const src of a.sources) {
    const details = add(content, "details", null, "source");
    add(details, "summary", src.name + " · " + src.columns + " · " + src.rows.length + " rows");
    const fields = Array.from(new Set(src.rows.flatMap((r) => Object.keys(r))));
    const cells = src.rows.map((r) =>
      fields.map((k) =>
        typeof r[k] === "number" && !["row", "bankRow", "orders"].includes(k)
          ? (r[k] / 100).toFixed(2)
          : r[k],
      ),
    );
    btn(
      details,
      "Download CSV",
      () => {
        const csv = [fields, ...cells]
          .map((row) => row.map((x) => '"' + String(x ?? "").replaceAll('"', '""') + '"').join(","))
          .join("\r\n");
        const link = document.createElement("a");
        link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
        link.download = src.name + ".csv";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      },
      "more",
      "download",
    );
    grid(details, fields, cells, 60);
    if (src === a.sources[0]) details.open = true;
  }
}
function render(q) {
  const art = add(log, "article");
  add(art, "p", q, "question");
  const a = Tallyleaf.answer(q, state);
  state = a.state;
  const meta = add(art, "div", null, "meta");
  const img = add(meta, "img");
  img.src = "leaf.svg";
  img.alt = "";
  add(meta, "b", "Tallyleaf");
  add(meta, "span", a.scope);
  if (a.error) add(art, "p", a.error);
  else {
    const card = add(art, "div", null, "result");
    add(card, "div", a.title, "label");
    add(card, "div", a.amount, "amount");
    add(card, "p", a.lead, "lead");
    const facts = add(card, "div", null, "facts");
    for (const [label, value] of a.facts) {
      const cell = add(facts, "div");
      add(cell, "span", label);
      add(cell, "b", value);
    }
    for (const [i, b] of a.blocks.entries()) {
      const det = add(art, "details");
      add(det, "summary", b.title);
      det.open = i === 0;
      grid(det, b.headers, b.rows, 5);
    }
    for (const n of a.note) add(art, "p", n, "note");
    const actions = add(art, "div", null, "actions");
    btn(actions, "Source rows", () => proof(a), "", "db");
    const cp = btn(
      actions,
      "Copy answer",
      async () => {
        const copy = [
          q,
          a.scope,
          a.title + " " + a.amount,
          a.lead,
          ...a.facts.map((r) => r.join(" ")),
          ...a.note,
          ...a.blocks.flatMap((b) => [
            b.title,
            b.headers.join("\t"),
            ...b.rows.map((r) => r.join("\t")),
          ]),
        ].join("\n");
        try {
          await navigator.clipboard.writeText(copy);
          cp.lastChild.textContent = "Copied";
          setTimeout(() => (cp.lastChild.textContent = "Copy answer"), 1800);
        } catch {
          show("Copy answer");
          const t = add(content, "textarea", copy);
          t.rows = 12;
          t.style.width = "100%";
          t.select();
        }
      },
      "",
      "copy",
    );
    btn(
      actions,
      "Print / PDF",
      () => {
        const folded = [...art.querySelectorAll("details:not([open])")];
        folded.forEach((x) => (x.open = true));
        art.querySelectorAll("[data-expand]").forEach((b) => b.click());
        art.classList.add("printing");
        window.print();
        art.classList.remove("printing");
        folded.forEach((x) => (x.open = false));
      },
      "",
      "print",
    );
  }
  const chips = add(art, "div", null, "chips");
  for (const t of a.suggestions) btn(chips, t, () => ask(t), "chip");
}
function resize() {
  input.style.height = "auto";
  input.style.height = input.scrollHeight + "px";
}
input.oninput = resize;
$("#form").onsubmit = (e) => {
  e.preventDefault();
  ask(input.value);
};
input.onkeydown = (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    ask(input.value);
  }
};
$("#new").onclick = $("#fresh").onclick = () => select(null);
const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
let listening;
$("#mic").onclick = () => {
  if (!Speech) {
    $("#notice").textContent = "Dictation unavailable. Type here or use your keyboard microphone.";
    return;
  }
  if (listening) {
    listening.stop();
    return;
  }
  const mic = new Speech();
  listening = mic;
  mic.lang = "en-IN";
  $("#mic").classList.add("live");
  $("#notice").textContent = "Listening…";
  mic.onresult = (e) => {
    input.value = e.results[0][0].transcript;
    resize();
    input.focus();
    $("#notice").textContent = "Review the text, then send.";
  };
  mic.onerror = () =>
    ($("#notice").textContent =
      "Could not hear a question. Check microphone access or type below.");
  mic.onend = () => {
    listening = null;
    $("#mic").classList.remove("live");
    if ($("#notice").textContent === "Listening…") $("#notice").textContent = "";
  };
  mic.start();
};
if (innerWidth < 540) input.placeholder = "Ask about finances…";
recent();
