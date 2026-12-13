// T6 sprites: every GUI sprite of the 1.21.1 original (assets/bibliocraft/textures/gui/sprites/*.png, git 52b2346) exists in the port as a
// standalone texture (assets/bibliocraft/textures/gui/**, same file name) with the same bytes; 1.21's sprite atlas calls are gone.
//   node tools/port-helper/compare/sprites.mjs                      byte check only (also right for the unported tree)
//   node tools/port-helper/compare/sprites.mjs --owns-from <GATES.md>   byte check, plus no `.blitSprite(` / `getGuiSprites(` call in the owned Java files
//   node tools/port-helper/compare/sprites.mjs --plant               change one byte of one sprite in a temp copy; prints PLANTED CAUGHT
//   node tools/port-helper/compare/sprites.mjs --control
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { emit, javaList, ownedRels, ownsGlobs, parseArgs, portView, reportControl, rmDir, stripComments, tempUpstreamRoot, upstreamView } from './lib.mjs';

const DIR = 'src/main/resources/assets/bibliocraft/textures/gui/';
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

export function check(up, port, ownedJava) {
  const lines = [];
  const sprites = up.list().filter((r) => r.startsWith(`${DIR}sprites/`) && r.endsWith('.png'));
  const portPngs = port.list().filter((r) => r.startsWith(DIR) && r.endsWith('.png'));
  let ok = 0;
  for (const rel of sprites) {
    const want = sha(up.buf(rel));
    const name = path.posix.basename(rel);
    const hit = portPngs.filter((p) => path.posix.basename(p) === name);
    if (!hit.length) lines.push(`SPRITE-MISSING ${name}: no standalone texture under textures/gui/`);
    else if (!hit.some((p) => sha(port.buf(p)) === want)) lines.push(`SPRITE-BYTES ${name}: bytes differ from the 1.21.1 original`);
    else ok++;
  }
  if (ownedJava) {
    for (const rel of ownedJava) {
      const text = port.read(rel);
      if (text === null) continue;
      const src = stripComments(text);
      for (const m of src.matchAll(/\.\s*blitSprite\s*\(|\bgetGuiSprites\s*\(/g)) lines.push(`BLIT-LEFT ${rel.split('/').pop()}: ${m[0].replace(/\s/g, '')}`);
    }
  }
  return { lines, ok, total: sprites.length };
}

export function plantCase() {
  const up = upstreamView();
  const files = up.list().filter((r) => r.startsWith(`${DIR}sprites/`)).map((r) => `forge/${r}`);
  const root = tempUpstreamRoot(files.map((f) => f.replace(/^forge\//, '')));
  try {
    const clean = check(up, portView(root));
    const target = path.join(root, files[0]);
    const b = fs.readFileSync(target);
    b[b.length - 20] ^= 0xff;
    fs.writeFileSync(target, b);
    const bad = check(up, portView(root));
    return { clean, bad };
  } finally { rmDir(root); }
}

function main() {
  const a = parseArgs(process.argv.slice(2), ['owns-from', 'port-root']);
  if (a.flags.has('control')) { const r = plantCase(); return reportControl('sprites', [['a changed sprite byte', r.clean.lines.length === 0 && r.bad.lines.length > 0]]); }
  if (a.flags.has('plant')) { const r = plantCase(); const ok = r.clean.lines.length === 0 && r.bad.lines.length > 0; console.log(ok ? 'PLANTED CAUGHT' : 'PLANTED MISSED'); return ok ? 0 : 1; }
  const up = upstreamView();
  const port = portView(a.vals['port-root'] || undefined);
  let owned = null;
  if (a.vals['owns-from']) owned = ownedRels(ownsGlobs(a.vals['owns-from']), [...new Set([...javaList(up), ...javaList(port)])]);
  const r = check(up, port, owned);
  return emit(r.lines, r.lines.length === 0, `SPRITES OK ${r.ok}/${r.total}`, 'SPRITES');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main());
