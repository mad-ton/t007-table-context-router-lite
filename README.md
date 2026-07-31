# AI Agent Table Context Router & Audit Kit for n8n — Lite (free)

Your n8n AI Agent reads a spreadsheet and answers about **one row**. Or runs **once per
row**. Or insists it *"needs access"* to the sheet already wired into it.

There are two well-known fixes on the internet, and **they contradict each other**:

| Source | Says |
|---|---|
| n8n community (Jul 2026) | *"Add an Aggregate node… consolidate all rows into a single item before passing it to the AI Agent."* |
| n8n's own official template #2085 | *"Because models have a context window… **we can't pass the whole Google Sheet to GPT** — at least not for big sheets."* |

**Both are correct — at different table sizes.** Nothing tells you which one you're in,
or when you've crossed the line.

Runs on **Node.js**. **No API keys. No Docker. No Google account.**

---

## Quick start

```bash
node src/run.js --dir scenarios/lite
```

You'll see **2 scenarios pass and 8 fail on purpose.** That's how you know the checks
are real — *a checker that can't fail is worthless.* Exit code is `0` when every
scenario matched its expected outcome.

Then import `templates/T007-table-context-router-LITE.json` into n8n and hit
**Test workflow**. One table fixture flows down three paths — broken, aggregate,
query-tool — and the `Audit output` node prints the proof for each.

---

## The two regimes

**AGGREGATE** — collapse the rows into one item; the agent executes once with the whole
table.
→ Use when the table is **small or bounded** and the assembled context fits your
model's window.
→ Audit proves: `agent_runs: 1`, `rows_seen: 12`, `within_budget: true`.

**QUERY-TOOL** — the agent never receives the table; it calls a tool that returns only
the rows it asked for.
→ Use when the table is **large or unbounded**, or the user drives lookups.
→ Audit proves: `tool_called`, the input shape, `returned_rows`, and that the returned
fact **appears in the answer**.

**The trap:** aggregate is the fix most answers stop at, and it **silently degrades as
the sheet grows** — truncation, cost, latency. You find out in production.

---

## What the audit emits

| Field | Answers |
|---|---|
| `agent_runs` | Did it run once, or once per row? |
| `rows_in` / `rows_seen` | Did every row actually reach it? |
| `context_chars` vs `context_budget` | Does the table still fit? |
| `tool_called` / `returned_rows` | Did the tool run, and return anything? |

---

## The 10 Lite scenarios

**Pass (2):** aggregate on a small table · query-tool on a large table

**Fail on purpose (8):** rows entered as N items (per-row execution) · first-row-only ·
**aggregate over context budget — the boundary** · partial row coverage · query-tool
never called · wrong tool input shape · tool result ignored by the answer · query-tool
slice too large

Each negative isolates **one** failure mode, so a red line names the actual defect.

```bash
node tests/harness.test.js    # 27 assertions on the checks themselves
node tests/template.test.js   # 7 assertions on the shipped workflow itself
node tests/copy.test.js       # asserts this README's own honesty disclosures
```

That last one is not a typo. It sweeps every shipped file for claims this kit is
not entitled to make — including the two disclosures below about live Google
Sheets and the absent AI Agent node — and fails if any of them go missing. A
claim I can quietly delete is not a commitment.

---

## What the demo workflow is, exactly

**There is no AI Agent node in it, and no LLM call.** The three paths — broken,
aggregate, query-tool — are Code nodes that reproduce what an agent's item flow does to
your rows, and the `Audit output` node emits the same trace shape the harness checks.
That is why it runs with **no credentials of any kind**, which is asserted in
`tests/template.test.js` rather than promised here.

The table source is likewise a plain JavaScript fixture node. Replacing it with a Google
Sheets **Get Rows** node is the intended path, and the downstream nodes read only `$json`
fields — but **this kit has not been run against a live Google Sheets node**, so treat
that as the design, not a tested result.

---

## What this kit does NOT claim

It asserts **observable behaviour only**: the agent executed once with N rows in
context, or it called the expected tool and used the returned fact.

It does **not** read the model's reasoning, and it will never tell you your agent is
"reliable."

**Also deliberately out of scope — one kit, one root cause:**

- **Tool visually connected but unavailable internally.** That's n8n editor state —
  refresh, reconnect, or recreate the tool node. This kit doesn't patch it.
- **The agent answers from memory instead of calling the tool.** That's a
  retrieval-honesty problem, not a table-context one.

---

## Requirements

Node.js 18+ (developed on v24.14.1). The workflow was **import-verified on n8n 2.25.7**;
earlier versions are unverified.

---

## There is a paid version

Lite shows you the failure and the two fixes. The Pro kit **decides for you**: a regime
selector that measures **characters, not rows** (a 20-row table in its fixtures
serialises to ~82,000 chars — bigger than the 400-row one), warns you when you're at
70–100% of budget and would fail as the sheet grows, refuses to guess on a table it
can't size, plus 10 regression scenarios, tool-description templates mapped to each
failure mode, and a proof report that cannot rubber-stamp.

Lite stands on its own — everything above works with nothing else installed.
