// The rewrite engine: one Java source in, one Java source out, plus what changed and what needs a person.
import { mask, parseImports, eolOf } from './java.mjs';
import { K3, K3_UNMAPPED_RE, K4, K4_FQ, MANUAL_NAMES } from './rules.mjs';

const lastSeg = (s) => s.slice(s.lastIndexOf('.') + 1);

export function rewriteSource(src, table) {
  const masked = mask(src);
  const imports = parseImports(masked);
  const edits = []; // { start, end, text, rule }
  const warnings = [];
  const nonStatic = imports.filter((i) => !i.isStatic && !i.wild);
  const have = new Map(nonStatic.map((i) => [lastSeg(i.name), i.name])); // simple name -> fqcn, as the file stands after K1
  const wildPkgs = new Set(imports.filter((i) => !i.isStatic && i.wild).map((i) => i.name));
  const lineOf = (pos) => src.slice(0, pos).split('\n').length;

  // K1: imports. A mapped class is renamed in place; a clash with another import of the same simple name is left for a person.
  const k1From = table.k1;
  const k1Prefix = (name) => { for (const from of k1From.keys()) if (name === from || name.startsWith(`${from}.`)) return from; return null; };
  for (const im of imports) {
    if (im.wild && !im.isStatic) {
      const nested = k1Prefix(im.name);
      if (nested) { warnings.push(`line ${lineOf(im.start)}: wildcard import of the nested types of ${lastSeg(nested)} (K1): replace it by single imports`); continue; }
      for (const from of k1From.keys()) {
        const pkg = from.slice(0, from.lastIndexOf('.'));
        if (pkg === im.name) { warnings.push(`line ${lineOf(im.start)}: wildcard import of ${im.name} may hide ${lastSeg(from)} (K1): replace it by single imports`); break; }
      }
      continue;
    }
    const cls = k1Prefix(im.name);
    if (!cls) {
      if (im.isStatic && (im.name === K4_FQ ? im.wild : new RegExp(`^${K4_FQ.replace(/\./g, '\\.')}\\.(${Object.keys(K4).join('|')})$`).test(im.name))) warnings.push(`line ${lineOf(im.start)}: static import of ResourceLocation factories (K4): bare calls are not rewritten`);
      continue;
    }
    if (im.raw !== im.name) { warnings.push(`line ${lineOf(im.start)}: ${im.name} not rewritten: whitespace or a comment inside the import name`); continue; }
    const to = k1From.get(cls);
    const simple = lastSeg(cls);
    const clash = nonStatic.find((o) => o !== im && lastSeg(o.name) === simple && o.name !== cls && o.name !== to);
    if (clash) { warnings.push(`line ${lineOf(im.start)}: ${im.name} not rewritten: another import named ${simple} exists (${clash.name})`); continue; }
    edits.push({ start: im.nameStart, end: im.nameStart + cls.length, text: to, rule: 'K1' });
    if (!im.isStatic && im.name === cls) have.set(simple, to);
  }

  // Which simple names the file can read as the vanilla class (single import or a wildcard of its package).
  const reads = (fq) => nonStatic.some((i) => i.name === fq) || wildPkgs.has(fq.slice(0, fq.lastIndexOf('.')));
  const needs = new Set();
  const dropIfUnused = new Set();

  // K3 constants and K4 factories, found on the mask (comments and literals are blanked).
  const used = (re) => { const out = []; let m; const rx = new RegExp(re, 'g'); while ((m = rx.exec(masked))) out.push(m); return out; };
  const k3Seen = new Set();
  for (const rule of K3) {
    const ms = used(`(?<![\\w.$])${rule.re}(?![\\w$])`);
    if (!ms.length) continue;
    for (const m of ms) k3Seen.add(m.index);
    if (!reads(rule.fq)) { warnings.push(`line ${lineOf(ms[0].index)}: ${rule.cls} constant not rewritten: ${rule.fq} is not imported`); continue; }
    for (const m of ms) {
      edits.push({ start: m.index, end: m.index + m[0].length, text: rule.to, rule: 'K3' });
      for (const n of rule.needs) needs.add(n);
    }
    if (rule.dropImportIfUnused) dropIfUnused.add(rule.fq);
  }
  for (const m of used(K3_UNMAPPED_RE.source)) {
    if (k3Seen.has(m.index)) continue;
    warnings.push(`line ${lineOf(m.index)}: ${m[0].replace(/\s+/g, '')} has no Seam Kit constant (K3): needs a person`);
  }
  const k4 = used(`(?<![\\w.$])ResourceLocation\\s*\\.\\s*(${Object.keys(K4).join('|')})(?=\\s*\\()`);
  if (k4.length) {
    if (!reads(K4_FQ)) warnings.push(`line ${lineOf(k4[0].index)}: ResourceLocation factory not rewritten: ${K4_FQ} is not imported`);
    else for (const m of k4) {
      edits.push({ start: m.index, end: m.index + m[0].length, text: `Ids.${K4[m[1]]}`, rule: 'K4' });
      needs.add('Ids');
    }
  }
  for (const m of used('(?<![\\w.$])ResourceLocation\\s*\\.\\s*tryBuild(?=\\s*\\()')) warnings.push(`line ${lineOf(m.index)}: ResourceLocation.tryBuild has no Seam Kit factory (K4): check it exists on 1.20.1`);

  for (const m of used('(?<![\\w.$])ResourceLocation\\s*::\\s*(fromNamespaceAndPath|parse|withDefaultNamespace)\\b')) warnings.push(`line ${lineOf(m.index)}: method reference ${m[0].replace(/\\s+/g, '')} (K4): needs a person`);
  for (const m of used(`(?<![\\w$])net\\s*\\.\\s*minecraft\\s*\\.\\s*resources\\s*\\.\\s*ResourceLocation\\s*\\.\\s*(${Object.keys(K4).join('|')})(?=\\s*\\()`)) warnings.push(`line ${lineOf(m.index)}: fully qualified ResourceLocation factory (K4): needs a person`);
  for (const rule of K3) for (const m of used(`(?<![\\w$])${rule.fq.slice(0, rule.fq.lastIndexOf('.')).replace(/\./g, '\\s*\\.\\s*')}\\s*\\.\\s*${rule.re}`)) warnings.push(`line ${lineOf(m.index)}: fully qualified ${rule.cls} constant (K3): needs a person`);
  for (const from of k1From.keys()) for (const m of used(`(?<![\\w$])${from.replace(/\./g, '\\s*\\.\\s*')}(?![\\w$])`)) if (!imports.some((i) => i.start <= m.index && m.index < i.end)) warnings.push(`line ${lineOf(m.index)}: fully qualified ${lastSeg(from)} (K1): needs a person`);

  // Names Seam Kit does not mirror one-to-one.
  for (const [name, why] of Object.entries(MANUAL_NAMES)) {
    const m = used(`(?<![\\w.$])${name}(?![\\w$])`)[0];
    if (m) warnings.push(`line ${lineOf(m.index)}: ${name}: ${why}`);
  }

  // Imports the new code needs (K3/K4 helpers, and K1 classes the Ingredient replacement uses).
  const add = [];
  const k1ByName = new Map([...k1From.values()].map((fq) => [lastSeg(fq), fq]));
  const finalHas = (name) => have.has(name);
  for (const name of [...needs].sort()) {
    const fq = table.helper.get(name) ?? k1ByName.get(name);
    if (!fq) { warnings.push(`no Seam Kit class for ${name} in the table`); continue; }
    if (finalHas(name)) { if (have.get(name) !== fq) warnings.push(`${name} is imported from ${have.get(name)}, not ${fq}: check the new code`); continue; }
    add.push(fq);
  }

  // Dropping an import whose class the K3 rewrite emptied of uses.
  for (const fq of dropIfUnused) {
    const im = nonStatic.find((i) => i.name === fq);
    if (!im) continue;
    const simple = lastSeg(fq);
    const blanked = masked.split('');
    const blank = (a, b) => { for (let p = a; p < b; p++) blanked[p] = ' '; };
    blank(im.start, im.end);
    for (const e of edits) if (e.rule === 'K3' && !e.dropImport) blank(e.start, e.end);
    const stillUsed = new RegExp(`(?<![\\w.$])${simple}(?![\\w$])`).test(blanked.join(''));
    if (!stillUsed) edits.push({ start: im.start, end: im.end, text: '', rule: 'K3', dropImport: true });
  }

  // Insert the new import lines after the last import, or after the package line.
  const eol = eolOf(src);
  if (add.length) {
    const kept = imports.filter((i) => !edits.some((e) => e.dropImport && e.start === i.start));
    const lastImport = kept.length ? kept[kept.length - 1].end : -1;
    if (lastImport >= 0) edits.push({ start: lastImport, end: lastImport, text: add.map((fq) => `${eol}import ${fq};`).join(''), rule: 'ADD' });
    else {
      const pk = /^[ \t]*package\s+[\w.\s]+;/m.exec(masked);
      if (pk) edits.push({ start: pk.index + pk[0].length, end: pk.index + pk[0].length, text: `${eol}${eol}${add.map((fq) => `import ${fq};`).join(eol)}`, rule: 'ADD' });
      else warnings.push('no import or package line: add the imports ' + add.join(', ') + ' by hand');
    }
  }

  // Apply. Edits never overlap; an import-drop also removes its line break.
  edits.sort((a, b) => a.start - b.start || a.end - b.end);
  let out = '';
  let pos = 0;
  const k = []; // output offsets of the K3/K4 replacements
  for (const e of edits) {
    out += src.slice(pos, e.start);
    if (e.rule === 'K3' || e.rule === 'K4') if (!e.dropImport) k.push(out.length);
    out += e.text;
    pos = e.end;
    if (e.dropImport) { const rest = /^[ \t]*\r?\n/.exec(src.slice(pos)); if (rest) pos += rest[0].length; }
  }
  out += src.slice(pos);
  const outLines = out.split(/\r?\n/);
  const lineStarts = [];
  { let o = 0; for (const l of out.split(/(?<=\n)/)) { lineStarts.push(o); o += l.length; } }
  const kLines = new Set();
  for (const off of k) {
    let lo = 0, hi = lineStarts.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (lineStarts[mid] <= off) lo = mid; else hi = mid - 1; }
    kLines.add(outLines[lo]);
  }
  const count = (r) => edits.filter((e) => e.rule === r && !e.dropImport).length;
  return { out, changes: { K1: count('K1'), K3: count('K3'), K4: count('K4') }, warnings, kLines, addedImports: add };
}
