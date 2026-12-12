// G6: mods.toml, gradle.properties, forge/build.gradle and README.md carry the owner's answers Q1-Q3, Q5, Q7 and the
// Seam Kit / Forge / Minecraft ranges. --control: four planted faults are refused.
import { read, parseGradleProps, reportControl } from './lib.mjs';

const REPO = 'https://github.com/livingtable-ctrl/bibliocraft-legacy-1.20.1';

export function validate({ mods, props, build, readme }) {
  const p = [];
  const expand = (s) => s.replace(/\$\{(\w+)\}/g, (m, k) => (k in props ? props[k] : m));
  const toml = expand(mods);
  const get = (key) => { const m = new RegExp(`^\\s*${key}\\s*=\\s*(?:"([^"]*)"|'''([\\s\\S]*?)''')`, 'm').exec(toml); return m ? (m[1] ?? m[2]) : null; };
  if (get('modId') !== 'bibliocraft') p.push(`modId is ${get('modId')}, expected bibliocraft (Q1)`);
  if (props.mod_id !== 'bibliocraft') p.push('gradle.properties mod_id is not bibliocraft');
  if (get('displayName') !== 'Bibliocraft Legacy') p.push('displayName is not "Bibliocraft Legacy" (Q2)');
  if (!/Unofficial 1\.20\.1 port/.test(get('description') || '')) p.push('description lacks "Unofficial 1.20.1 port" (Q2)');
  if (get('version') !== '1.20.1-1.6.6-port.1') p.push(`version is ${get('version')}, expected 1.20.1-1.6.6-port.1 (Q5)`);
  if (props.version !== '1.20.1-1.6.6-port.1') p.push('gradle.properties version is not 1.20.1-1.6.6-port.1');
  if (get('license') !== 'MIT') p.push('license is not MIT');
  if (get('issueTrackerURL') !== `${REPO}/issues`) p.push(`issueTrackerURL is ${get('issueTrackerURL')}, expected ${REPO}/issues (Q3)`);
  if (get('displayURL') !== REPO) p.push(`displayURL is ${get('displayURL')}, expected ${REPO} (Q3)`);
  if (/MinecraftschurliMods\/Bibliocraft-Legacy\/issues|curseforge\.com/i.test(toml.replace(/credits[^\n]*/, ''))) p.push('mods.toml points at upstream, not at the port repository');
  for (const need of ['Nuchaz', 'MinecraftschurliMods']) if (!(get('credits') || '').includes(need)) p.push(`credits lack ${need}`);
  for (const need of ['IchHabeHunger54', 'Minecraftschurli']) if (!(get('authors') || '').includes(need)) p.push(`authors lack ${need}`);
  const dep = (id) => { const m = new RegExp(`\\[\\[dependencies\\.bibliocraft\\]\\]\\s*\\nmodId\\s*=\\s*"${id}"([\\s\\S]*?)(?=\\n\\[\\[|$)`).exec(toml); return m ? m[1] : null; };
  const check = (id, range) => {
    const d = dep(id);
    if (!d) { p.push(`no dependency block for ${id}`); return; }
    if (!new RegExp(`mandatory\\s*=\\s*true`).test(d)) p.push(`${id} is not mandatory`);
    if (!new RegExp(`side\\s*=\\s*"BOTH"`).test(d)) p.push(`${id} is not side BOTH`);
    const r = /versionRange\s*=\s*"([^"]*)"/.exec(d);
    if (!r || r[1] !== range) p.push(`${id} versionRange is ${r ? r[1] : 'missing'}, expected ${range}`);
  };
  check('forge', '[47.4,)');
  check('minecraft', '[1.20.1,1.20.2)');
  check('seamkit', '[0.1,0.2)');
  if (props.seamkit_version_range !== '[0.1,0.2)') p.push(`gradle.properties seamkit_version_range is ${props.seamkit_version_range}`);
  if (!/jarJar\([\s\S]*?strictly\s+seamkit_version_range/.test(build)) p.push('jarJar does not use seamkit_version_range');
  if (!/Unofficial/i.test(readme) || !/unofficial port/i.test(readme)) p.push('README does not say the port is unofficial');
  if (!/Nuchaz/.test(readme)) p.push('README does not credit Nuchaz');
  if (!/MinecraftschurliMods\/Bibliocraft-Legacy/.test(readme)) p.push('README does not credit upstream');
  if (!/do(es)? not carry over to the official 1\.21\.1 mod/i.test(readme)) p.push('README lacks the Q7 statement (contents do not carry over to the official 1.21.1 mod)');
  return p;
}

export function load() {
  return { mods: read('forge/src/main/resources/META-INF/mods.toml'), props: parseGradleProps(read('gradle.properties')), build: read('forge/build.gradle'), readme: read('README.md') };
}

if (process.argv.includes('--control')) {
  const base = load();
  const mut = (f) => { const c = { ...base, props: { ...base.props } }; f(c); return validate(c); };
  if (validate(base).length) { console.log('CONTROL FAILED precondition: the real metadata does not pass'); process.exit(1); }
  process.exit(reportControl('check-metadata', [
    ['an upstream issue-tracker link is refused', mut((c) => { c.mods = c.mods.replace(/issueTrackerURL = "[^"]*"/, 'issueTrackerURL = "https://github.com/MinecraftschurliMods/Bibliocraft-Legacy/issues"'); }).some((x) => x.includes('issueTrackerURL'))],
    ['a wrong mod id is refused', mut((c) => { c.props.mod_id = 'bibliocraft_legacy'; }).some((x) => x.includes('mod_id') || x.includes('modId'))],
    ['a version without the port suffix is refused', mut((c) => { c.props.version = '1.20.1-1.6.6'; }).some((x) => x.includes('version'))],
    ['a wrong seamkit range is refused', mut((c) => { c.props.seamkit_version_range = '[0.1,1.0)'; }).some((x) => x.includes('seamkit'))],
  ], 4));
} else {
  const problems = validate(load());
  if (problems.length) { console.log('METADATA FAILED\n' + problems.join('\n')); process.exit(1); }
  console.log('METADATA OK mods.toml, gradle.properties, jarJar range and README carry Q1-Q3, Q5, Q7');
}
