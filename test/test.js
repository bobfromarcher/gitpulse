'use strict';
// Tiny zero-dependency test runner.
const assert = require('assert');
const { sparkline, weeklyCommits, bar, parseArgs, markerCounts } = require('../bin/gitpulse.js');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('  \x1b[32m✓\x1b[0m ' + name);
  } catch (e) {
    console.error('  \x1b[31m✗\x1b[0m ' + name + '\n    ' + e.message);
    process.exitCode = 1;
  }
}

test('sparkline is empty for no data', () => {
  assert.strictEqual(sparkline([]), '');
});

test('sparkline maps max value to full block', () => {
  const s = sparkline([0, 5, 10]);
  assert.strictEqual(s.length, 3);
  assert.strictEqual(s[2], '█');
  assert.strictEqual(s[0], '▁');
});

test('weeklyCommits buckets recent timestamps into the last week', () => {
  const now = Date.now() / 1000;
  const buckets = weeklyCommits([now, now - 10, now - 100], 4);
  assert.strictEqual(buckets.length, 4);
  assert.strictEqual(buckets[3], 3); // all within this week -> last bucket
});

test('weeklyCommits drops timestamps older than the window', () => {
  const now = Date.now() / 1000;
  const old = now - 10 * 7 * 24 * 3600; // 10 weeks ago
  const buckets = weeklyCommits([old], 4);
  assert.strictEqual(buckets.reduce((a, b) => a + b, 0), 0);
});

test('bar produces fixed width', () => {
  const b = bar(0.5, 10);
  assert.strictEqual(b.length, 10);
  assert.strictEqual((b.match(/█/g) || []).length, 5);
});

test('parseArgs defaults are sane', () => {
  const o = parseArgs([]);
  assert.strictEqual(o.since, 90);
  assert.strictEqual(o.weeks, 26);
  assert.strictEqual(o.format, 'terminal');
});

test('parseArgs reads flags and path', () => {
  const o = parseArgs(['../x', '--json', '--since', '30', '--limit', '3']);
  assert.strictEqual(o.format, 'json');
  assert.strictEqual(o.since, 30);
  assert.strictEqual(o.limit, 3);
  assert.ok(o.cwd.endsWith('x'));
});

test('parseArgs handles --md alias', () => {
  assert.strictEqual(parseArgs(['--md']).format, 'markdown');
});

test('markerCounts returns object shape on this repo', () => {
  const m = markerCounts(process.cwd());
  assert.ok('TODO' in m && 'FIXME' in m && 'HACK' in m && 'XXX' in m);
});

console.log(`\n  ${passed} passed\n`);
