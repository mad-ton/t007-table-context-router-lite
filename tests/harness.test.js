'use strict';

/**
 * Unit tests for the T007 assertion engine.
 *
 * The scenario pack proves the checks fire on realistic traces. These prove the
 * checks are correct at their BOUNDARIES and cannot pass vacuously — a check
 * that silently returns "ok" on missing data would turn every incomplete trace
 * into a clean bill of health.
 */

const assert = require('assert');
const {
  checkSingleExecution, checkRowCoverage, checkRegimeFit, checkToolChain,
  auditTrace, DEFAULT_CONTEXT_BUDGET,
} = require('../src/assertions');

let passed = 0;
function t(name, fn) {
  try { fn(); console.log(`  PASS  ${name}`); passed++; }
  catch (e) { console.log(`  FAIL  ${name}\n        ${e.message}`); process.exitCode = 1; }
}

console.log('\nagent_runs');
t('passes on exactly one execution', () => {
  assert.strictEqual(checkSingleExecution({ agent: { executions: 1 } }).pass, true);
});
t('fails on multiple executions (per-row run)', () => {
  assert.strictEqual(checkSingleExecution({ agent: { executions: 12 } }).pass, false);
});
t('fails on ZERO executions — the agent never ran', () => {
  assert.strictEqual(checkSingleExecution({ agent: { executions: 0 } }).pass, false);
});
t('fails (not passes) when the field is missing', () => {
  assert.strictEqual(checkSingleExecution({}).pass, false);
});

console.log('\nrow_coverage');
t('passes when every row reached the agent', () => {
  assert.strictEqual(checkRowCoverage({ table: { rows: 9 }, rows_seen: 9 }).pass, true);
});
t('fails on the first-row-only symptom', () => {
  const r = checkRowCoverage({ table: { rows: 9 }, rows_seen: 1 });
  assert.strictEqual(r.pass, false);
  assert.ok(/first-row-only/.test(r.detail));
});
t('fails on partial coverage', () => {
  assert.strictEqual(checkRowCoverage({ table: { rows: 120 }, rows_seen: 40 }).pass, false);
});
t('fails (not passes) when fields are missing', () => {
  assert.strictEqual(checkRowCoverage({}).pass, false);
});
t('single-row table seeing its one row is NOT a first-row failure', () => {
  assert.strictEqual(checkRowCoverage({ table: { rows: 1 }, rows_seen: 1 }).pass, true);
});

console.log('\nregime_fit — the wedge');
t('aggregate within budget passes', () => {
  assert.strictEqual(
    checkRegimeFit({ regime: 'aggregate', agent: { context_chars: 100 } }, 1000).pass, true);
});
t('aggregate over budget FAILS — this is the boundary', () => {
  const r = checkRegimeFit({ regime: 'aggregate', agent: { context_chars: 5000 } }, 1000);
  assert.strictEqual(r.pass, false);
  assert.ok(/regime boundary/i.test(r.detail));
});
t('EXACTLY at budget passes (boundary is inclusive)', () => {
  assert.strictEqual(
    checkRegimeFit({ regime: 'aggregate', agent: { context_chars: 1000 } }, 1000).pass, true);
});
t('one char over budget fails (boundary is real, not approximate)', () => {
  assert.strictEqual(
    checkRegimeFit({ regime: 'aggregate', agent: { context_chars: 1001 } }, 1000).pass, false);
});
t('query-tool over budget also fails — slice too wide', () => {
  assert.strictEqual(
    checkRegimeFit({ regime: 'query_tool', agent: { context_chars: 5000 } }, 1000).pass, false);
});
t('unknown regime fails rather than defaulting to one', () => {
  assert.strictEqual(
    checkRegimeFit({ regime: 'magic', agent: { context_chars: 10 } }, 1000).pass, false);
});
t('missing context_chars fails (not passes) — cannot assert fit on absent data', () => {
  assert.strictEqual(checkRegimeFit({ regime: 'aggregate', agent: {} }, 1000).pass, false);
});
t('a default budget exists so an omitted budget is still checked', () => {
  assert.strictEqual(typeof DEFAULT_CONTEXT_BUDGET, 'number');
  assert.ok(DEFAULT_CONTEXT_BUDGET > 0);
});

console.log('\ntool_chain');
const goodTool = {
  regime: 'query_tool',
  tool: { called: true, input_shape: { column: 'status' },
          expected_input_shape: { column: 'status' }, returned_rows: 2,
          sentinel: 'INV-1' },
  answer: 'INV-1 is overdue',
};
t('full chain passes: called + returned + used', () => {
  assert.strictEqual(checkToolChain(goodTool).pass, true);
});
t('not applicable in aggregate regime', () => {
  assert.strictEqual(checkToolChain({ regime: 'aggregate' }).pass, true);
});
t('fails when the tool was never called', () => {
  assert.strictEqual(
    checkToolChain({ ...goodTool, tool: { ...goodTool.tool, called: false } }).pass, false);
});
t('fails on mismatched input shape', () => {
  assert.strictEqual(checkToolChain({
    ...goodTool,
    tool: { ...goodTool.tool, input_shape: { col: 'status' } },
  }).pass, false);
});
t('fails when zero rows came back', () => {
  assert.strictEqual(checkToolChain({
    ...goodTool, tool: { ...goodTool.tool, returned_rows: 0 },
  }).pass, false);
});
t('fails when the returned fact is ignored by the answer', () => {
  assert.strictEqual(
    checkToolChain({ ...goodTool, answer: 'some invoices are overdue' }).pass, false);
});
t('a called tool with NO sentinel declared still passes (sentinel optional)', () => {
  const noSentinel = { regime: 'query_tool',
    tool: { called: true, returned_rows: 1 }, answer: 'x' };
  assert.strictEqual(checkToolChain(noSentinel).pass, true);
});

console.log('\nauditTrace');
t('a fully healthy aggregate trace passes every check', () => {
  const r = auditTrace({ regime: 'aggregate', table: { rows: 3 }, rows_seen: 3,
                         agent: { executions: 1, context_chars: 50 },
                         context_budget: 1000 });
  assert.strictEqual(r.passed, true);
});
t('an empty trace FAILS rather than passing vacuously', () => {
  assert.strictEqual(auditTrace({}).passed, false);
});
t('scenario-level context_budget overrides the default', () => {
  const over = auditTrace({ regime: 'aggregate', table: { rows: 1 }, rows_seen: 1,
                            agent: { executions: 1, context_chars: 500 },
                            context_budget: 100 });
  assert.strictEqual(over.passed, false);
});

console.log(`\n${passed} assertions passed`);
if (process.exitCode) console.log('SOME TESTS FAILED');
else console.log('ALL TESTS PASSED');
