// The advisor-review gate (the last gate of every ledger: G22 in T1, G12 in T18) (R1): an Opus advisor reviewed the task's final diff and gate output.
// port/notes/<Tn>/review.md is a CLOSED format: everything that is not one of these line types is refused, naming the line. First the text is normalised
// (NFKC; every Unicode format character \p{Cf} (a BOM too) and default-ignorable code point deleted, except bidirectional controls, which are kept so a
// Reviewer or Info line holding one is refused as non-ASCII; U+2028, U+2029, U+0085, VT, FF and U+001C to U+001E become
// line breaks; lines split on CRLF, CR, LF; trailing spaces trimmed).
//   Reviewed commit: <7-40 hex>                      first non-blank line
//   Reviewer: <text>                                 optional; printable ASCII only, and no F<n>, "finding <n>" or level word (any case)
//   Verdict: CLEAN | NOT CLEAN | LOW-ONLY            exactly this, nothing more on the line
//   Info: <text>                                     any number; printable ASCII only; no F<n>, no "finding <n>", no Critical/High/Medium/Low in it
//   (blank lines are allowed above Findings:)
//   Findings:                                        exactly once, the LAST section
//     - F<n> (<Critical|High|Medium|Low>) [found <sha>]: <text> | FIXED <sha>
//     - F<n> (<Critical|High|Medium|Low>) [found <sha>]: <text> | ACCEPTED ruling: <who, what>      (one physical line each)
//     No findings.                                   (once only, and only when there is no finding line; blank lines are allowed)
// Verdict rules: the final note is CLEAN or LOW-ONLY (NOT CLEAN is refused: fixes of Critical, High or Medium findings need a fresh review, R17);
// LOW-ONLY refuses `No findings.`; LOW-ONLY refuses a Critical, High or Medium finding; every finding of a note,
// whatever its verdict, must be FIXED or ACCEPTED (a CLEAN note with an open finding is refused). <sha> after `found` is the commit of the
// review round that raised it; a FIXED commit must be a port commit newer than it, in HEAD's history, not upstream history, touching the
// owned paths. Informational notes carry no F number: they are Info: lines.
// The reviewed commit must be HEAD for the owned paths (no later commit touches them; the task's own notes, time log and
// ledger are excluded), and every finding needs a fix commit that exists or a written ruling.
// The owned paths must also have no uncommitted change (git status with untracked files shown: an edit or a new file of an owned path is refused; the task's
// notes, time log, ledger and git-ignored files are not). An Info or Reviewer line may quote a commit sha (a hex word of 7 or more characters is not read as an F number).
// ACCEPTED BY DESIGN (Info): `F3a`, `F12abc`, `F1234567` and `finding 1234567` pass (hex words of 7 or more characters are exempt; they need deliberate crafting).
//   node tools/infra/check-review.mjs --task T1 --owns-from port/tasks/T1-bootstrap/GATES.md
//   node tools/infra/check-review.mjs --control
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot, reportControl, tmpDir, rmDir, exitClean, UPSTREAM_BASE } from './lib.mjs';

const BUF = 1 << 28;
// git answers are cached for the life of the process (a run asks the same question many times); the control clears the cache after it commits
const cache = new Map();
export const clearGitCache = () => cache.clear();
const memo = (key, fn) => { if (!cache.has(key)) cache.set(key, fn()); return cache.get(key); };
const g = (cwd, args) => memo(`g\0${cwd}\0${args.join('\0')}`, () => execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: BUF }).trim());
const gOk = (cwd, args) => memo(`ok\0${cwd}\0${args.join('\0')}`, () => { try { return execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: BUF, stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; } });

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

const HEAD_RE = /^- F(\d+) \((Critical|High|Medium|Low)\) \[found ([0-9a-f]{7,40})\]: (.+)$/;
const sha1 = (cwd, x) => gOk(cwd, ['rev-parse', '--verify', `${x}^{commit}`]);
const isAnc = (cwd, a, b) => gOk(cwd, ['merge-base', '--is-ancestor', a, b]) !== null;

