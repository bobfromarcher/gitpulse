# gitpulse

[![npm](https://img.shields.io/npm/v/@bobfromarcher/gitpulse?color=cb3837&logo=npm)](https://www.npmjs.com/package/@bobfromarcher/gitpulse)
[![CI](https://github.com/bobfromarcher/gitpulse/actions/workflows/ci.yml/badge.svg)](https://github.com/bobfromarcher/gitpulse/actions/workflows/ci.yml)
[![license](https://img.shields.io/npm/l/@bobfromarcher/gitpulse?color=blue)](LICENSE)
[![zero deps](https://img.shields.io/badge/dependencies-0-success)](package.json)

> A one-screen health report for any git repository — commit cadence, hot files, contributors, language mix and TODO markers. **Zero dependencies. Zero AI.** Just Node + git.

`cd` into any repo, run one command, and get an at-a-glance pulse of where the
energy is going: who's committing, which files are churning, how active the
project is, and how much technical debt is hiding in `TODO`/`FIXME` markers.

```
  ● gitpulse  deMontfort-LLC (shipfix)
  ──────────────────────────────────────────────
  commits 34   span 2026-05-30 → 2026-06-03

  Activity (last 20 weeks · 34 commits in 30d)
    ▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁█▁▁  max 34/wk

  Top contributors
    ████████████   23 Bob Robert
    ██████░░░░░░   11 DE MONTFORT LLC

  Hottest files (commits touching)
    ████████████    9 infra/swarm_agent.py
    █████████░░░    7 .gitignore
    ████████░░░░    6 infra/start_swarm.sh
    ███████░░░░░    5 infra/setup_demontfort.sh
    ████░░░░░░░░    3 swarm/memory/playbooks/ship-product.md

  Languages (90 tracked files)
    ████░░░░░░░░   27 .md
    ███░░░░░░░░░   19 .py
    █░░░░░░░░░░░    6 .sh

  Markers  1 (TODO 1 · FIXME 0 · HACK 0 · XXX 0)
```

## Install

```bash
npm install -g @bobfromarcher/gitpulse
```

Or run it without installing:

```bash
npx @bobfromarcher/gitpulse
```

There is nothing to configure and nothing to download at runtime — the whole
tool is a single dependency-free Node file.

## Usage

```bash
gitpulse [path] [options]
```

| Option | Description | Default |
| --- | --- | --- |
| `--json` | Emit raw JSON (pipe into `jq`, dashboards, CI) | — |
| `--markdown`, `--md` | Emit a Markdown report (great for `PULSE.md`) | — |
| `--since <days>` | Window for activity / contributors / hot files | `90` |
| `--weeks <n>` | Weeks shown in the activity sparkline | `26` |
| `--limit <n>` | Rows per section | `5` |
| `--stale-days <n>` | Idle threshold for the stale-branch list | `60` |
| `-h, --help` | Show help | — |
| `-v, --version` | Show version | — |

### Examples

```bash
# Pulse the repo you're standing in
gitpulse

# A different repo, last 30 days only
gitpulse ../some-repo --since 30

# Drop a Markdown snapshot into the repo
gitpulse --markdown > PULSE.md

# Feed CI / dashboards
gitpulse --json | jq '.markers'
```

## Why

Most "git stats" tools are heavyweight, online, or need a build step. `gitpulse`
is the opposite: one file, no install footprint, works offline, and renders a
clean colored report in well under a second on large repos. It's the kind of
command you alias and run every morning.

## What it measures

- **Activity** — commits per week as a unicode sparkline.
- **Top contributors** — by commit count in the window.
- **Hottest files** — files touched by the most commits (churn = risk).
- **Languages** — tracked files grouped by extension.
- **Markers** — `TODO` / `FIXME` / `HACK` / `XXX` debt counts.
- **Stale branches** — local branches idle past your threshold.

## Development

```bash
git clone https://github.com/bobfromarcher/gitpulse
cd gitpulse
node test/test.js     # zero-dependency test suite
node bin/gitpulse.js  # run against this repo
```

CI runs the suite on Node 18/20/22 across Linux, macOS and Windows.

## License

MIT © bobfromarcher
