#!/usr/bin/env node
'use strict';
/*
 * gitpulse — a one-screen health report for any git repository.
 * Zero dependencies. Zero AI. Pure Node + git.
 */
const { execFileSync } = require('child_process');
const path = require('path');

// ---------- tiny ANSI helpers (no deps) ----------
const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const C = (code) => (s) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : String(s));
const bold = C('1'), dim = C('2'), red = C('31'), green = C('32');
const yellow = C('33'), blue = C('34'), magenta = C('35'), cyan = C('36');

const SPARK = '▁▂▃▄▅▆▇█';
function sparkline(values) {
  if (!values.length) return '';
  const max = Math.max(...values, 1);
  return values
    .map((v) => SPARK[Math.min(SPARK.length - 1, Math.round((v / max) * (SPARK.length - 1)))])
    .join('');
}

function git(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).trim();
}

function isRepo(cwd) {
  try {
    git(['rev-parse', '--is-inside-work-tree'], cwd);
    return true;
  } catch {
    return false;
  }
}

// ---------- data collectors ----------
function commitTimestamps(cwd, sinceDays) {
  const out = git(['log', `--since=${sinceDays}.days.ago`, '--pretty=%ct'], cwd);
  return out ? out.split('\n').map(Number) : [];
}

function weeklyCommits(timestamps, weeks) {
  const now = Date.now() / 1000;
  const buckets = new Array(weeks).fill(0);
  const weekSec = 7 * 24 * 3600;
  for (const t of timestamps) {
    const ageWeeks = Math.floor((now - t) / weekSec);
    if (ageWeeks >= 0 && ageWeeks < weeks) buckets[weeks - 1 - ageWeeks]++;
  }
  return buckets;
}

function topContributors(cwd, sinceDays, limit) {
  const out = git(['log', `--since=${sinceDays}.days.ago`, '--pretty=%an'], cwd);
  const counts = {};
  for (const name of out ? out.split('\n') : []) counts[name] = (counts[name] || 0) + 1;
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit);
}

function hottestFiles(cwd, sinceDays, limit) {
  // count how many commits touched each file
  const out = git(['log', `--since=${sinceDays}.days.ago`, '--name-only', '--pretty=format:'], cwd);
  const counts = {};
  for (const f of out.split('\n')) {
    const file = f.trim();
    if (file) counts[file] = (counts[file] || 0) + 1;
  }
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit);
}

function languageBreakdown(cwd, limit) {
  const files = git(['ls-files'], cwd).split('\n').filter(Boolean);
  const counts = {};
  for (const f of files) {
    const ext = path.extname(f).toLowerCase() || '(none)';
    counts[ext] = (counts[ext] || 0) + 1;
  }
  const total = files.length || 1;
  return {
    total,
    top: Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit),
  };
}

function markerCounts(cwd) {
  // grep tracked files for TODO/FIXME/HACK/XXX
  let out = '';
  try {
    out = git(['grep', '-EIn', 'TODO|FIXME|HACK|XXX'], cwd);
  } catch {
    out = ''; // git grep exits 1 when no matches
  }
  const counts = { TODO: 0, FIXME: 0, HACK: 0, XXX: 0 };
  for (const line of out ? out.split('\n') : []) {
    for (const k of Object.keys(counts)) if (line.includes(k)) counts[k]++;
  }
  return counts;
}

function staleBranches(cwd, days) {
  let out = '';
  try {
    out = git(
      ['for-each-ref', '--sort=committerdate', 'refs/heads',
        '--format=%(refname:short)|%(committerdate:unix)'],
      cwd
    );
  } catch {
    return [];
  }
  const now = Date.now() / 1000;
  const cutoff = days * 24 * 3600;
  return out
    .split('\n')
    .filter(Boolean)
    .map((l) => l.split('|'))
    .filter(([, ts]) => now - Number(ts) > cutoff)
    .map(([name, ts]) => [name, Math.floor((now - Number(ts)) / 86400)]);
}

function repoMeta(cwd) {
  const name = path.basename(git(['rev-parse', '--show-toplevel'], cwd));
  let branch = 'HEAD';
  try { branch = git(['rev-parse', '--abbrev-ref', 'HEAD'], cwd); } catch {}
  const totalCommits = Number(git(['rev-list', '--count', 'HEAD'], cwd) || '0');
  let first = '', last = '';
  try {
    first = git(['log', '--reverse', '--pretty=%ad', '--date=short'], cwd).split('\n')[0] || '';
    last = git(['log', '-1', '--pretty=%ad', '--date=short'], cwd);
  } catch {}
  return { name, branch, totalCommits, first, last };
}

function collect(cwd, opts) {
  const ts = commitTimestamps(cwd, opts.since);
  return {
    meta: repoMeta(cwd),
    activity: weeklyCommits(commitTimestamps(cwd, opts.weeks * 7), opts.weeks),
    commitsInWindow: ts.length,
    contributors: topContributors(cwd, opts.since, opts.limit),
    hottest: hottestFiles(cwd, opts.since, opts.limit),
    languages: languageBreakdown(cwd, opts.limit),
    markers: markerCounts(cwd),
    stale: staleBranches(cwd, opts.staleDays),
    window: opts.since,
    weeks: opts.weeks,
  };
}

// ---------- renderers ----------
function bar(frac, width = 16) {
  const filled = Math.round(frac * width);
  return '█'.repeat(filled) + '░'.repeat(width - filled);
}