export function normaliseNote(note) {
  let t = note;
  t = t.normalize('NFKC'); // cond:norm-nfkc
  t = t.replace(/(?![\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069])[\p{Cf}\p{Default_Ignorable_Code_Point}]/gu, ''); // cond:norm-ignorable
  t = t.replace(/[\u2028\u2029\u0085\u000b\u000c\u001c-\u001e]/g, '\n'); // cond:norm-breaks
  return t.split(/\r\n|[\r\n]/).map((l) => l.trimEnd());
}
// a hex word of 7 or more characters (a commit sha, however it starts) is not read as an F number: it is removed before the test
const infoBad = (l) => { const t = l.replace(/(?<![A-Za-z0-9])[0-9a-f]{7,}(?![A-Za-z0-9])/gi, ' '); return INFO_BAD.some((re) => re.test(t)); };
const INFO_BAD = [/(?<![A-Za-z0-9])F[^A-Za-z0-9]{0,3}\d+(?![0-9a-f])/i, /\bfindings?(?![A-Za-z])[^A-Za-z0-9]{0,3}(?:no\b[^A-Za-z0-9]{0,3})?\d/i, /\b(Critical|High|Medium|Low)\b/i];

export function validate({ cwd, task, owns, ledgerDir, note, upstream: upstreamSha = UPSTREAM_BASE }) {
  const p = [];
  const lines = normaliseNote(note);
  const at = lines.findIndex((l) => l === 'Findings:');
  if (at < 0) p.push('no `Findings:` line'); // cond:findings-section
  const header = (at < 0 ? lines : lines.slice(0, at)).filter((l) => l.trim() !== '');
  let commit = null;
  let verdict = null;
  let seenReviewer = false;
  header.forEach((l, i) => {
    let m;
    if (i === 0 && !/^Reviewed commit: ([0-9a-f]{7,40})$/.test(l)) p.push(`the first line must be \`Reviewed commit: <sha>\`, not: ${l.slice(0, 50)}`); // cond:commit-line
    if (i === 0) { commit = /^Reviewed commit: ([0-9a-f]{7,40})$/.exec(l)?.[1] || null; return; }
    if ((/^Reviewer: \S/.test(l) || (verdict && /^Info: /.test(l))) && !/^[\x20-\x7E]*$/.test(l)) p.push(`the Reviewer and Info lines must be printable ASCII: ${JSON.stringify(l.slice(0, 40))}`); // cond:header-ascii
    if (!verdict && !seenReviewer && /^Reviewer: \S/.test(l) && infoBad(l)) p.push(`the Reviewer line holds an F number, "finding <n>" or a level word: ${l.slice(0, 50)}`); // cond:reviewer-clean
    if (!verdict && !seenReviewer && /^Reviewer: \S/.test(l)) { seenReviewer = true; return; }
    if (!verdict && (m = /^Verdict: (CLEAN|NOT CLEAN|LOW-ONLY)$/.exec(l))) { verdict = m[1]; return; }
    if (verdict && /^Info: /.test(l) && infoBad(l)) p.push(`an Info line holds an F number, "finding <n>" or a level word: ${l.slice(0, 50)}`); // cond:info-clean
    if (verdict && /^Info: /.test(l)) return;
    p.push(`unexpected line above \`Findings:\` (allowed: Reviewer:, one Verdict: CLEAN|NOT CLEAN|LOW-ONLY, Info: lines, in that order): ${l.slice(0, 50)}`); // cond:header-closed
  });
  if (!verdict) p.push('no `Verdict: CLEAN|NOT CLEAN|LOW-ONLY` line'); // cond:verdict
  if (!commit) return p;
  const full = sha1(cwd, commit);
  if (!full) p.push(`reviewed commit ${commit} does not exist`); // cond:commit-exists
  if (!full) return p;
  if (!isAnc(cwd, full, 'HEAD')) p.push(`reviewed commit ${commit} is not an ancestor of HEAD`); // cond:commit-ancestor
  const later = g(cwd, ['log', '--format=%h', `${full}..HEAD`, '--', ...pathspec(owns, task, ledgerDir)]);
  if (later) p.push(`reviewed commit is no longer HEAD for the owned paths: later commit(s) ${later.split(/\s+/).join(' ')} touch them`); // cond:stale
  const dirty = g(cwd, ['status', '--porcelain', '--untracked-files=normal', '--', ...pathspec(owns, task, ledgerDir)]);
  if (dirty) p.push(`an owned path has an uncommitted change (commit it and review the commit): ${dirty.split('\n')[0].slice(0, 60)}`); // cond:dirty
  const after = at < 0 ? [] : lines.slice(at + 1).filter((l) => l.trim() !== '');
  const noneLines = after.filter((l) => l === 'No findings.');
  const findings = after.filter((l) => l !== 'No findings.');
  const realFindings = findings.filter((l) => HEAD_RE.test(l));
  if (!after.length) p.push('neither findings nor `No findings.` after `Findings:`'); // cond:neither
  if ((realFindings.length && noneLines.length) || noneLines.length > 1) p.push('`No findings.` stands beside finding lines or is repeated'); // cond:nofind-with-findings
  if (verdict === 'NOT CLEAN') p.push('Verdict NOT CLEAN: the final note must be CLEAN, or LOW-ONLY with every finding FIXED or ACCEPTED (R17: fixes of Critical, High or Medium findings need a fresh review first)'); // cond:verdict-final
  if (noneLines.length && (verdict === 'NOT CLEAN' || verdict === 'LOW-ONLY')) p.push(`Verdict ${verdict} but the note says \`No findings.\``); // cond:verdict-findings
  if (verdict === 'LOW-ONLY' && findings.some((l) => /^- F\d+ \((Critical|High|Medium)\)/.test(l))) p.push('Verdict LOW-ONLY but a Critical, High or Medium finding is listed'); // cond:verdict-lowonly
  const upstream = sha1(cwd, upstreamSha);
  for (const f of findings) {
    const tag = f.trim().slice(0, 40);
    const m = HEAD_RE.exec(f);
    if (!m) p.push(`malformed finding line (expected \`- F<n> (<level>) [found <sha>]: <text> | FIXED <sha>\`): ${tag}`); // cond:malformed
    if (!m) continue;
    const found = sha1(cwd, m[3]);
    if (!found) p.push(`${tag}: found-at commit ${m[3]} does not exist`); // cond:found-exists
    if (found && !isAnc(cwd, found, full)) p.push(`${tag}: found-at commit ${m[3]} is not in the reviewed commit's history`); // cond:found-history
    const fixed = /\|\s*FIXED\s+([0-9a-f]{7,40})\s*$/.exec(m[4]);
    const accepted = /\|\s*ACCEPTED ruling:\s*(\S.{9,})$/.exec(m[4]);
    const fx = fixed ? sha1(cwd, fixed[1]) : null;
    if (fixed && !fx) p.push(`${tag}: fix commit ${fixed[1]} does not exist`); // cond:fix-exists
    if (fx && !isAnc(cwd, fx, 'HEAD')) p.push(`${tag}: fix commit ${fixed[1]} is not an ancestor of HEAD`); // cond:fix-outside-head
    if (fx && upstream && isAnc(cwd, fx, upstream)) p.push(`${tag}: fix commit ${fixed[1]} is upstream history, not a fix made in the port`); // cond:fix-upstream
    if (fx && found && (fx === found || !isAnc(cwd, found, fx))) p.push(`${tag}: fix commit ${fixed[1]} is not newer than the round that found it (${m[3]})`); // cond:fix-newer
    if (fx && !g(cwd, ['diff-tree', '--root', '--no-commit-id', '--name-only', '-r', fx, '--', ...pathspec(owns, task, ledgerDir)])) p.push(`${tag}: fix commit ${fixed[1]} touches none of the owned paths`); // cond:fix-owned-path
    if (!fixed && !accepted) p.push(`unfixed finding: ${tag}`); // cond:unfixed
  }
  return p;
}

