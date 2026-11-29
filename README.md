# AI Expense Insights

Master Build Prompt — AI Expense Tracker

Build a web app where users log expenses in plain language, get them auto-categorized by AI, and view monthly spending insights. Below is the full spec: features, data model, calculation logic, and where AI is used vs. where plain app code is used.

1. Currency setup

On first use, the user selects their currency from a dropdown: INR / EUR / USD.

This is set once per tracker and applies to all expenses logged under it. No currency conversion needed — the app only supports single-currency tracking for now.

2. Expense entry (AI-assisted)

A single text input where users type expenses in plain language, e.g. "250 zomato dinner with friends".

On submit, the app calls Claude (Anthropic API) using the Expense Categorizer system prompt (provided separately — attach expense-categorizer-prompt-v2.md), passing the user's selected currency and the typed text.

The AI returns strict JSON: amount, currency, category, merchant, note, needs_review, suggested_categories.

Save the parsed result as a new expense record, tagged with the current month/year.

If needs_review is true: show the entry with a small inline prompt displaying suggested_categories as tappable chips, so the user can confirm the correct category in one tap before it's saved as final.

User can edit or delete any saved expense afterward (amount, category, merchant, note) — this should update the record and mark the month as containing edited/deleted transactions (see §5).

3. Excel/CSV import (bulk entry)

Allow users to upload a CSV/XLSX with columns: Date, Amount, Description (support reasonable header variations, but don't try to parse arbitrary raw bank statement formats in v1).

Parse the file client-side (e.g. using SheetJS/xlsx library).

For each row, run the Description text through the same categorizer AI call as manual entry.

Show a preview/review screen with all parsed rows and their AI-assigned categories before committing anything to the log — let the user fix any row before saving in bulk.

4. Expense log / history

Chronological list of all expenses, filterable by category, date range.

Searchable by merchant or note.

Expenses are stored persistently by month/year, so past months remain available indefinitely and future months can be tracked continuously.

Data model should be structured so a user could eventually have multiple independent trackers (e.g. "Personal Expenses," "Business Expenses," "Travel") — even though v1 only needs one default tracker per user. Structure the schema (e.g. a tracker_id foreign key on each expense) so this doesn't require a rebuild later.

5. Monthly insights screen (calculation + AI split)

This is the most important screen. Split the work clearly between app code and AI:

App code must calculate (never send raw numbers to the AI to compute):

total_spent for the month

Per-category totals, transaction counts, and percentages (must sum to ~100%, allow small rounding tolerance)

Per-merchant totals within categories (for identifying standout merchants)

savings block (budget - spent, savings_percent) — only if the user has set a monthly budget/salary figure; omit this entirely from what's shown/sent if no budget is set

Month-over-month percent_change_total — only when a previous month's data exists

A flag noting whether any transactions were edited/deleted this month (data_notes)

Use integer-cents/paise internally or a decimal library for all money math — avoid raw floating-point arithmetic on currency values to prevent rounding errors. Write these as testable, standalone functions (not inline in UI code), and unit test them with known inputs/outputs, including edge cases: zero expenses, one expense, zero-spend category, negative savings, small-sample months.

AI call (interpretation only):

Once the app has calculated the above, call Claude using the Monthly Insights system prompt (attach monthly-insights-prompt-v2.md), passing the pre-calculated current_month object, optional previous_month_summary, monthly_budget, and data_notes.

The AI returns interpretive fields only: month_over_month.summary, top_spending_areas (with evidence, not assumed waste), and 3 grounded tips. The AI does not calculate or alter any numeric totals — it only relays and interprets what the app already computed.

Render:

Pie chart of category_breakdown

Savings card (only shown if budget was set)

Month-over-month trend indicator (only shown if month_over_month.available is true)

Top 3 spending areas, each with its evidence line

3 tips

6. Budget/salary input (optional)

A settings field where the user can optionally enter a monthly budget/salary figure.

If never entered, the savings section of insights is fully hidden — not shown as zero.

If entered, it's used in the savings calculation described above.

7. Data & accounts

Persist all data per user account so it survives across sessions/devices.

Support export of the expense log as CSV.

Attach these two files as system prompts for the AI calls above:

expense-categorizer-prompt-v2.md — used in §2 and §3 (expense entry + import)

monthly-insights-prompt-v2.md — used in §5 (monthly insights)

Explicitly out of scope for v1 (don't build these yet):

Multi-currency conversion/combination

Multi-expense parsing from a single line of text (e.g. "200 auto, 150 lunch")

Parsing arbitrary raw bank statement formats

Multiple simultaneous trackers in the UI (schema should support it, UI doesn't need to yet)

Recurring expense auto-detection, budget alerts, voice input

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://quick-cat-ai.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/27073050-8b1e-45b3-bfd4-2166f4332cec).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
