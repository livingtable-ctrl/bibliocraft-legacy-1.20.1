// T19 judge, written by T1. Reads the log of a real client run (build/logs/T19-runClient.log).
//   node tools/infra/check-client-smoke.mjs --task T19
//   node tools/infra/check-client-smoke.mjs --log <file>
//   node tools/infra/check-client-smoke.mjs --control        planted faults on canned logs (no real client in T1)
// Log contract (the T19 smoke hook prints these through the mod's own logger, prefix `[bibliocraft-smoke]`):
//   placed block <id>            one line per block placed in a fresh world
//   opened screen <id>           one line per screen opened (menu or container)
//   world saved / world reloaded the world was saved and loaded again with the blocks still there
//   DONE blocks=N screens=M      final line; N and M are the counts the hook reached
// Fails on: no DONE line, counts that disagree with the placed/opened lines, no save+reload, any exception or ERROR
// line from the mod or the game, or any missing-model/texture/blockstate message (the usual silent client failure).
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot, reportControl, rmDir, tmpDir } from './lib.mjs';

// Where the expected lists come from (both read from the tree being tested, not from the smoke hook):
//   blocks: one file per block in forge/src/main/generated/assets/bibliocraft/blockstates/<id>.json (the datagen output; T16 regenerates it)
//   menus : every `MENUS.register("<id>"` in forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/init/BCMenus.java
//   screens (the non-menu ones): every class in client/screen/ declared `class <Name> extends Screen` (not a container screen); the log
//           names them by simple class name: `opened screen BigBookScreen`
//   node tools/infra/check-client-smoke.mjs --counts   prints how many of each the tree under test expects
export function expectedBlocks(root = repoRoot) {
  const d = path.join(root, 'forge/src/main/generated/assets/bibliocraft/blockstates');
  return fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, '')) : [];
}
export function expectedMenus(root = repoRoot) {
  const f = path.join(root, 'forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/init/BCMenus.java');
  return fs.existsSync(f) ? [...fs.readFileSync(f, 'utf8').matchAll(/MENUS\.register\("([a-z0-9_]+)"/g)].map((m) => m[1]) : [];
}
export function expectedScreens(root = repoRoot) {
  const d = path.join(root, 'forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/client/screen');
  if (!fs.existsSync(d)) return [];
  return fs.readdirSync(d).filter((f) => f.endsWith('.java')).flatMap((f) => [...fs.readFileSync(path.join(d, f), 'utf8').matchAll(/^public (?:final )?class (\w+) extends Screen\b/gm)].map((m) => m[1]));
}

const MISSING = /Missing (model|texture|blockstate)|Unable to (load|bake) model|Failed to load model|Missing sprite|Unable to parse (blockstate|model)|No model for|ModelBakery.*(?:error|Exception)/i;

export function judge(log, expected) {
  const p = [];
  const id = (x) => x.replace(/^bibliocraft:/, '');
  const placedIds = new Set([...log.matchAll(/\[bibliocraft-smoke\] placed block (\S+)/g)].map((m) => id(m[1])));
  const openedIds = new Set([...log.matchAll(/\[bibliocraft-smoke\] opened screen (\S+)/g)].map((m) => id(m[1])));
  const placed = [...log.matchAll(/\[bibliocraft-smoke\] placed block (\S+)/g)].length;
  const opened = [...log.matchAll(/\[bibliocraft-smoke\] opened screen (\S+)/g)].length;
  if (!expected || !expected.blocks.length || !expected.menus.length || !(expected.screens || []).length) p.push('an expected list is empty (no blockstates, BCMenus.java or client/screen classes to read)');
  else {
    const mb = expected.blocks.filter((b) => !placedIds.has(b));
    const mm = expected.menus.filter((m) => !openedIds.has(m));
    if (mb.length) p.push(`${mb.length} registered block(s) were never placed, first: ${mb.slice(0, 5).join(', ')}`);
    const ms = (expected.screens || []).filter((x) => !openedIds.has(x));
    if (ms.length) p.push(`${ms.length} non-menu screen(s) were never opened, first: ${ms.slice(0, 5).join(', ')}`);
    if (mm.length) p.push(`${mm.length} registered menu type(s) never had a screen opened, first: ${mm.slice(0, 5).join(', ')}`);
  }
  const done = log.match(/\[bibliocraft-smoke\] DONE blocks=(\d+) screens=(\d+)/);
  if (!done) p.push('no `[bibliocraft-smoke] DONE blocks=N screens=M` line (the run did not finish)');
  else {
    const [b, s] = [Number(done[1]), Number(done[2])];
    if (b === 0 || s === 0) p.push(`DONE reports ${b} blocks and ${s} screens: nothing was exercised`);
    if (b !== placed) p.push(`DONE says ${b} blocks but ${placed} "placed block" lines are in the log`);
    if (s !== opened) p.push(`DONE says ${s} screens but ${opened} "opened screen" lines are in the log`);
  }
  if (!/\[bibliocraft-smoke\] world saved/.test(log) || !/\[bibliocraft-smoke\] world reloaded/.test(log)) p.push('the world was not saved and reloaded');
  for (const [i, line] of log.split('\n').entries()) {
    if (MISSING.test(line)) p.push(`line ${i + 1}: missing model/texture/blockstate: ${line.trim().slice(0, 140)}`);
    else if (/\/ERROR\]|\bFATAL\b|^\s*at [\w.$]+\(.*\)|Exception[: ]|Crash report saved/.test(line)) p.push(`line ${i + 1}: error or exception: ${line.trim().slice(0, 140)}`);
    if (p.length > 15) { p.push('...more'); break; }
  }
  return p;
}