const argv = process.argv.slice(2);
const arg = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };

if (argv.includes('--control')) {
  const t = tmpDir('review-control');
  try {
    const run = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'core.autocrlf=false', ...a], { cwd: t, encoding: 'utf8' }).trim();
    const commit = (file, text, msg) => { fs.writeFileSync(path.join(t, file), text); run('add', '-A'); run('commit', '-qm', msg); return run('rev-parse', 'HEAD'); };
    run('init', '-q');
    fs.mkdirSync(path.join(t, 'port/notes/T0'), { recursive: true });
    const up = commit('upstream.txt', 'u\n', 'upstream history');
    run('checkout', '-q', '-b', 'side');
    const side = commit('side.txt', 's\n', 'side branch');
    run('checkout', '-q', '-');
    const r1 = commit('a.txt', '1\n', 'round 1 work');
    const r2 = commit('a.txt', '2\n', 'fix of round 1, reviewed');
    const base = { cwd: t, task: 'T0', owns: ['**'], ledgerDir: 'port/tasks/T0-x', upstream: up };
    const V = 'Verdict: CLEAN\n';
    const hdr = `Reviewed commit: ${r2}\n${V}Findings:\n`;
    const line = (found, out, lvl = 'Low') => `- F1 (${lvl}) [found ${found}]: wording | ${out}\n`;
    const msgs = (note, over = {}) => validate({ ...base, ...over, note });
    const has = (note, text, over) => msgs(note, over).some((x) => x.includes(text));
    const NOSHA = '0123456789abcdef0123456789abcdef01234567';
    const good = hdr + line(r1, `FIXED ${r2}`);
    const full = `Reviewed commit: ${r2}\nReviewer: Opus advisor\nVerdict: CLEAN\nInfo: the diff matches the plan\n\nFindings:\n` + line(r1, 'ACCEPTED ruling: coordinator, wording stays');
    const notClean = `Reviewed commit: ${r2}\nVerdict: NOT CLEAN\nInfo: one round-1 issue was found\nFindings:\n` + line(r1, `FIXED ${r2}`, 'Medium');
    const lowOnly = `Reviewed commit: ${r2}\nVerdict: LOW-ONLY\nInfo: one wording point\nFindings:\n` + line(r1, `FIXED ${r2}`, 'Low');
    const preGood = [good, full, lowOnly, full.replace('Info: the diff matches the plan', 'Info: fixed in f3a2b1c'), full.replace('Info: the diff matches the plan', 'Info: upstream f3685882'), full.replace('Info: the diff matches the plan', 'Info: upstream f123456 and 3a2b1c4d'), hdr + 'No findings.\n', '\uFEFF' + good, good.replace(/\n/g, '\r\n'), good.replace(/\n/g, '\r'), good.replace('Findings:', '\uFF26indings:').replace('Verdict: CLEAN', 'Verdict: \uFF23LEAN')].every((n) => msgs(n).length === 0);
    // header: the first line, the verdict, the closed list of header lines
    const noVerdict = has(`Reviewed commit: ${r2}\nFindings:\nNo findings.\n`, 'no `Verdict')
      && has(`Reviewed commit: ${r2}\nVerdict: \"matches the plan\"\nFindings:\nNo findings.\n`, 'unexpected line above')
      && has(`Verdict: CLEAN\nFindings:\nNo findings.\n`, 'the first line must be')
      && has(`Reviewed commit: ${NOSHA}\n${V}Findings:\nNo findings.\n`, 'does not exist')
      && has(`Reviewed commit: ${side}\n${V}Findings:\nNo findings.\n`, 'is not an ancestor of HEAD')
      && has(`Reviewed commit: ${r2}\n${V}No findings.\n`, 'no `Findings:` line')
      && has(`Reviewed commit: ${r2}\n${V}- F1 (Low) [found ${r1}]: x | FIXED ${r2}\nFindings:\nNo findings.\n`, 'unexpected line above')
      // the shapes above Findings: (a real High finding hidden above, `No findings.` below), a note with a trailing section, a second Findings:
      && [`Note: F2 (High) [found ${r1}]: x | FIXED ${r2}`, '1. **Medium** an open problem', '(F2) High an open problem', '\u2013 F2 (High) an open problem', '\u200b- F2 (High) an open problem', '\uFF26\uFF12 (High) an open problem',
        '<!-- - F2 (High) an open problem -->', '~~F2~~ (High) an open problem', '\r- F2 (High) an open problem', 'Info: F2 (High) an open problem', 'Info: F3 is still open', 'Info: F12 is open', 'Info: finding 2 is open', 'Info: a Medium issue', 'Info: an OPEN HIGH issue', 'Info: f2 is open', 'Info: a Med\u2060ium issue', 'Info: a \uFF2Dedium issue', 'Info: a Me\u034Fdium issue', 'Info: a Medi\u0332um issue', 'Info: a M\u0435dium issue', 'Info: F\u0662 is open', 'Info: finding #2 is still open', 'Info: F-3 and F 4 remain open', 'Info: finding: 5', 'Info: F_2 is open', 'Info: F(2) is open', 'Info: F/2 and F=3 and F*4', 'Info: finding_2 stays', 'Info: finding(3) stays', 'Info: findings 2 and 3 are still open', 'Info: Finding no. 2 is open', 'Info: \u202Eeussi hgiH na\u202C'].every((l) => has(`Reviewed commit: ${r2}\n${V}${l}\nFindings:\nNo findings.\n`, 'above `Findings:`') || has(`Reviewed commit: ${r2}\n${V}${l}\nFindings:\nNo findings.\n`, 'Info line'))
      && has(notClean, 'Verdict NOT CLEAN: the final note must be')
      && has(`Reviewed commit: ${r2}\nVerdict: NOT CLEAN\nFindings:\nNo findings.\n`, 'but the note says')
      && has(`Reviewed commit: ${r2}\nVerdict: LOW-ONLY\nFindings:\nNo findings.\n`, 'but the note says')
      && has(`Reviewed commit: ${r2}\nVerdict: LOW-ONLY\nFindings:\n` + line(r1, `FIXED ${r2}`, 'High'), 'LOW-ONLY but a Critical, High or Medium')
      && has(hdr + 'No findings.\n## Notes\nsome text\n', 'malformed finding line')
      && has(hdr + 'No findings.\nFindings:\n', 'malformed finding line')
      && has(hdr + 'No findings.\nNo findings.\n', 'repeated')
      && ['1. **Medium** an open problem', 'Opus F2 (High)', 'Opus FINDING 2'].every((r) => has(`Reviewed commit: ${r2}\nReviewer: ${r}\n${V}Findings:\nNo findings.\n`, 'Reviewer line'))
      && !has(hdr + 'No findings.\n## Notes\nsome text\n', 'stands beside');
    // findings: unfixed, fix commit rules, found-at rules, the line format
    const unfixed = has(hdr + '- F1 (Medium) [found ' + r1 + ']: a real problem\n', 'unfixed finding')
      && has(hdr + line(r1, 'ACCEPTED ruling: ok'), 'unfixed finding')
      && has(hdr + line(r1, `FIXED ${up}`), 'upstream history')
      && has(hdr + line(r1, `FIXED ${side}`), 'not an ancestor of HEAD')
      && has(hdr + line(r1, `FIXED ${NOSHA}`), 'does not exist')
      && has(hdr + line(r1, `FIXED ${r1}`), 'not newer than the round that found it')
      && has(hdr + line(r2, `FIXED ${r2}`), 'not newer than the round that found it')
      && has(hdr + line(r1, `FIXED ${r2}`), 'touches none of the owned paths', { owns: ['nothing-here/**'] })
      && has(hdr + line(NOSHA, `FIXED ${r2}`), 'found-at commit')
      && has(hdr + line(side, `FIXED ${r2}`), "not in the reviewed commit's history")
      && [`  - F1 (High) [found ${r1}]: x | FIXED ${r2}`, `- **F1** (High) [found ${r1}]: x | FIXED ${r2}`, `F1 (High) [found ${r1}]: x | FIXED ${r2}`, `1. F1 (High) [found ${r1}]: x | FIXED ${r2}`, `| F1 | High | ${r1} | x | FIXED ${r2} |`, `- F1 (High): x | FIXED ${r2}`, `- F1 (Severe) [found ${r1}]: x | FIXED ${r2}`, `## F1 (High) [found ${r1}]: x | FIXED ${r2}`, `> - F1 (High) [found ${r1}]: x | FIXED ${r2}`, `- [ ] F1 (High) [found ${r1}]: x | FIXED ${r2}`, `- Finding 1 (High): x | FIXED ${r2}`].every((l) => has(hdr + l + '\nNo findings.\n', 'malformed finding line'))
      && has(hdr + `- F2 (High) [found ${r1}]: open problem\u0085` + line(r1, `FIXED ${r2}`), 'unfixed finding')
      && has(hdr + `- F2 (High) [found ${r1}]: open problem\u2028` + line(r1, `FIXED ${r2}`), 'unfixed finding')
      && has(hdr + `- F2 (High) [found ${r1}]: open problem\u001e` + line(r1, `FIXED ${r2}`), 'unfixed finding')
      && has(hdr + line(r1, `FIXED ${r2}`) + 'No findings.\n', 'stands beside')
      && has(`Reviewed commit: ${r2}\n${V}Findings:\n`, 'neither findings nor');
    // the working tree: an uncommitted edit of an owned file is refused; an uncommitted note, time log or ledger edit, or an ignored file, is not
    fs.writeFileSync(path.join(t, 'port/notes/T0/review.md'), good);
    fs.mkdirSync(path.join(t, 'port/tasks/T0-x'), { recursive: true });
    fs.writeFileSync(path.join(t, 'port/tasks/T0-x/GATES.md'), 'evidence\n');
    fs.mkdirSync(path.join(t, 'port/timelog'), { recursive: true });
    fs.writeFileSync(path.join(t, 'port/timelog/T0.md'), 'time log\n');
    fs.appendFileSync(path.join(t, '.git', 'info', 'exclude'), 'ignored-file.txt\n');
    fs.writeFileSync(path.join(t, 'ignored-file.txt'), 'ignored\n');
    clearGitCache();
    const cleanFlow = !has(good, 'uncommitted');
    fs.writeFileSync(path.join(t, 'a.txt'), 'edited after the review\n');
    clearGitCache();
    const dirtyEdit = has(good, 'an owned path has an uncommitted change');
    run('checkout', '--', 'a.txt');
    fs.writeFileSync(path.join(t, 'new-owned-file.txt'), 'x\n');
    clearGitCache();
    const dirtyNew = has(good, 'an owned path has an uncommitted change');
    fs.rmSync(path.join(t, 'new-owned-file.txt'));
    clearGitCache();
    const r3 = commit('a.txt', '3\n', 'later change to an owned path');
    clearGitCache();
    const stale = has(good, 'no longer HEAD') && r3 !== r2;
    if (!preGood) { console.log('CONTROL FAILED precondition: a good note does not pass'); exitClean(t, 1); }
    exitClean(t, reportControl('check-review', [
      ['a note outside the closed format is refused: no verdict or commit line, a commit that does not exist or is outside HEAD\'s history, a finding-like or unknown line above Findings: (planted shapes), a verdict that contradicts No findings. or the listed levels, a trailing section', noVerdict],
      ['a note naming a commit that is no longer HEAD for the owned paths is refused, and so is one while an owned file has an uncommitted edit or a new untracked file (an uncommitted note, time log or ledger, or a git-ignored file, does not count)', stale && cleanFlow && dirtyEdit && dirtyNew],
      ['a note with an unfixed finding is refused, also a FIXED commit that is upstream history, outside HEAD\'s history, not newer than the round that found it, or touches none of the owned paths; a malformed finding line and `No findings.` beside a finding are refused (a BOM, CRLF or CR copy of a correct note passes)', unfixed],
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
