// T6 check-modpack-log: a modpack server log passes only if it reaches "Done", holds no ERROR line from bibliocraft or seamkit, and no tag
// conflict / unknown-tag warning that names bibliocraft (port/tests/COVERAGE.md section 6).
//   node tools/gametest/check-modpack-log.mjs --task T19 [--log <file>]     -> MODPACK LOG OK
//   node tools/gametest/check-modpack-log.mjs --control                      -> CONTROL OK check-modpack-log 2/2
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { reportControl, repoRoot } from '../port-helper/compare/lib.mjs';

export function judge(log) {
  const lines = [];
  const all = log.replace(/\r\n?/g, '\n').split('\n');
  if (!all.some((l) => /\bDone\b/.test(l))) lines.push('NO-DONE the log never reaches "Done"');
  all.forEach((l, i) => {
    const err = /\bERROR\b/.test(l) && /bibliocraft|seamkit/i.test(l);
    const tag = /\bWARN\b|WARNING/i.test(l) && /\btags?\b/i.test(l) && /bibliocraft/i.test(l);
    // vanilla tag errors are ERROR lines too ("Couldn't load tag bibliocraft:x ..."): a tag line naming bibliocraft at ERROR is caught above
    if (err) lines.push(`ERROR-LINE ${i + 1}: ${l.trim().slice(0, 140)}`);
    else if (tag) lines.push(`TAG-WARNING ${i + 1}: ${l.trim().slice(0, 140)}`);
  });
  return lines;
}

function controlCases() {
  const clean = '[12:00:00] [Server thread/INFO] [minecraft/MinecraftServer]: Done (3.2s)! For help, type "help"\n[12:00:01] [main/ERROR] [other_mod/X]: boom\n';
  const e = `${clean}[12:00:02] [Server thread/ERROR] [bibliocraft/Foo]: broke\n`;
  const t = `${clean}[12:00:02] [Server thread/WARN] [minecraft/TagLoader]: Tag bibliocraft:tool_rack_tools conflicts\n`;
  return [['a bibliocraft ERROR line is refused (clean log accepted)', judge(clean).length === 0 && judge(e).length > 0], ['a tag warning naming bibliocraft is refused', judge(t).length > 0]];
}

const argv = process.argv.slice(2);
const val = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : undefined; };
if (argv.includes('--control')) process.exit(reportControl('check-modpack-log', controlCases()));
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const task = val('task');
  const file = val('log') || (task ? path.join(repoRoot, 'build', 'logs', `${task}-runModpackGameTestServer.log`) : null);
  if (!file || !fs.existsSync(file)) { console.log('MODPACK LOG FAILED no log found (give --task T<n> or --log <file>)'); process.exit(1); }
  const r = judge(fs.readFileSync(file, 'utf8'));
  for (const l of r.slice(0, 30)) console.log(l);
  console.log(r.length === 0 ? 'MODPACK LOG OK' : `MODPACK LOG FAILED ${r.length} finding(s)`);
  process.exit(r.length === 0 ? 0 : 1);
}
