'use strict';

/**
 * T007 — table-to-agent context assertions.
 *
 * Every check here asserts an OBSERVABLE property of an n8n execution trace.
 * None of them inspect, or claim to inspect, the model's reasoning. That line is
 * the product's credibility and it is enforced in code, not in copy.
 *
 * The load-bearing check is REGIME FIT (checkRegimeFit). The two public answers
 * to this problem contradict each other —
 *   community: "aggregate all rows into one item"
 *   n8n official template #2085: "we can't pass the whole Google Sheet to GPT,
 *                                 at least not for big sheets"
 * — and both are correct at different table sizes. Nothing tells a builder which
 * regime they are in. That boundary is what this kit owns.
 */

const REGIMES = ['aggregate', 'query_tool'];

/** Default context budget in characters. Deliberately conservative and
 *  overridable per scenario: the point is that a budget EXISTS and is checked,
 *  not that this particular number is universal. */
const DEFAULT_CONTEXT_BUDGET = 12000;

function ok(check, detail, observed) {
  return { check, pass: true, detail, observed };
}
function fail(check, detail, observed) {
  return { check, pass: false, detail, observed };
}

/**
 * The agent must execute exactly ONCE for a single logical question.
 * N executions means the rows arrived as N items — the defect this kit exists for.
 */
function checkSingleExecution(trace) {
  const runs = trace?.agent?.executions;
  if (typeof runs !== 'number') {
    return fail('agent_runs', 'trace has no agent.executions — cannot assert', runs);
  }
  if (runs === 1) {
    return ok('agent_runs', 'agent executed exactly once', runs);
  }
  return fail(
    'agent_runs',
    `agent executed ${runs} times — rows arrived as ${runs} separate items, so the ` +
    `agent saw a slice per run instead of the table`,
    runs
  );
}

/**
 * Every row that entered the workflow must reach the agent's context.
 * "It ran once" is not the same claim as "it saw everything".
 */
function checkRowCoverage(trace) {
  const total = trace?.table?.rows;
  const seen = trace?.rows_seen;
  if (typeof total !== 'number' || typeof seen !== 'number') {
    return fail('row_coverage', 'trace missing table.rows or rows_seen', { total, seen });
  }
  if (seen === total) {
    return ok('row_coverage', `all ${total} rows reached the agent`, { total, seen });
  }
  if (seen === 1 && total > 1) {
    return fail(
      'row_coverage',
      `agent saw 1 of ${total} rows — the classic first-row-only symptom`,
      { total, seen }
    );
  }
  return fail(
    'row_coverage',
    `agent saw ${seen} of ${total} rows — ${total - seen} missing`,
    { total, seen }
  );
}

/**
 * REGIME FIT — the wedge.
 *
 * Aggregation is correct only while the assembled context fits the budget.
 * Past that line it silently degrades (truncation, cost, latency) and the
 * query-tool regime is the correct architecture. A kit that only says
 * "add an Aggregate node" sells a fix that fails as the sheet grows.
 */
function checkRegimeFit(trace, budget = DEFAULT_CONTEXT_BUDGET) {
  const regime = trace?.regime;
  const chars = trace?.agent?.context_chars;

  if (!REGIMES.includes(regime)) {
    return fail('regime_fit', `unknown regime ${JSON.stringify(regime)}`, regime);
  }
  if (typeof chars !== 'number') {
    return fail('regime_fit', 'trace has no agent.context_chars — cannot assert fit', chars);
  }

  const fits = chars <= budget;

  if (regime === 'aggregate') {
    return fits
      ? ok('regime_fit',
           `aggregate is appropriate: ${chars} chars within budget ${budget}`,
           { regime, chars, budget })
      : fail('regime_fit',
             `AGGREGATE CHOSEN BUT CONTEXT EXCEEDS BUDGET (${chars} > ${budget}). ` +
             `This is the regime boundary: the table is too large to pass whole. ` +
             `Switch to the query-tool regime.`,
             { regime, chars, budget });
  }

  // query_tool: passing a small slice is always safe; the failure mode is
  // choosing query-tool and STILL shipping an over-budget context.
  return fits
    ? ok('regime_fit',
         `query-tool slice within budget: ${chars} chars <= ${budget}`,
         { regime, chars, budget })
    : fail('regime_fit',
           `query-tool regime still exceeded budget (${chars} > ${budget}) — the ` +
           `tool returned too much; narrow the slice`,
           { regime, chars, budget });
}

/**
 * Query-tool regime only: the tool must actually have been called, with a
 * well-formed input, and the returned fact must appear in the answer.
 *
 * The three-part chain is deliberate (same shape as T005's retrieval-honesty
 * check): called + returned + used. Any one missing and the agent may be
 * answering from something other than your table.
 */
function checkToolChain(trace) {
  if (trace?.regime !== 'query_tool') {
    return ok('tool_chain', 'not applicable in aggregate regime', null);
  }
  const tool = trace?.tool || {};

  if (!tool.called) {
    return fail('tool_chain',
      'query-tool regime but no tool call observed — the agent answered without ' +
      'querying the table', tool);
  }
  const shape = tool.input_shape;
  const expected = tool.expected_input_shape;
  if (expected && JSON.stringify(shape) !== JSON.stringify(expected)) {
    return fail('tool_chain',
      `tool called with wrong input shape: got ${JSON.stringify(shape)}, ` +
      `expected ${JSON.stringify(expected)}`, { shape, expected });
  }
  if (!(tool.returned_rows > 0)) {
    return fail('tool_chain',
      `tool returned ${tool.returned_rows} rows — nothing came back to reason over`,
      tool);
  }
  if (tool.sentinel) {
    const answer = String(trace.answer || '');
    if (!answer.includes(tool.sentinel)) {
      return fail('tool_chain',
        `tool returned the row containing "${tool.sentinel}" but the answer does ` +
        `not use it — the call happened and the result was ignored`,
        { sentinel: tool.sentinel, answer: answer.slice(0, 120) });
    }
  }
  return ok('tool_chain',
    `tool called, returned ${tool.returned_rows} row(s), and the returned fact ` +
    `appears in the answer`, tool);
}

/** Run every applicable check against one trace. */
function auditTrace(trace, opts = {}) {
  const budget = opts.budget ?? trace?.context_budget ?? DEFAULT_CONTEXT_BUDGET;
  const results = [
    checkSingleExecution(trace),
    checkRowCoverage(trace),
    checkRegimeFit(trace, budget),
    checkToolChain(trace),
  ];
  return {
    name: trace?.name || '(unnamed)',
    regime: trace?.regime,
    results,
    passed: results.every((r) => r.pass),
  };
}

module.exports = {
  REGIMES,
  DEFAULT_CONTEXT_BUDGET,
  checkSingleExecution,
  checkRowCoverage,
  checkRegimeFit,
  checkToolChain,
  auditTrace,
};
