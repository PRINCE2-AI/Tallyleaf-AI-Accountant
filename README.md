# Tallyleaf

**[Try the live web app](https://tallyleaf-namma-oota-pm.mauryaprince476.chatgpt.site/)** · **[Ask on Telegram](https://t.me/Princem34abot)**

A conversational accountant for the fictional Namma Oota Kitchens chain. Ask in [Telegram](https://t.me/Princem34abot) or open `dist/index.html` directly. The web version works offline with no API key. The hosted Telegram bot accepts typed messages. The browser also offers dictation where supported.

Try “How much did Zomato pay us in October, and does it match our sales?” Then ask “And Swiggy?” or “Only Whitefield”. Try “Which vendors are overdue and what happens if we pay them this week?” and “Which outlet did best last month?”

## Approach

- Python imports the Sep–Nov 2026 dummy workbook. Only the fields needed for the demo ship in `dist/ledger.js`. Raw contact details, account numbers and bank narrations stay out of the bundle. Every transaction retains its original row number.
- `dist/language.js` combines explicit accounting terms, date and entity extraction, and a small character trigram nearest-neighbour classifier with inverse document frequency weights for paraphrases. It handles a bounded set of questions in English and some Hinglish. It can miss unfamiliar phrasing. Check the displayed scope. A question outside the available measures may need rephrasing.
- `dist/finance.js` filters and groups the matching records at request time using integer paise. Both clients call the same code. No model generates arithmetic or executes arbitrary code. Follow-ups reuse filters per chat. The web app keeps the last 15 threads on-device. Telegram state expires after 30 minutes or /reset.
- Open **Source rows** for date filters, workbook columns, original row IDs and CSV export. **Print / PDF** prints the selected answer with expanded tables.

## How to check the numbers

Use Node 22+ for the full test suite, including the webhook's SQLite tests. For the independent audit or a fresh import, download the assignment workbook as an XLSX and run the following with Python 3.11+.

```sh
python -m pip install openpyxl
python import_data.py path/to/export.xlsx
python verify.py path/to/export.xlsx
node --test test.cjs regression.cjs webhook-test.cjs
```

The audit compares each outlet and channel by month to Summary, purchase totals by location, outstanding and overdue balances by vendor, weekly orders to settlement values and each bank balance to the preceding balance plus movements. It checks each paid transfer against a unique credit by UTR, date and amount. October Zomato bank credits are also summed directly from original narrations. The shipped snapshot passed 6,013 audit checks, including 190 matched receipts. Tests include a changed-input check and isolated chat sessions.

For browser checks install Playwright for Python and Chrome, start `python -m http.server 8769 --directory dist --bind 127.0.0.1` and run `python qa.py http://127.0.0.1:8769/ test-results`.

## Accounting choices

- “Last month” means November 2026, the final month in the extract. “Best” means highest net sales excluding GST, after discounts and loyalty. Catering sales already appear in Daily sales. Adding the invoice tab again would double-count them.
- Compare Daily sales A, F and K to Aggregator payouts N and O by payment date. Map restaurant IDs through Outlets F and G. A weekly settlement can include orders from the previous month. Show the timing difference, fees, missing transfers, short receipts and amounts not yet due separately. In October, Zomato sales were ₹28,83,611.00 and receipts were ₹23,00,066.65. The ₹5,83,544.35 gap includes a negative timing adjustment. Only ₹1,20,126.12 was missing or short against the expected payout.
- Purchase invoices use day-first dates, canonical vendor IDs and the unpaid portion of each bill. Due dates before 30 November are overdue. On that date, ₹18,60,082.70 of ₹42,11,215.50 was overdue. A month filter selects invoice dates. Balances always reflect the snapshot. Paying overdue bills from the final operating balance leaves ₹1,73,04,949.25 before other movements.
- Expense and cash exceptions standardize outlet codes and known spelling variants. Blank receipts remain distinct from zero. Cash scenarios exclude unbanked cash. The ledger cannot establish net profit.

## Telegram setup

The hosted demo uses the [Telegram Bot API webhook](https://core.telegram.org/bots/api#setwebhook) and a D1 database for conversation context and delivery progress. Run `node build-worker.cjs` to generate the worker and migrations under `dist/`. Deploy with the `DB` binding, apply the migration, and configure `TELEGRAM_BOT_TOKEN` and `TELEGRAM_WEBHOOK_SECRET` through the host's secret settings. Register the `/telegram` URL with the matching `secret_token` and `max_connections=1`. Use a separate bot for local polling.

Create a new bot with [BotFather](https://t.me/BotFather). On Windows, run `./Start-Telegram.ps1` from PowerShell. It prompts for the token on first use and stores it under the current Windows account using DPAPI. To replace it, run `./Connect-Telegram.ps1`. On other platforms inject `TELEGRAM_BOT_TOKEN` into the runner environment and run `node telegram.cjs`. Use one runner per bot. It reads private text messages by long polling. The web app has no access to the token. Replace the Telegram link in the HTML for your own bot.

## AI use and references

OpenAI Codex helped inspect the dummy data, design and implement the importer, question handling, calculations, interface, Telegram adapter and tests. The runtime uses a local classifier and accounting functions. No paid inference API is required. Design references included [FinAI-Agent](https://github.com/Sbboss/FinAIAgent) for finance tools, [Klaudia](https://github.com/Yudhyy/Klaudia) for reconciliation and [Agentic Expense Manager](https://github.com/samsandeepmalik/agentic-expense-manager) for shared channel logic. The implementation here is specific to this assignment.
