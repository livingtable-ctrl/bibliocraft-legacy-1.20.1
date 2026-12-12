// The advisor-review gate (the last gate of every ledger: G22 in T1, G12 in T18) (R1): an Opus advisor reviewed the task's final diff and gate output. port/notes/<Tn>/review.md has
//   Reviewed commit: <sha>
//   Verdict: "<the advisor's verdict, quoted>"
//   Findings: one line each, `- F<n> (<level>): <text> | FIXED <sha>`  or  `... | ACCEPTED ruling: <who, what>`
//             (or the single line `No findings.`)
// The reviewed commit must be HEAD for the owned paths (no later commit touches them; the task's own notes, time log and
// ledger are excluded), and every finding needs a fix commit that exists or a written ruling.
//   node tools/infra/check-review.mjs --task T1 --owns-from port/tasks/T1-bootstrap/GATES.md
//   node tools/infra/check-review.mjs --control
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot, reportControl, tmpDir, rmDir, exitClean, UPSTREAM_BASE } from './lib.mjs';

const g = (cwd, args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
const gOk = (cwd, args) => { try { return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; } };

export function ownsFromLedger(text) {
  const m = /^OWNS:\s*(.+)$/m.exec(text);
  if (!m) throw new Error('ledger has no OWNS line');
  return m[1].split(',').map((s) => s.trim()).filter(Boolean);
}

export function pathspec(owns, task, ledgerDir) {
  const spec = owns.map((o) => `:(glob)${o}`);
  spec.push(`:(exclude,glob)port/notes/${task}/**`, `:(exclude)port/timelog/${task}.md`, `:(exclude,glob)${ledgerDir}/**`);
  return spec;
}

export function validate({ cwd, task, owns, ledgerDir, note, upstream: upstreamSha = UPSTREAM_BASE }) {
  const p = [];
  const commit = /^Reviewed commit:\s*([0-9a-f]{7,40})\b/m.exec(note);
  const verdict = /^Verdict:\s*"([^"]{8,})"/m.exec(note);
  if (!verdict) p.push('no `Verdict: "<quoted verdict>"` line'); // cond:verdict
  if (!commit) { p.push('no `Reviewed commit: <sha>` line'); return p; }
  const full = gOk(cwd, ['rev-parse', '--verify', `${commit[1]}^{commit}`]);
  if (!full) { p.push(`reviewed commit ${commit[1]} does not exist`); return p; }
  if (gOk(cwd, ['merge-base', '--is-ancestor', full, 'HEAD']) === null) p.push(`reviewed commit ${commit[1]} is not an ancestor of HEAD`);
  const later = g(cwd, ['log', '--format=%h', `${full}..HEAD`, '--', ...pathspec(owns, task, ledgerDir)]);
  if (later) p.push(`reviewed commit is no longer HEAD for the owned paths: later commit(s) ${later.split(/\s+/).join(' ')} touch them`); // cond:stale
  const findings = note.split(/\r?\n/).filter((l) => /^-\s*F\d+\b/.test(l));
  if (!findings.length && !/^No findings\./m.test(note)) p.push('neither findings nor `No findings.`');
  for (const f of findings) {
    const fixed = /\|\s*FIXED\s+([0-9a-f]{7,40})\b/.exec(f);
    const accepted = /\|\s*ACCEPTED ruling:\s*(\S.{9,})/.exec(f);
    const fx = fixed ? gOk(cwd, ['rev-parse', '--verify', `${fixed[1]}^{commit}`]) : null;
    const upstream = gOk(cwd, ['rev-parse', '--verify', `${upstreamSha}^{commit}`]);
    const tag = f.slice(0, 40);
    if (fixed && !fx) p.push(`${tag}: fix commit ${fixed[1]} does not exist`); // cond:fix-exists
    if (fx && gOk(cwd, ['merge-base', '--is-ancestor', fx, 'HEAD']) === null) p.push(`${tag}: fix commit ${fixed[1]} is not an ancestor of HEAD`); // cond:fix-outside-head
    if (fx && upstream && gOk(cwd, ['merge-base', '--is-ancestor', fx, upstream]) !== null) p.push(`${tag}: fix commit ${fixed[1]} is upstream history, not a fix made in the port`); // cond:fix-upstream
    if (fx && !g(cwd, ['diff-tree', '--root', '--no-commit-id', '--name-only', '-r', fx, '--', ...pathspec(owns, task, ledgerDir)])) p.push(`${tag}: fix commit ${fixed[1]} touches none of the owned paths`); // cond:fix-owned-path
    if (!fixed && !accepted) p.push(`unfixed finding: ${f.slice(0, 80)}`); // cond:unfixed
  }
  return p;
}

