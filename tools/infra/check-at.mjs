// G7: the access transformer holds upstream's 8 entries plus the port's DispenserBlock.DISPENSER_REGISTRY line, each as
// class + SRG member name, and each SRG name resolves in the Forge 47 mappings the build downloaded
// (forge/build/moddev/artifacts/namedToIntermediate.tsrg). --control: a Mojang-named member line is refused.
import fs from 'node:fs';
import path from 'node:path';
import { git, read, repoRoot, reportControl, UPSTREAM_BASE } from './lib.mjs';

const AT = 'forge/src/main/resources/META-INF/accesstransformer.cfg';
const UPSTREAM_AT = 'src/main/resources/META-INF/accesstransformer.cfg';
const TSRG = 'forge/build/moddev/artifacts/namedToIntermediate.tsrg';

export function parseAt(text) {
  const entries = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) continue;
    const m = /^(public(?:-f)?|protected(?:-f)?|private(?:-f)?|default(?:-f)?)\s+(\S+)\s+(.+)$/.exec(line);
    if (!m) { entries.push({ bad: raw }); continue; }
    const cls = m[2].replace(/\./g, '/');
    const member = m[3].trim();
    const mm = /^([A-Za-z0-9_$<>]+)\s*(\(.*)?$/.exec(member);
    entries.push({ modifier: m[1], cls, name: mm ? mm[1] : member, desc: mm && mm[2] ? mm[2] : null });
  }
  return entries;
}

// tsrg: class sections "named intermediate", members indented "name [desc] srg" (named names are Mojang names).
export function loadMappings(text) {
  const classes = new Map();
  let cur = null;
  for (const raw of text.split(/\r?\n/)) {
    if (!raw) continue;
    if (raw[0] !== '\t') { const p = raw.split(' '); cur = { fields: new Map(), methods: [] }; classes.set(p[0], cur); continue; }
    const p = raw.trim().split(' ');
    if (p.length === 2) cur.fields.set(p[0], p[1]);
    else if (p.length === 3) cur.methods.push({ name: p[0], desc: p[1], srg: p[2] });
  }
  return classes;
}

const isSrg = (n) => /^(m|f)_\d+_$/.test(n);

export function validate(atText, mappings, upstreamAtText) {
  const problems = [];
  const entries = parseAt(atText);
  const real = entries.filter((e) => !e.bad);
  entries.filter((e) => e.bad).forEach((e) => problems.push(`unparseable line: ${e.bad}`));
  if (real.length !== 9) problems.push(`expected 9 entries, found ${real.length}`);
  for (const e of real) {
    if (!isSrg(e.name)) { problems.push(`${e.cls} ${e.name}: member is not an SRG name (m_/f_)`); continue; }
    const c = mappings.get(e.cls);
    if (!c) { problems.push(`${e.cls}: class not in the mappings`); continue; }
    const hit = e.name.startsWith('f_') ? [...c.fields.values()].includes(e.name) : c.methods.some((m) => m.srg === e.name && (!e.desc || m.desc === e.desc));
    if (!hit) problems.push(`${e.cls} ${e.name}${e.desc || ''}: does not resolve in the Forge 47 mappings`);
  }
  // upstream's 8 entries, translated through the mappings, must all be present
  const up = parseAt(upstreamAtText).filter((e) => !e.bad);
  for (const u of up) {
    const c = mappings.get(u.cls);
    let srg = null;
    if (c) {
      if (u.desc) srg = (c.methods.find((m) => m.name === u.name && m.desc === u.desc) || {}).srg;
      else srg = c.fields.get(u.name) || (c.methods.find((m) => m.name === u.name) || {}).srg;
    }
    if (!srg) { problems.push(`upstream entry ${u.cls} ${u.name}: not found in the mappings`); continue; }
    if (!real.some((e) => e.cls === u.cls && e.name === srg && e.modifier === u.modifier)) problems.push(`upstream entry ${u.cls} ${u.name} (${srg}) missing from the AT or with another modifier`);
  }
  if (up.length !== 8) problems.push(`upstream AT has ${up.length} entries, expected 8`);
  const dispenser = mappings.get('net/minecraft/world/level/block/DispenserBlock');
  const dispSrg = dispenser && dispenser.fields.get('DISPENSER_REGISTRY');
  if (!real.some((e) => e.cls === 'net/minecraft/world/level/block/DispenserBlock' && e.name === dispSrg && e.modifier === 'public')) problems.push('the port\'s own DispenserBlock.DISPENSER_REGISTRY line is missing');
  return problems;
}

if (process.argv.includes('--control')) {
  // self-contained canned mapping: the control must not depend on the build having run
  const canned = [
    'net/minecraft/data/tags/IntrinsicHolderTagsProvider net/minecraft/data/tags/IntrinsicHolderTagsProvider',
    '\ttag (Lnet/minecraft/tags/TagKey;)Lnet/minecraft/data/tags/IntrinsicHolderTagsProvider$IntrinsicTagAppender; m_206424_',
    'net/minecraft/data/tags/ItemTagsProvider net/minecraft/data/tags/ItemTagsProvider',
    '\tblockTags f_126528_', '\ttagsToCopy f_273814_',
    'net/minecraft/world/level/block/entity/BaseContainerBlockEntity net/minecraft/world/level/block/entity/BaseContainerBlockEntity',
    '\tlockKey f_58621_',
    'net/minecraft/world/level/block/entity/BeaconBlockEntity net/minecraft/world/level/block/entity/BeaconBlockEntity',
    '\tlockKey f_58655_',
    'net/minecraft/world/level/block/entity/LecternBlockEntity net/minecraft/world/level/block/entity/LecternBlockEntity',
    '\tpageCount f_59529_', '\tsetPage (I)V m_59532_',
    'net/minecraft/data/recipes/RecipeProvider net/minecraft/data/recipes/RecipeProvider',
    '\tgetName ()Ljava/lang/String; m_6055_',
    'net/minecraft/world/level/block/DispenserBlock net/minecraft/world/level/block/DispenserBlock',
    '\tDISPENSER_REGISTRY f_52661_', '',
  ].join('\n');
  const maps = loadMappings(canned);
  const upstream = git(['show', `${UPSTREAM_BASE}:${UPSTREAM_AT}`]);
  const good = read(AT);
  const baseOk = validate(good, maps, upstream).length === 0;
  const mojangProblems = validate(good.replace('f_59529_', 'pageCount'), maps, upstream);
  process.exit(reportControl('check-at', [
    ['the real AT passes against the canned mappings (precondition)', baseOk],
    ['a Mojang-named member line is refused', mojangProblems.some((p) => p.includes('not an SRG name'))],
  ]));
} else {
  const tsrg = path.join(repoRoot, TSRG);
  if (!fs.existsSync(tsrg)) { console.log(`AT FAILED mappings not found at ${TSRG}; run the build first (tools/run-gradle.mjs --task T1 :forge:createMinecraftArtifacts)`); process.exit(1); }
  const problems = validate(read(AT), loadMappings(fs.readFileSync(tsrg, 'utf8')), git(['show', `${UPSTREAM_BASE}:${UPSTREAM_AT}`]));
  if (problems.length) { console.log('AT FAILED\n' + problems.join('\n')); process.exit(1); }
  console.log('AT OK 9 entries (8 upstream renamed to SRG names, 1 port line), each resolved in the Forge 47 mappings');
}
