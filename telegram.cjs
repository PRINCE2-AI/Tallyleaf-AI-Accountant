// Node 20+, private DMs only. The token never enters the browser bundle.
for (const file of ["ledger", "language", "finance"]) require("./dist/" + file + ".js");
const fs = require("node:fs");
const path = require("node:path");
const token = process.env.TELEGRAM_BOT_TOKEN;
const chats = new Map();
const buttons = [
  "October Zomato payouts vs sales",
  "Which outlet did best last month?",
  "Which vendors are overdue?",
];
function reply(msg, now = Date.now()) {
  if (msg?.chat?.type !== "private" || msg.from?.is_bot) return null;
  const id = msg.chat.id,
    q = msg.text?.trim().slice(0, 600);
  const last = chats.get(id);
  for (const [key, r] of chats) if (now - r.time >= 1800000) chats.delete(key);
  if (!q || /^\/(start|help|reset)/.test(q)) {
    if (q) chats.delete(id);
    return {
      lines: [
        q
          ? "Tallyleaf • Namma Oota Kitchens\nAsk about Sep–Nov 2026 sales, bills and payouts. Use /reset to start again."
          : "Please type your question. This channel accepts text.",
      ],
      suggestions: buttons,
    };
  }
  const a = Tallyleaf.answer(q, last && now - last.time < 1800000 ? last.state : {});
  if (a.error) return { lines: [a.error], suggestions: buttons };
  chats.set(id, { state: a.state, time: now });
  const lines = [
    a.scope,
    a.title + "  " + a.amount,
    a.lead,
    ...a.facts.map((f) => f.join("  ")),
    ...a.note,
  ];
  for (const b of a.blocks) {
    lines.push("\n" + b.title, b.headers.join(" / "));
    for (const r of b.rows) lines.push(r.join(" · "));
  }
  lines.push(
    "\nSources",
    ...a.sources.map((t) => t.name + " " + t.columns + " (" + t.rows.length + " rows)"),
  );
  return { lines, suggestions: a.suggestions };
}
function chunks(lines) {
  const out = [""];
  for (const line of lines) {
    if (out.at(-1).length + line.length >= 3900) out.push("");
    out[out.length - 1] += line + "\n";
  }
  return out;
}
async function api(method, body) {
  const res = await fetch("https://api.telegram.org/bot" + token + "/" + method, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(42000),
  });
  if (!res.ok) throw new Error("Telegram returned HTTP " + res.status);
  const json = await res.json();
  if (!json.ok) throw new Error("Telegram request unsuccessful");
  return json.result;
}
async function start() {
  if (!token) throw new Error("Set TELEGRAM_BOT_TOKEN or use Connect-Telegram.ps1.");
  const me = await api("getMe", {});
  const info = await api("getWebhookInfo", {});
  if (info.url) throw new Error("This bot already has a webhook. Choose a new bot.");
  const url = "https://t.me/" + me.username;
  console.log(url);
  if (process.env.LOCALAPPDATA)
    fs.writeFileSync(path.join(process.env.LOCALAPPDATA, "Tallyleaf", "status.txt"), url);
  let offset;
  while (true) {
    try {
      const batch = await api("getUpdates", { timeout: 25, offset, allowed_updates: ["message"] });
      for (const item of batch) {
        offset = item.update_id + 1;
        const r = reply(item.message);
        if (!r) continue;
        for (const text of chunks(r.lines))
          await api("sendMessage", {
            chat_id: item.message.chat.id,
            text,
            reply_markup: {
              keyboard: r.suggestions.map((t) => [{ text: t }]),
              resize_keyboard: true,
              one_time_keyboard: true,
            },
          });
      }
    } catch (e) {
      if (/HTTP (401|409)/.test(e.message)) throw e;
      console.warn("Connection interrupted. Retrying.");
      await new Promise((res) => setTimeout(res, 5000));
    }
  }
}
module.exports = { reply, chunks };
if (require.main === module)
  start().catch((e) => {
    console.error(e.message.replaceAll(token || "n/a", "[hidden]"));
    process.exitCode = 1;
  });
