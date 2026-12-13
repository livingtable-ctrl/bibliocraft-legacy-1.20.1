// The `c:` convention tags the 1.21.1 original uses, measured from git 52b2346 at call time:
//   generatedCTags()  every distinct `c:<path>` tag named in the generated data (a `#c:x` reference, a "tag": "c:x" ingredient, or a tag file of the mod)
//   codeConstants()   every `Tags.Items|Blocks|Fluids.X` constant used from the NeoForge `Tags` class (import-resolved: the mod's own BCTags are not counted)
import path from 'node:path';
import { git, UPSTREAM_BASE, upstreamView } from './lib.mjs';

export function generatedCTags() {
  const out = git(['grep', '-h', '-o', '-E', '(#|")c:[a-z0-9_/]+', UPSTREAM_BASE, '--', 'src/main/generated', 'src/main/resources'], { buffer: false });
  const tags = new Set();
  for (const l of out.split('\n')) { const m = /c:([a-z0-9_/]+)$/.exec(l.trim()); if (m) tags.add(`c:${m[1]}`); }
  return [...tags].sort();
}

export function codeConstants() {
  const up = upstreamView();
  const found = new Set();
  for (const rel of up.list().filter((r) => r.endsWith('.java'))) {
    const text = up.read(rel);
    const imports = /import\s+net\.neoforged\.neoforge\.common\.Tags\s*;/.test(text);
    if (!imports) continue;
    for (const m of text.matchAll(/(?<![A-Za-z0-9_.])Tags\.(Items|Blocks|Fluids)\.([A-Z][A-Z0-9_]*)\b/g)) found.add(`${m[1]}.${m[2]}`);
  }
  return [...found].sort();
}

export const UPSTREAM = UPSTREAM_BASE;
void path;

// tag-map.json read the way T4's loadTagMap reads it: a string entry is a target, a top-level portShipped list is port-shipped tags.
// Everything downstream sees only { target } or { portShipped: true } objects (plus the extra fields of an object entry).
import fs from 'node:fs';
export function readTagMap(file) {
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  const tags = {};
  for (const [k, v] of Object.entries(j.tags || {})) tags[k] = typeof v === 'string' ? { target: v } : v;
  for (const k of j.portShipped || []) tags[k] = { portShipped: true };
  return { tags };
}