function renderTerminal(d) {
  const L = [];
  L.push('');
  L.push(`  ${bold(cyan('● gitpulse'))}  ${bold(d.meta.name)} ${dim('(' + d.meta.branch + ')')}`);
  L.push(`  ${dim('─'.repeat(46))}`);
  L.push(
    `  ${dim('commits')} ${bold(d.meta.totalCommits)}   ${dim('span')} ${d.meta.first} ${dim('→')} ${d.meta.last}`
  );
  L.push('');
  L.push(`  ${bold('Activity')} ${dim(`(last ${d.weeks} weeks · ${d.commitsInWindow} commits in ${d.window}d)`)}`);
  L.push(`    ${green(sparkline(d.activity))}  ${dim('max ' + Math.max(...d.activity, 0) + '/wk')}`);
  L.push('');
  if (d.contributors.length) {
    L.push(`  ${bold('Top contributors')}`);
    const max = d.contributors[0][1] || 1;
    for (const [name, n] of d.contributors)
      L.push(`    ${blue(bar(n / max, 12))} ${String(n).padStart(4)} ${name}`);
    L.push('');
  }
  if (d.hottest.length) {
    L.push(`  ${bold('Hottest files')} ${dim('(commits touching)')}`);
    const max = d.hottest[0][1] || 1;
    for (const [f, n] of d.hottest)
      L.push(`    ${yellow(bar(n / max, 12))} ${String(n).padStart(4)} ${f}`);
    L.push('');
  }
  L.push(`  ${bold('Languages')} ${dim('(' + d.languages.total + ' tracked files)')}`);
  for (const [ext, n] of d.languages.top)
    L.push(`    ${magenta(bar(n / d.languages.total, 12))} ${String(n).padStart(4)} ${ext}`);
  L.push('');
  const m = d.markers;
  const mt = m.TODO + m.FIXME + m.HACK + m.XXX;
  L.push(
    `  ${bold('Markers')}  ${mt === 0 ? green('none 🎉') : `${red(mt)} ${dim(`(TODO ${m.TODO} · FIXME ${m.FIXME} · HACK ${m.HACK} · XXX ${m.XXX})`)}`}`
  );
  if (d.stale.length) {
    L.push('');
    L.push(`  ${bold('Stale branches')}`);
    for (const [name, days] of d.stale.slice(0, 5))
      L.push(`    ${red('•')} ${name} ${dim(days + 'd idle')}`);
  }
  L.push('');
  return L.join('\n');
}

function renderMarkdown(d) {
  const L = [];
  L.push(`# gitpulse — ${d.meta.name}`);
  L.push('');
  L.push(`- **Branch:** ${d.meta.branch}`);
  L.push(`- **Total commits:** ${d.meta.totalCommits}`);
  L.push(`- **Span:** ${d.meta.first} → ${d.meta.last}`);
  L.push(`- **Activity (last ${d.weeks}w):** \`${sparkline(d.activity)}\``);
  L.push('');
  L.push('## Top contributors');
  L.push('');
  L.push('| Author | Commits |');
  L.push('| --- | ---: |');
  for (const [n, c] of d.contributors) L.push(`| ${n} | ${c} |`);
  L.push('');
  L.push('## Hottest files');
  L.push('');
  L.push('| File | Touches |');
  L.push('| --- | ---: |');
  for (const [f, c] of d.hottest) L.push(`| \`${f}\` | ${c} |`);
  L.push('');
  const m = d.markers;
  L.push(`## Markers`);
  L.push('');
  L.push(`TODO ${m.TODO} · FIXME ${m.FIXME} · HACK ${m.HACK} · XXX ${m.XXX}`);
  L.push('');
  return L.join('\n');
}

// ---------- CLI ----------
function parseArgs(argv) {
  const opts = {
    cwd: process.cwd(),
    since: 90,
    weeks: 26,
    limit: 5,
    staleDays: 60,
    format: 'terminal',
  };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') opts.format = 'json';
    else if (a === '--markdown' || a === '--md') opts.format = 'markdown';
    else if (a === '--since') opts.since = Number(argv[++i]);
    else if (a === '--weeks') opts.weeks = Number(argv[++i]);
    else if (a === '--limit') opts.limit = Number(argv[++i]);
    else if (a === '--stale-days') opts.staleDays = Number(argv[++i]);
    else if (a === '-h' || a === '--help') opts.help = true;
    else if (a === '-v' || a === '--version') opts.version = true;
    else rest.push(a);
  }
  if (rest[0]) opts.cwd = path.resolve(rest[0]);
  return opts;
}

const HELP = `
gitpulse — a one-screen health report for any git repository.

Usage:
  gitpulse [path] [options]

Options:
  --json            Output raw JSON
  --markdown, --md  Output a Markdown report
  --since <days>    Window for activity/contributors/files (default 90)
  --weeks <n>       Weeks in the activity sparkline (default 26)
  --limit <n>       Rows per section (default 5)
  --stale-days <n>  Branch idle threshold (default 60)
  -h, --help        Show this help
  -v, --version     Show version

Examples:
  gitpulse
  gitpulse ../some-repo --since 30
  gitpulse --markdown > PULSE.md
`;

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) { process.stdout.write(HELP); return; }
  if (opts.version) {
    process.stdout.write(require('../package.json').version + '\n');
    return;
  }
  if (!isRepo(opts.cwd)) {
    process.stderr.write(red(`gitpulse: not a git repository: ${opts.cwd}\n`));
    process.exit(1);
  }
  const data = collect(opts.cwd, opts);
  if (opts.format === 'json') process.stdout.write(JSON.stringify(data, null, 2) + '\n');
  else if (opts.format === 'markdown') process.stdout.write(renderMarkdown(data) + '\n');
  else process.stdout.write(renderTerminal(data) + '\n');
}

if (require.main === module) main();

module.exports = {
  sparkline, weeklyCommits, bar, parseArgs, languageBreakdown, markerCounts,
};