const argv = process.argv.slice(2);
const arg = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };

if (argv.includes('--control')) {
  const t = tmpDir('review-control');
  try {
    const run = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'core.autocrlf=false', ...a], { cwd: t, encoding: 'utf8' }).trim();
    run('init', '-q');
    fs.mkdirSync(path.join(t, 'port/notes/T0'), { recursive: true });
    fs.writeFileSync(path.join(t, 'upstream.txt'), 'u\n');
    run('add', '-A'); run('commit', '-qm', 'upstream history');
    const up = run('rev-parse', 'HEAD');
    run('checkout', '-q', '-b', 'side');
    fs.writeFileSync(path.join(t, 'side.txt'), 's\n');
    run('add', '-A'); run('commit', '-qm', 'side branch');
    const side = run('rev-parse', 'HEAD');
    run('checkout', '-q', '-');
    fs.writeFileSync(path.join(t, 'a.txt'), '1\n');
    run('add', '-A'); run('commit', '-qm', 'work');
    const work = run('rev-parse', 'HEAD');
    const base = { cwd: t, task: 'T0', owns: ['**'], ledgerDir: 'port/tasks/T0-x', upstream: up };
    const good = `Reviewed commit: ${work}\nVerdict: "matches the plan, no gate was weakened"\n- F1 (Low): wording | FIXED ${work}\n`;
    const pre = validate({ ...base, note: good }).length === 0;
    const noVerdict = validate({ ...base, note: `Reviewed commit: ${work}\nNo findings.\n` }).some((x) => x.includes('Verdict'));
    const withFix = (sha) => validate({ ...base, note: `Reviewed commit: ${work}\nVerdict: "matches the plan, no gate was weakened"\n- F1 (Medium): a real problem | FIXED ${sha}\n` });
    // a finding counts as fixed only by a commit of the port: not upstream history, not a commit outside HEAD's history, one that touches the owned paths
    const unfixed = validate({ ...base, note: `Reviewed commit: ${work}\nVerdict: "matches the plan, no gate was weakened"\n- F1 (Medium): a real problem\n` }).some((x) => x.includes('unfixed finding'))
      && withFix(up).some((x) => x.includes('upstream history'))
      && withFix('0123456789abcdef0123456789abcdef01234567').some((x) => x.includes('does not exist'))
      && withFix(side).some((x) => x.includes('not an ancestor of HEAD'))
      && validate({ ...base, owns: ['nothing-here/**'], note: `Reviewed commit: ${work}\nVerdict: "matches the plan, no gate was weakened"\n- F1 (Medium): a real problem | FIXED ${work}\n` }).some((x) => x.includes('touches none of the owned paths'));
    fs.writeFileSync(path.join(t, 'a.txt'), '2\n');
    run('add', '-A'); run('commit', '-qm', 'later change to an owned path');
    const stale = validate({ ...base, note: good }).some((x) => x.includes('no longer HEAD'));
    if (!pre) { console.log('CONTROL FAILED precondition: a good note does not pass'); exitClean(t, 1); }
    exitClean(t, reportControl('check-review', [
      ['a note with no verdict is refused', noVerdict],
      ['a note naming a commit that is no longer HEAD for the owned paths is refused', stale],
      ['a note with an unfixed finding is refused (also a FIXED commit that is upstream history, outside HEAD\'s history, or touches none of the owned paths)', unfixed],
    ], 3));
  } finally { rmDir(t); }
} else {
  const task = arg('--task');
  const ledger = arg('--owns-from');
  if (!task || !ledger) { console.error('usage: node tools/infra/check-review.mjs --task T<n> --owns-from <ledger>'); process.exit(2); }
  const notePath = path.join(repoRoot, 'port', 'notes', task, 'review.md');
  if (!fs.existsSync(notePath)) { console.log(`REVIEW FAILED port/notes/${task}/review.md does not exist`); process.exit(1); }
  const owns = ownsFromLedger(fs.readFileSync(path.join(repoRoot, ledger), 'utf8'));
  const problems = validate({ cwd: repoRoot, task, owns, ledgerDir: path.dirname(ledger).replace(/\\/g, '/'), note: fs.readFileSync(notePath, 'utf8') });
  if (problems.length) { console.log('REVIEW FAILED\n' + problems.join('\n')); process.exit(1); }
  console.log(`REVIEW OK ${task}`);
}