const argv = process.argv.slice(2);
const arg = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };

if (argv.includes('--control')) {
  const good = [
    '[12:00:01] [Render thread/INFO]: Loading mod bibliocraft',
    '[12:00:09] [Render thread/INFO] [bibliocraft-smoke] placed block bibliocraft:bookcase',
    '[12:00:09] [Render thread/INFO] [bibliocraft-smoke] placed block bibliocraft:clock',
    '[12:00:10] [Render thread/INFO] [bibliocraft-smoke] opened screen bibliocraft:bookcase',
    '[12:00:10] [Render thread/INFO] [bibliocraft-smoke] opened screen BigBookScreen',
    '[12:00:11] [Render thread/INFO] [bibliocraft-smoke] world saved',
    '[12:00:14] [Render thread/INFO] [bibliocraft-smoke] world reloaded',
    '[12:00:15] [Render thread/INFO] [bibliocraft-smoke] DONE blocks=2 screens=2',
  ].join('\n');
  const exp = { blocks: ['bookcase', 'clock'], menus: ['bookcase'], screens: ['BigBookScreen'] };
  if (judge(good, exp).length) { console.log('CONTROL FAILED precondition: the canned clean log does not pass\n' + judge(good, exp).join('\n')); process.exit(1); }
  const missing = good.replace('world saved', 'world saved\n[12:00:11] [Worker-Main-1/WARN]: Missing model for variant: bibliocraft:clock#facing=north');
  const tree = tmpDir('smoke-tree');
  let readersOk = false;
  try {
    const w = (rel, text) => { const f = path.join(tree, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
    for (const b of ['a', 'b', 'c']) w(`forge/src/main/generated/assets/bibliocraft/blockstates/${b}.json`, '{}');
    w('forge/src/main/generated/assets/bibliocraft/blockstates/readme.txt', 'x');
    const P = 'forge/src/main/java/com/github/minecraftschurlimods/bibliocraft';
    w(`${P}/init/BCMenus.java`, 'X.register("nope", 1); MENUS.register("one", a); MENUS.register("two_x", b);');
    w(`${P}/client/screen/AScreen.java`, 'public class AScreen extends Screen {}');
    w(`${P}/client/screen/BScreen.java`, 'public final class BScreen extends Screen {}');
    w(`${P}/client/screen/CScreen.java`, 'public class CScreen extends AbstractContainerScreen<M> {}');
    w(`${P}/client/screen/DScreen.java`, 'public abstract class DScreen extends Screen {}');
    readersOk = expectedBlocks(tree).length === 3 && expectedMenus(tree).length === 2 && expectedScreens(tree).join() === 'AScreen,BScreen';
  } finally { rmDir(tree); }
  const boom = good.replace('world saved', 'world saved\n[12:00:11] [Render thread/ERROR]: Exception ticking world\njava.lang.NullPointerException: x');
  process.exit(reportControl('check-client-smoke', [
    ['a canned log with one missing model is refused', judge(missing, exp).length > 0],
    ['a canned log with an exception is refused', judge(boom, exp).length > 0],
    ['a count mismatch (DONE says 3 blocks, 2 were placed) is refused', judge(good.replace('DONE blocks=2', 'DONE blocks=3'), exp).length > 0],
    ['a log with no DONE line is refused', judge(good.replace(/\n[^\n]*DONE[^\n]*$/, ''), exp).length > 0],
    ['a log with one registered block id missing (3 expected, 2 placed, counts consistent) is refused', judge(good, { ...exp, blocks: ['bookcase', 'clock', 'desk'] }).length > 0],
    ['a registered menu type that never had a screen opened is refused', judge(good, { ...exp, menus: ['bookcase', 'label'] }).length > 0],
    ['a non-menu screen (BigBookScreen) never opened is refused', judge(good.replace(/\n[^\n]*opened screen BigBookScreen/, '').replace('screens=2', 'screens=1'), exp).length > 0],
    ['the readers count a canned tree exactly (3 blockstates, 2 menus, 2 non-menu screens; a container screen and an abstract screen class are not counted)', readersOk],
    ['a log with no world reload is refused', judge(good.replace(/\n[^\n]*world reloaded[^\n]*/, ''), exp).length > 0],
  ], 9));
}
if (argv.includes('--counts')) { console.log(`EXPECTED ${expectedBlocks().length} blocks, ${expectedMenus().length} menus, ${expectedScreens().length} non-menu screens`); process.exit(0); }
const file = arg('--log') || (arg('--task') ? path.join(repoRoot, 'build', 'logs', `${arg('--task')}-runClient.log`) : null);
if (!file) { console.error('usage: node tools/infra/check-client-smoke.mjs (--task T19 | --log <file> | --control)'); process.exit(2); }
if (!fs.existsSync(file)) { console.log(`CLIENT SMOKE FAILED no log at ${path.relative(repoRoot, file)}`); process.exit(1); }
const log = fs.readFileSync(file, 'utf8');
const problems = judge(log, { blocks: expectedBlocks(), menus: expectedMenus(), screens: expectedScreens() });
if (problems.length) { console.log('CLIENT SMOKE FAILED\n' + problems.join('\n')); process.exit(1); }
const m = log.match(/DONE blocks=(\d+) screens=(\d+)/);
console.log(`CLIENT SMOKE OK ${m[1]} blocks, ${m[2]} screens (expected ${expectedBlocks().length} blocks, ${expectedMenus().length} menus, ${expectedScreens().length} non-menu screens)`);
