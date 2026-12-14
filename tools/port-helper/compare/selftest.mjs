// T6 selftest of the behaviour-diff tools.
//   node tools/port-helper/compare/selftest.mjs --unported   the four tools pass on an unported tree (the upstream files just moved)
//                                                            -> UNPORTED TREE OK 4 tools
//   node tools/port-helper/compare/selftest.mjs --control    eleven planted faults, each caught on temp copies -> CONTROL OK 11/11
// The unported tree is rebuilt from git 52b2346 in a temp root, so the check stays valid after the port tree has changed.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { repoRoot, rmDir, tempUpstreamRoot, upstreamView } from './lib.mjs';
import * as nbt from './nbt-keys.mjs';
import * as codecs from './codecs.mjs';
import * as ids from './ids.mjs';
import * as sprites from './sprites.mjs';
import * as inter from './interactions.mjs';
import * as gen from './generated.mjs';
import * as fixes from './upstream-fixes.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

function unported() {
  const up = upstreamView();
  const rels = up.list().filter((r) => r.endsWith('.java') || /\/textures\/gui\/sprites\//.test(r));
  const root = tempUpstreamRoot(rels);
  try {
    let ok = 0;
    for (const [tool, args] of [['nbt-keys', ['--all']], ['codecs', ['--all']], ['ids', ['--all']], ['sprites', []]]) {
      const r = spawnSync(process.execPath, [path.join(HERE, `${tool}.mjs`), ...args, '--port-root', root], { encoding: 'utf8', cwd: repoRoot });
      const last = (r.stdout || '').trim().split('\n').pop();
      console.log(`${r.status === 0 ? 'ok  ' : 'FAIL'} ${tool}: ${last}`);
      if (r.status === 0) ok++;
    }
    if (ok === 4) { console.log('UNPORTED TREE OK 4 tools'); return 0; }
    console.log(`UNPORTED TREE FAILED ${ok}/4 tools`);
    return 1;
  } finally { rmDir(root); }
}

function control() {
  const cases = [nbt.controlCase(), ...codecs.controlCases(), inter.controlCase(), ids.controlCase(), ['a changed sprite byte', (() => { const r = sprites.plantCase(); return r.clean.lines.length === 0 && r.bad.lines.length > 0; })()], ...gen.controlCases(), ...fixes.controlCases()];
  let pass = 0;
  for (const [n, ok] of cases) { console.log(`${ok ? 'ok  ' : 'FAIL'} ${n}`); if (ok) pass++; }
  const good = pass === cases.length && cases.length === 11;
  console.log(good ? `CONTROL OK ${pass}/${cases.length}` : `CONTROL FAILED ${pass}/${cases.length}`);
  return good ? 0 : 1;
}

// The round-fix controls that G2's eleven do not count, plus every declared-rewrite control of generated.mjs: one gate, one count.
async function extra() {
  const gt = await import('../../gametest/check-gametests.mjs');
  const cases = [...gen.allControlCases(), codecs.reorderCase(), ids.conflictCase(), gt.coverageFailedCase(), ...codecs.vanishedCases(), ...ids.derivedAndAbsentCases()];
  let pass = 0;
  for (const [n, ok] of cases) { console.log(`${ok ? 'ok  ' : 'FAIL'} ${n}`); if (ok) pass++; }
  console.log(pass === cases.length ? `CONTROL OK extra ${pass}/${cases.length}` : `CONTROL FAILED extra ${pass}/${cases.length}`);
  return pass === cases.length ? 0 : 1;
}

const a = process.argv.slice(2);
if (a.includes('--extra')) process.exit(await extra());
if (a.includes('--unported')) process.exit(unported());
if (a.includes('--control')) process.exit(control());
console.log('usage: --unported | --control | --extra');
process.exit(2);
