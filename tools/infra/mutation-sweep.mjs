// A control must fail when the condition it guards is removed. For every line of a checker marked `// cond:<name>`, this copies the
// checker's folder to a temp folder (the repo is never written), writes a mutant without that one line, runs `--control` on it and
// requires CONTROL FAILED. A mutant whose control passes, hangs (timeout) or prints nothing is MISSED.
//   node tools/infra/mutation-sweep.mjs <checker.mjs> --expect N   N markers required (0 markers, or a count that differs, fails)
//   node tools/infra/mutation-sweep.mjs --control                  planted faults for this tool itself
// The unmutated control must print CONTROL OK first, else: MUTATION SWEEP FAILED unmutated control: <last line>.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TIMEOUT = Number(process.env.SWEEP_TIMEOUT_MS) || 120000;
const lastLine = (r) => ((r.stdout || '').trim() ? r.stdout : (r.stderr || '')).trim().split(/\r?\n/).filter(Boolean).pop() || '(no output)';
// SWEEP_ORIGIN_DIR names the folder the checker really lives in, for a control that reads a file of the real repository (the copy has none)
const runControl = (file, origin) => spawnSync(process.execPath, [file, '--control'], { encoding: 'utf8', timeout: TIMEOUT, env: { ...process.env, SWEEP_ORIGIN_DIR: origin } });

// returns { ok, lines } and never throws
export function sweep(target, expect) {
  const lines = [];
  const out = (l) => lines.push(l);
  const dir = path.dirname(target);
  const copy = fs.mkdtempSync(path.join(process.env.SWEEP_TMPDIR || os.tmpdir(), 'mutation-sweep-'));
  try {
    fs.cpSync(dir, copy, { recursive: true });
    const base = path.join(copy, path.basename(target));
    const src = fs.readFileSync(base, 'utf8').split('\n');
    const conds = src.map((l, i) => [i, /\/\/ cond:([\w-]+)\s*$/.exec(l)?.[1]]).filter(([, n]) => n);
    if (conds.length === 0) { out('MUTATION SWEEP FAILED no // cond: markers in ' + path.basename(target)); return { ok: false, lines }; }
    if (expect !== conds.length) { out(`MUTATION SWEEP FAILED found ${conds.length} markers, --expect ${expect}`); return { ok: false, lines }; }
    const r0 = runControl(base, dir);
    const l0 = lastLine(r0);
    if (r0.status !== 0 || !l0.startsWith('CONTROL OK')) { out(`MUTATION SWEEP FAILED unmutated control: ${l0}`); return { ok: false, lines }; }
    out(`unmutated: ${l0}`);
    let missed = 0;
    for (const [i, name] of conds) {
      const mutant = path.join(copy, `mutant-${name}-${path.basename(target)}`);
      fs.writeFileSync(mutant, src.filter((_, j) => j !== i).join('\n'));
      const r = runControl(mutant, dir);
      const l = r.error || r.signal ? `(timeout or crash: ${r.error?.code || r.signal})` : lastLine(r);
      const caught = !r.error && !r.signal && r.status !== 0 && l.startsWith('CONTROL FAILED');
      out(`${caught ? 'caught ' : 'MISSED '} without cond:${name} -> ${l}`);
      if (!caught) missed++;
    }
    out(missed ? `MUTATION SWEEP FAILED ${missed} of ${conds.length} mutants survived` : `MUTATION SWEEP OK ${conds.length}/${conds.length} mutants caught`);
    return { ok: missed === 0, lines };
  } finally { fs.rmSync(copy, { recursive: true, force: true }); }
}

function control() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mutation-sweep-control-'));
  const results = [];
  try {
    const fixture = (name, extra, guard = true) => {
      const d = path.join(root, name);
      fs.mkdirSync(d);
      const f = path.join(d, 'fix.mjs');
      fs.writeFileSync(f, `const f = (v) => {\n const p = [];\n${guard ? "if (v < 0) p.push('neg'); // cond:neg" : ''}\n return p;\n};\n${extra}\nif (process.argv.includes('--control')) { const ok = f(-1).length === 1; console.log(ok ? 'CONTROL OK fix 1/1' : 'CONTROL FAILED fix 0/1'); process.exitCode = ok ? 0 : 1; }\n`);
      return f;
    };
    const self = fileURLToPath(import.meta.url);
    const cli = (f, ...a) => { const r = spawnSync(process.execPath, [self, f, ...a], { encoding: 'utf8' }); return { status: r.status, text: (r.stdout || '') + (r.stderr || '') }; };
    const good = cli(fixture('good', ''), '--expect', '1');
    results.push(['a checker whose control fails without its condition passes the sweep', good.status === 0 && good.text.includes('MUTATION SWEEP OK 1/1')]);
    const noop = cli(fixture('noop', "const unused = 1; // cond:noop"), '--expect', '2');
    results.push(['a marker on a line the control does not need is MISSED and the sweep fails', noop.status === 1 && noop.text.includes('MISSED  without cond:noop') && noop.text.includes('MUTATION SWEEP FAILED 1 of 2')]);
    const zero = cli(fixture('zero', '', false), '--expect', '0');
    results.push(['zero markers fail (even with --expect 0)', zero.status === 1 && zero.text.includes('no // cond: markers')]);
    const wrong = cli(fixture('wrong', ''), '--expect', '2');
    results.push(['a marker count different from --expect fails', wrong.status === 1 && wrong.text.includes('found 1 markers, --expect 2')]);
    const broken = fixture('broken', '');
    fs.writeFileSync(broken, fs.readFileSync(broken, 'utf8').replace('f(-1).length === 1', 'false'));
    const bad = cli(broken, '--expect', '1');
    results.push(['an unmutated control that fails is reported as such', bad.status === 1 && bad.text.includes('MUTATION SWEEP FAILED unmutated control: CONTROL FAILED fix 0/1')]);
    const hang = fixture('hang', "if (process.argv.includes('--control') && f(-1).length === 0) { for (;;); }");
    const hung = spawnSync(process.execPath, [self, hang, '--expect', '1'], { encoding: 'utf8', timeout: 60000, env: { ...process.env, SWEEP_TIMEOUT_MS: '3000', SWEEP_TMPDIR: root } });
    const ht = (hung.stdout || '') + (hung.stderr || '');
    results.push(['a mutant that hangs counts as MISSED (timeout)', hung.status === 1 && ht.includes('MISSED  without cond:neg -> (timeout or crash') && ht.includes('MUTATION SWEEP FAILED 1 of 1')]);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
  const failed = results.filter(([, ok]) => !ok);
  for (const [l, ok] of results) console.log(`${ok ? 'ok  ' : 'FAIL'} ${l}`);
  console.log(failed.length ? `CONTROL FAILED mutation-sweep ${results.length - failed.length}/${results.length}` : `CONTROL OK mutation-sweep ${results.length}/${results.length}`);
  process.exitCode = failed.length ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.includes('--control')) control();
  else {
    const target = path.resolve(args.find((a) => !a.startsWith('--') && a !== args[args.indexOf('--expect') + 1]) || '');
    const ei = args.indexOf('--expect');
    const expect = ei >= 0 ? Number(args[ei + 1]) : NaN;
    if (!fs.existsSync(target) || !fs.statSync(target).isFile() || Number.isNaN(expect)) { console.log('usage: node tools/infra/mutation-sweep.mjs <checker.mjs> --expect N | --control'); process.exitCode = 2; }
    else { const r = sweep(target, expect); console.log(r.lines.join('\n')); process.exitCode = r.ok ? 0 : 1; }
  }
}
