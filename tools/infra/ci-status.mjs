// T18 G9 judge, written by T1. Reads GitHub Actions for a pushed commit through the public API (no token needed).
//   node tools/infra/ci-status.mjs HEAD [--require-gametests]
//   node tools/infra/ci-status.mjs --control        planted faults on canned API answers
// A check run must be completed with a green conclusion; --require-gametests also needs the workflow's GameTest step to
// have run and succeeded (read from the run's job steps). A commit that was never pushed has no check runs: not OK.
import { execFileSync } from 'node:child_process';
import { reportControl } from './lib.mjs';

const REPO = 'livingtable-ctrl/bibliocraft-legacy-1.20.1';
const GREEN = new Set(['success', 'skipped', 'neutral']);

// checkRuns: the `check_runs` array; jobs: the `jobs` arrays of the runs (each with `steps`)
export function judge(checkRuns, jobs, requireGametests) {
  const p = [];
  if (!checkRuns.length) p.push('no check runs for this commit (not pushed, or Actions did not start)');
  else if (!checkRuns.some((c) => c.conclusion === 'success')) p.push('no check run concluded success (all skipped or neutral)');
  for (const c of checkRuns) {
    if (c.status !== 'completed') p.push(`check ${c.name} is ${c.status}`);
    else if (!GREEN.has(c.conclusion)) p.push(`check ${c.name} concluded ${c.conclusion}`);
  }
  if (requireGametests) {
    const steps = jobs.flatMap((j) => j.steps || []).filter((s) => /gametest/i.test(s.name) && !/check the gametest result/i.test(s.name));
    const result = jobs.flatMap((j) => j.steps || []).filter((s) => /check the gametest result/i.test(s.name));
    if (!steps.length) p.push('no GameTest step in the workflow run');
    else if (steps.some((s) => s.conclusion !== 'success')) p.push('the GameTest step did not succeed');
    if (!result.length || result.some((s) => s.conclusion !== 'success')) p.push('the GameTest result check did not succeed');
  }
  return p;
}

async function api(url) {
  const res = await fetch(`https://api.github.com/repos/${REPO}/${url}`, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'port-check' } });
  if (!res.ok) throw new Error(`GitHub API ${url} answered ${res.status}`);
  return res.json();
}

const argv = process.argv.slice(2);
if (argv.includes('--control')) {
  const ok = [{ name: 'build', status: 'completed', conclusion: 'success' }];
  const goodJobs = [{ steps: [{ name: 'GameTests', conclusion: 'success' }, { name: 'Check the GameTest result', conclusion: 'success' }] }];
  if (judge(ok, goodJobs, true).length) { console.log('CONTROL FAILED precondition: the canned green run does not pass'); process.exit(1); }
  process.exit(reportControl('ci-status', [
    ['a failed check run is refused', judge([{ name: 'build', status: 'completed', conclusion: 'failure' }], goodJobs, true).length > 0],
    ['a commit with no check runs (never pushed) is refused', judge([], [], false).length > 0],
    ['a commit whose every check is skipped (no success) is refused', judge([{ name: 'build', status: 'completed', conclusion: 'skipped' }], goodJobs, false).length > 0],
    ['a green run without a GameTest step is refused by --require-gametests', judge(ok, [{ steps: [{ name: 'Build', conclusion: 'success' }] }], true).length > 0],
  ], 4));
}
try {
  const ref = argv.find((a) => !a.startsWith('-')) || 'HEAD';
  const sha = execFileSync('git', ['rev-parse', ref], { encoding: 'utf8' }).trim();
  const checks = (await api(`commits/${sha}/check-runs?per_page=100`)).check_runs;
  const jobs = [];
  if (argv.includes('--require-gametests')) {
    const runs = (await api(`actions/runs?head_sha=${sha}&per_page=20`)).workflow_runs;
    for (const r of runs) jobs.push(...(await api(`actions/runs/${r.id}/jobs?per_page=100`)).jobs);
  }
  const problems = judge(checks, jobs, argv.includes('--require-gametests'));
  if (problems.length) { console.log(`CI FAILED for ${sha.slice(0, 10)}\n` + problems.join('\n')); process.exitCode = 1; } else
  console.log(`CI OK ${checks.length}/${checks.length} checks${argv.includes('--require-gametests') ? ', gametests passed' : ''}`);
} catch (e) { console.log(`CI FAILED ${e.message}`); process.exitCode = 1; }
