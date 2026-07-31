'use strict';

/**
 * Forbidden-claim sweep across EVERY shipped text surface.
 *
 * This exists because the release review found two unproven claims that had
 * already been "fixed": the live-Google-Sheets adapter claim was rewritten in
 * README.md but survived verbatim inside the workflow JSON's Sample Table code
 * node — which ships in both zips — and the prompt-wording docs claimed clauses
 * "prevent" regressions the harness never executed through a model.
 *
 * Fixing a claim where you happen to remember it is not fixing the claim. The
 * non-claims live in CLAIMS_INVENTORY.md section E; this test enforces them
 * across every file a buyer can read, so the sweep is mechanical instead of
 * remembered.
 *
 * Patterns target ASSERTIVE phrasing only — the docs are expected to discuss
 * these limits explicitly, and saying "we do NOT claim X" must stay legal.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

let passed = 0;
function t(name, fn) {
  try { fn(); console.log(`  PASS  ${name}`); passed++; }
  catch (e) { console.log(`  FAIL  ${name}\n        ${e.message}`); process.exitCode = 1; }
}

// Every buyer-readable surface. Missing files are skipped, so the same test runs
// inside the Lite package (which ships no docs/) and the Pro package alike.
const SURFACES = [
  'README.md',
  'packaging/README-LITE.md',
  'LISTING_GUMROAD.md',
  'LITE_SUBMISSION.md',
  'docs/PRO.md',
  'docs/TOOL_DESCRIPTIONS.md',
  'templates/T007-table-context-router-LITE.json',
].filter((f) => fs.existsSync(path.join(ROOT, f)));

// id, pattern, why it is forbidden (maps to CLAIMS_INVENTORY.md section E)
const FORBIDDEN = [
  ['E2', /rest of the workflow is unchanged/i,
    'live Google Sheets swap stated as a tested result (never executed)'],
  ['E2', /nothing else changes/i,
    'live Google Sheets swap stated as a tested result (never executed)'],
  ['E3', /wordings that cause failures/i,
    'causation claim; prompt wording is never executed through an LLM'],
  ['E3', /clauses that prevent/i,
    'causation claim; prompt wording is never executed through an LLM'],
  ['E3', /prevents a specific failure/i,
    'causation claim; prompt wording is never executed through an LLM'],
  ['E5', /exactly[- ]once/i,
    'durability language that belongs to a different product'],
  ['E1', /your agent is reliable|makes your agent reliable/i,
    'reliability claim about the model; kit asserts observable behaviour only'],
];

console.log('\nforbidden-claim sweep across shipped surfaces');
console.log(`  (scanning ${SURFACES.length} files)`);

for (const [id, re, why] of FORBIDDEN) {
  t(`${id}: no surface contains ${re}`, () => {
    const hits = [];
    for (const f of SURFACES) {
      const text = fs.readFileSync(path.join(ROOT, f), 'utf8');
      for (const line of text.split('\n')) {
        if (re.test(line)) hits.push(`${f}: ${line.trim().slice(0, 120)}`);
      }
    }
    assert.strictEqual(hits.length, 0,
      `forbidden claim (${why}):\n        ` + hits.join('\n        '));
  });
}

// The live-Sheets and no-LLM limits must be stated, not merely not-violated.
// Silence about a limit is how the first version shipped it as a fact.
console.log('\nrequired disclosures are present, not merely absent violations');
// Markdown hard-wraps, so a required phrase can straddle a newline. Match on
// whitespace-normalised text — the first version of this test failed on its own
// line break rather than on missing content.
const flat = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\s+/g, ' ');

t('README states the live Google Sheets path is untested', () => {
  assert.ok(/not been run against a live Google Sheets node|have not run this kit against a live Google Sheets node/i
    .test(flat('README.md')),
    'README must say the live Google Sheets node was never tested');
});
t('README states there is no AI Agent node / no LLM call', () => {
  const r = flat('README.md');
  assert.ok(/no AI Agent node/i.test(r) && /no LLM call/i.test(r),
    'README must state the demo workflow contains no AI Agent node and makes no LLM call');
});
t('Lite README carries the same two disclosures', () => {
  if (!fs.existsSync(path.join(ROOT, 'packaging/README-LITE.md'))) return;
  const r = flat('packaging/README-LITE.md');
  assert.ok(/not been run against a live Google Sheets node/i.test(r),
    'Lite README must say the live Google Sheets node was never tested');
  assert.ok(/no AI Agent node/i.test(r) && /no LLM call/i.test(r),
    'Lite README must state there is no AI Agent node and no LLM call');
});

console.log(`\n${passed} assertions passed`);
if (process.exitCode) console.log('SOME TESTS FAILED');
else console.log('ALL TESTS PASSED');
