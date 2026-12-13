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
