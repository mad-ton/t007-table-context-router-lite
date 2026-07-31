#!/usr/bin/env node
'use strict';

/**
 * T007 runner — audits n8n table-to-agent execution traces.
 *
 *   node src/run.js --dir scenarios/lite
 *
 * Each scenario declares `expect: "pass" | "fail"`. The run succeeds only when
 * every scenario matched its EXPECTED outcome — so the negative scenarios must
 * actually fail. A checker that cannot fail proves nothing, which is why the
 * Lite pack ships negatives deliberately.
 */

const fs = require('fs');
const path = require('path');
const { auditTrace } = require('./assertions');

function parseArgs(argv) {
  const args = { dir: 'scenarios/lite', json: false };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--dir') args.dir = argv[++i];
    else if (argv[i] === '--json') args.json = true;
  }
  return args;
}

function loadScenarios(dir) {
  const abs = path.resolve(dir);
  if (!fs.existsSync(abs)) {
    console.error(`scenario directory not found: ${abs}`);
    process.exit(2);
  }
  const files = fs.readdirSync(abs).filter((f) => f.endsWith('.json')).sort();
  if (files.length === 0) {
    // An empty run must never look like a pass — zero scenarios is a broken
    // setup, not a clean bill of health.
    console.error(`no scenarios found in ${abs} — nothing was checked`);
    process.exit(2);
  }
  return files.map((f) => ({
    file: f,
    trace: JSON.parse(fs.readFileSync(path.join(abs, f), 'utf8')),
  }));
}

function main() {
  const args = parseArgs(process.argv);
  const scenarios = loadScenarios(args.dir);

  const report = [];
  let matched = 0;

  for (const { file, trace } of scenarios) {
    const expect = trace.expect === 'fail' ? 'fail' : 'pass';
    const audit = auditTrace(trace);
    const actual = audit.passed ? 'pass' : 'fail';
    const asExpected = actual === expect;
    if (asExpected) matched++;

    report.push({ file, name: audit.name, regime: audit.regime, expect, actual,
                  asExpected, results: audit.results });

    if (!args.json) {
      const tag = asExpected ? 'OK  ' : 'BAD ';
      const arrow = expect === 'fail' ? '(expected to fail)' : '';
      console.log(`${tag} ${file.padEnd(34)} ${actual.toUpperCase().padEnd(5)} ${arrow}`);
      for (const r of audit.results) {
        if (!r.pass) console.log(`       └─ ${r.check}: ${r.detail}`);
      }
      if (!asExpected) {
        console.log(`       !! expected ${expect}, got ${actual}`);
      }
    }
  }

  const allMatched = matched === scenarios.length;

  if (args.json) {
    console.log(JSON.stringify(
      { total: scenarios.length, matched, all_matched: allMatched, report }, null, 2));
  } else {
    console.log('');
    console.log(`${matched}/${scenarios.length} scenarios matched their expected outcome`);
    console.log(allMatched
      ? 'PASS — every check behaved as specified (including the ones designed to fail)'
      : 'FAIL — at least one scenario did not behave as specified');
  }

  process.exit(allMatched ? 0 : 1);
}

main();
