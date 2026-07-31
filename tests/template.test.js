'use strict';

/**
 * Integrity tests for the SHIPPED n8n workflow.
 *
 * These exist because an n8n import round-trip proves the JSON parses and the
 * nodes load — it does NOT prove the workflow is usable. The kit shipped for a
 * day with all six sticky notes containing the two characters `\` and `n`
 * instead of newlines: valid JSON, clean import, and every note rendering as one
 * unreadable line. The instrument was narrower than the claim attached to it.
 *
 * So each test here asserts a property a buyer would actually notice, and two of
 * them assert marketing claims directly:
 *   - "No API keys. No Docker. No Google account."  -> no node carries credentials
 *   - "sticky-note guidance inline"                 -> the guidance is readable
 */

const assert = require('assert');
const path = require('path');
const wf = require(path.join(__dirname, '..', 'templates', 'T007-table-context-router-LITE.json'));

let passed = 0;
function t(name, fn) {
  try { fn(); console.log(`  PASS  ${name}`); passed++; }
  catch (e) { console.log(`  FAIL  ${name}\n        ${e.message}`); process.exitCode = 1; }
}

const stickies = wf.nodes.filter((n) => n.type.includes('stickyNote'));

console.log('\nshipped workflow shape');
t('has a top-level id (n8n import rejects the file without one)', () => {
  assert.ok(wf.id, 'workflow.id missing — this broke import on 2026-07-29');
});
t('node / sticky / connection counts match the documented shape', () => {
  assert.strictEqual(wf.nodes.length, 14, 'node count');
  assert.strictEqual(stickies.length, 6, 'sticky note count');
  assert.strictEqual(Object.keys(wf.connections).length, 7, 'connection sources');
});

console.log('\nsticky-note guidance is READABLE, not merely present');
t('no sticky note contains a literal backslash-n', () => {
  for (const n of stickies) {
    const lit = (String(n.parameters.content).match(/\\n/g) || []).length;
    assert.strictEqual(lit, 0, `${n.name} has ${lit} literal \\n sequences`);
  }
});
t('every sticky note breaks across multiple real lines', () => {
  for (const n of stickies) {
    const real = (String(n.parameters.content).match(/\n/g) || []).length;
    assert.ok(real >= 2, `${n.name} has only ${real} real newlines — renders as one line`);
  }
});
t('every sticky note has content', () => {
  for (const n of stickies) {
    assert.ok(String(n.parameters.content || '').trim().length > 40,
      `${n.name} is empty or near-empty`);
  }
});

console.log('\ncredential-free claim');
t('no node carries credentials — the kit runs with none', () => {
  for (const n of wf.nodes) {
    assert.ok(!n.credentials || Object.keys(n.credentials).length === 0,
      `${n.name} requires credentials: ${JSON.stringify(n.credentials)}`);
  }
});
t('no node type requires an external service account', () => {
  const external = /googleSheets|openAi|anthropic|airtable|notion|slack|postgres|mySql/i;
  for (const n of wf.nodes) {
    assert.ok(!external.test(n.type), `${n.name} uses external node type ${n.type}`);
  }
});

console.log(`\n${passed} assertions passed`);
if (process.exitCode) console.log('SOME TESTS FAILED');
else console.log('ALL TESTS PASSED');
