// T6 codecs: every Codec / MapCodec / StreamCodec definition of the port is the 1.21.1 original (git 52b2346) line for line,
// apart from statements marked `API-DIFF <ref>`.
//   node tools/port-helper/compare/codecs.mjs --all | --owns-from <GATES.md>
//   node tools/port-helper/compare/codecs.mjs --list <file>          print the codec statements of one upstream file
//   node tools/port-helper/compare/codecs.mjs --plant <forge/src/... file>   change one field name in a temp copy; prints PLANTED CAUGHT
//   node tools/port-helper/compare/codecs.mjs --control
//
// A "codec statement" is a statement (text between `;`, `{`, `}` at bracket depth 0, comments removed, whitespace collapsed) that holds
// a codec building token (Codec<, MapCodec<, StreamCodec<, RecordCodecBuilder, StreamCodec., ByteBufCodecs., ExtraCodecs., Codec.,
// fieldOf(, optionalFieldOf(). Imports are not statements. Per file, the multiset of upstream statements must equal the port's.
//
// A port statement that differs must carry `API-DIFF <ref>` in a comment on one of its lines or on the line above it:
//   <ref> = an AD-<id> row id of port/API-DELTA.md, or `<section heading> / <API name>` of seamkit/NOTES/api-differences.md
//   (written `API-DIFF <Heading text> / <API name>`; the heading must exist in that file and the API name must occur in its section).
// A bare `API-DIFF` and a ref that names no row are refused. Upstream statements that vanish need at least one marked statement of the
// port in the same file (a marked rewrite); with no marked statement, a vanished definition is a failure.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { emit, javaList, lineOf, matchClose, maskJava, ownedRels, ownsGlobs, parseArgs, plantEdit, portView, repoRoot, reportControl, rmDir, stripComments, tempPortRoot, tempUpstreamRoot, upstreamView, norm } from './lib.mjs';

const TOKEN = /\bCodecUtil\s*\.\s*(?:en|de)code(?:Nbt|Json)\b|\bRecordCodecBuilder\b|\bStreamCodec\s*[.<]|\bByteBufCodecs\s*\.|\bExtraCodecs\s*\.|\bCodec\s*[.<]|\bMapCodec\s*[<.]|\bfieldOf\s*\(|\boptionalFieldOf\s*\(|\bStreamCodec\b/;

export function statements(text) {
  const src = stripComments(text);
  const masked = maskJava(src);
  const out = [];
  let start = 0, depth = 0;
  const push = (from, to) => {
    const raw = src.slice(from, to);
    const body = raw.replace(/\s+/g, ' ').trim();
    if (!body || /^(import|package)\b/.test(body)) return;
    if (!TOKEN.test(masked.slice(from, to)) && !TOKEN.test(body)) return;
    out.push({ text: body, from, to });
  };
  for (let i = 0; i < masked.length; i++) {
    const c = masked[i];
    if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (depth === 0 && (c === ';' || c === '{' || c === '}')) { push(start, i + 1); start = i + 1; }
  }
  void matchClose;
  return out;
}

// ---- API-DIFF marks -------------------------------------------------------------------------------------------------
export function loadRefs(root = repoRoot) {
  const ids = new Set();
  const deltaP = path.join(root, 'port', 'API-DELTA.md');
  if (fs.existsSync(deltaP)) for (const m of norm(fs.readFileSync(deltaP, 'utf8')).matchAll(/^\|\s*(AD-[A-Z]+\d+)\s*\|/gm)) ids.add(m[1]);
  const sections = new Map();
  for (const cand of [path.join(root, '..', '..', '..', 'seamkit', 'NOTES', 'api-differences.md'), path.join(root, '..', '..', 'seamkit', 'NOTES', 'api-differences.md')]) {
    if (!fs.existsSync(cand)) continue;
    const text = norm(fs.readFileSync(cand, 'utf8'));
    const parts = text.split(/^(#{1,6}\s+.*)$/m);
    for (let i = 1; i < parts.length; i += 2) sections.set(parts[i].replace(/^#+\s+/, '').trim().toLowerCase(), parts[i + 1] || '');
    break;
  }
  return { ids, sections };
}

export function checkMark(refText, refs) {
  const ref = refText.trim();
  if (!ref) return 'bare API-DIFF mark (no row named)';
  const id = /^(AD-[A-Z]+\d+)\b/.exec(ref);
  if (id) return refs.ids.has(id[1]) ? null : `API-DIFF ${id[1]} names no API-DELTA row`;
  const parts = ref.split('/').map((s) => s.trim());
  if (parts.length >= 2) {
    const sec = refs.sections.get(parts[0].toLowerCase());
    if (sec === undefined) return `API-DIFF section "${parts[0]}" not found in api-differences.md`;
    const api = parts.slice(1).join('/').trim();
    return api && sec.includes(api) ? null : `API-DIFF API "${api}" not found in section "${parts[0]}"`;
  }
  return `API-DIFF "${ref}" is neither an AD- row id nor "<section> / <API>"`;
}

export const accepted = [];
const normLine = (s) => s.replace(/\s+/g, ' ').trim();

// A mark on a line (or on the line directly above it) covers the run of changed lines that starts there.
function markAt(rawLines, ln) {
  for (const l of [ln, ln - 1]) {
    const m = /API-DIFF\b([^\n*]*)/.exec(rawLines[l - 1] || '');
    // cond: a `vanished:` line accounts for an upstream statement only; it is never the mark of the statement below it
    if (m && !/\bvanished:/.test(m[1])) return m[1].replace(/\*\/.*$/, '').trim();
  }
  return null;
}

export function checkFile(upText, portText, refs, label) {
  const lines = [];
  const upSts = statements(upText);
  const portSts = statements(portText);
  const upCount = new Map();
  for (const s of upSts) upCount.set(s.text, (upCount.get(s.text) || 0) + 1);
  const vanished = new Map(upCount);
  const diffs = [];
  for (const s of portSts) {
    if (vanished.get(s.text) > 0) { vanished.set(s.text, vanished.get(s.text) - 1); continue; }
    diffs.push(s);
  }
  const rawLines = portText.split('\n');
  const strippedUp = stripComments(upText);
  const strippedPort = stripComments(portText);
  // the upstream lines of the statements that vanished: what a changed port line is compared against
  const goneTexts = new Set([...vanished].filter(([, n]) => n > 0).map(([k]) => k));
  const goneLines = new Set();
  for (const s of upSts) if (goneTexts.has(s.text)) for (const l of strippedUp.slice(s.from, s.to).split('\n')) goneLines.add(normLine(l));
  let marked = 0;
  for (const s of diffs) {
    const first = lineOf(strippedPort, s.from + Math.max(0, strippedPort.slice(s.from, s.to).search(/\S/)));
    const last = lineOf(strippedPort, s.to);
    const pl = strippedPort.split('\n');
    let runMark = null, ok = true, any = false;
    for (let ln = first; ln <= last; ln++) {
      const txt = normLine(pl[ln - 1] || '');
      if (!txt) { runMark = null; continue; }
      if (goneLines.has(txt)) { runMark = null; continue; }
      any = true;
      const own = markAt(rawLines, ln);
      if (own !== null) runMark = own;
      if (runMark === null) { lines.push(`CODEC-CHANGED ${label}:${ln}: ${txt.slice(0, 150)}`); ok = false; break; }
      const bad = checkMark(runMark, refs);
      if (bad) { lines.push(`BAD-MARK ${label}:${ln}: ${bad}`); ok = false; break; }
    }
    if (ok && any) marked++;
    if (ok && !any) {
      // every line exists upstream but the statement differs: lines re-ordered, merged or split. In a record codec a swap of two
      // same-typed fields swaps the constructor arguments on decode, so it needs a mark like any other change.
      const m = markAt(rawLines, first);
      const bad = m === null ? 'no API-DIFF mark' : checkMark(m, refs);
      if (bad) { lines.push(`CODEC-REORDERED ${label}:${first}: statement re-orders upstream lines (${bad})`); ok = false; } else marked++;
    }
  }
  // a mark that names no row is a fault wherever it sits
  rawLines.forEach((l, i) => { const m = /API-DIFF\b([^\n*]*)/.exec(l); if (m && !/\bvanished:/.test(m[1])) { const bad = checkMark(m[1].replace(/\*\/.*$/, '').trim(), refs); if (bad && !lines.some((x) => x.startsWith(`BAD-MARK ${label}:${i + 1}`))) lines.push(`BAD-MARK ${label}:${i + 1}: ${bad}`); } });
  // cond: a standalone `// API-DIFF <ref> vanished: <text>` line accounts for one vanished upstream statement that contains <text>; it stays listed (ACCEPTED-VANISH)
  rawLines.forEach((l, i) => {
    const m = /API-DIFF\s+(.+?)\s+vanished:\s*(.+?)\s*(?:\*\/)?\s*$/.exec(l);
    if (!m) return;
    const bad = checkMark(m[1], refs);
    if (bad) { lines.push(`BAD-MARK ${label}:${i + 1}: ${bad}`); return; }
    // cond: the text must match exactly one vanished upstream statement (none or several is refused), and the waived statement is printed
    const hits = [...vanished].filter(([k, n]) => n > 0 && k.includes(m[2]));
    if (hits.length !== 1) { lines.push(`BAD-MARK ${label}:${i + 1}: vanished: matches ${hits.length} vanished upstream statements, it must match exactly one`); return; }
    const hit = hits[0];
    vanished.set(hit[0], hit[1] - 1);
    accepted.push(`ACCEPTED-VANISH ${label}:${i + 1} (${m[1]}): ${hit[0].slice(0, 140)}`);
  });
  const gone = [...vanished].filter(([, n]) => n > 0).reduce((acc, [, n]) => acc + n, 0);
  if (gone > marked) lines.push(`CODEC-MISSING ${label}: ${gone - marked} upstream codec statement(s) vanished with no marked rewrite, e.g. ${[...vanished].find(([, n]) => n > 0)[0].slice(0, 140)}`);
  return lines;
}

export function check(up, port, rels, refs) {
  const lines = [];
  let compared = 0;
  for (const rel of rels) {
    const ut = up.read(rel);
    if (ut === null) continue;
    const upSts = statements(ut);
    const pt = port.read(rel);
    const label = rel.replace(/^src\/main\/java\/com\/github\/minecraftschurlimods\/bibliocraft\//, '');
    if (pt === null) { if (upSts.length) lines.push(`CODEC-MISSING ${label}: file absent, ${upSts.length} codec statement(s)`); continue; }
    if (!upSts.length && !statements(pt).length) continue;
    compared++;
    lines.push(...checkFile(ut, pt, refs, label));
  }
  return { lines, compared };
}

function plantFault(file, refs) {
  const rel = file.replace(/\\/g, '/').replace(/^forge\//, '');
  const root = tempPortRoot([`forge/${rel}`]);
  try {
    const up = upstreamView();
    const sts = statements(up.read(rel) || '');
    const target = sts.find((s) => /(?:fieldOf|optionalFieldOf)\(\s*"/.test(s.text)) || sts[0];
    if (!target) return { err: `no codec statement in ${path.basename(rel)}` };
    plantEdit(root, `forge/${rel}`, (t) => {
      const m = /((?:fieldOf|optionalFieldOf)\(\s*")([^"]*)"/.exec(t);
      if (m) return t.replace(m[0], `${m[1]}${m[2]}_planted"`);
      return t.replace(/Codec</, 'Codec /*planted*/ <');
    });
    const r = check(up, portView(root), [rel], refs);
    return { caught: r.lines.length > 0 };
  } finally { rmDir(root); }
}

const SAMPLE = 'src/main/java/com/github/minecraftschurlimods/bibliocraft/content/clock/ClockTrigger.java';

// two adjacent field lines of a record codec swapped, no mark: CODEC-REORDERED
export function reorderCase() {
  const up = upstreamView();
  const t = up.read('src/main/java/com/github/minecraftschurlimods/bibliocraft/content/bigbook/WrittenBigBookContent.java');
  const L = t.split('\n');
  const i = L.findIndex((l, k) => /fieldOf\(/.test(l) && /fieldOf\(/.test(L[k + 1] || ''));
  if (i < 0) return ['a swapped codec field order', false];
  [L[i], L[i + 1]] = [L[i + 1], L[i]];
  const lines = checkFile(t, L.join('\n'), loadRefs(), 'x');
  return ['a swapped codec field order', checkFile(t, t, loadRefs(), 'x').length === 0 && lines.some((l) => l.startsWith('CODEC-REORDERED'))];
}

// cond: a vanished upstream codec statement with no mark fails; a standalone vanished: mark naming it passes and stays listed; one naming nothing fails
export function vanishedCases() {
  const refs = loadRefs();
  const up = 'class A {\n static final Codec<String> X = Codec.STRING;\n static final Codec<Integer> Y = Codec.INT;\n}\n';
  const gone = 'class A {\n static final Codec<Integer> Y = Codec.INT;\n}\n';
  accepted.length = 0;
  const none = checkFile(up, gone, refs, 'x');
  const ok = checkFile(up, gone + '// API-DIFF AD-N1 vanished: Codec<String> X\n', refs, 'x');
  const listed = accepted.length === 1;
  const bad = checkFile(up, gone + '// API-DIFF AD-N1 vanished: Codec<Long> Q\n', refs, 'x');
  // cond: one vanished mark above a new changed statement waives X only; Y (also vanished) still fails, and the mark is not the changed statement's mark
  const up3 = 'class A {\n static final Codec<String> X = Codec.STRING;\n static final Codec<Integer> Y = Codec.INT;\n}\n';
  const dbl = checkFile(up3, 'class A {\n // API-DIFF AD-N1 vanished: Codec<String> X\n static final Codec<Long> Z = Codec.LONG;\n}\n', refs, 'x');
  const ambiguous = checkFile(up3, 'class A {\n // API-DIFF AD-N1 vanished: =\n}\n', refs, 'x');
  accepted.length = 0;
  return [['a vanished mark doubling as the mark of the next statement', dbl.some((l) => l.startsWith('CODEC-MISSING') || l.startsWith('CODEC-CHANGED'))], ['a vanished mark matching several upstream statements', ambiguous.some((l) => l.startsWith('BAD-MARK'))], ['a vanished codec statement without a mark', none.some((l) => l.startsWith('CODEC-MISSING'))], ['a vanished codec statement with a standalone mark', ok.length === 0 && listed], ['a vanished mark naming no upstream statement', bad.some((l) => l.startsWith('BAD-MARK'))]];
}

export function controlCases() {
  const refs = loadRefs();
  const up = upstreamView();
  const rel = SAMPLE;
  const root = tempUpstreamRoot([rel]);
  const cases = [];
  try {
    const clean = check(up, portView(root), [rel], refs);
    const m = /((?:fieldOf|optionalFieldOf)\(\s*")([^"]*)"/.exec(up.read(rel));
    if (!m) throw new Error('control sample has no field name');
    plantEdit(root, `forge/${rel}`, (t) => t.replace(m[0], `${m[1]}${m[2]}_planted"`));
    const changed = check(up, portView(root), [rel], refs);
    cases.push(['a changed codec field name without API-DIFF', clean.lines.length === 0 && changed.lines.length > 0]);
    // the same change with a valid mark passes, the mark naming no row fails
    plantEdit(root, `forge/${rel}`, (t) => t.replace(`${m[1]}${m[2]}_planted"`, `/* API-DIFF AD-N1 */ ${m[1]}${m[2]}_planted"`));
    const okMark = check(up, portView(root), [rel], refs);
    plantEdit(root, `forge/${rel}`, (t) => t.replace('API-DIFF AD-N1', 'API-DIFF AD-ZZ99'));
    const badMark = check(up, portView(root), [rel], refs);
    plantEdit(root, `forge/${rel}`, (t) => t.replace('API-DIFF AD-ZZ99', 'API-DIFF'));
    const bare = check(up, portView(root), [rel], refs);
    cases.push(['an API-DIFF mark naming no row', okMark.lines.length === 0 && badMark.lines.some((l) => l.startsWith('BAD-MARK')) && bare.lines.some((l) => l.startsWith('BAD-MARK'))]);
  } finally { rmDir(root); }
  return cases;
}

function main() {
  const a = parseArgs(process.argv.slice(2), ['owns-from', 'plant', 'list', 'port-root']);
  const refs = loadRefs();
  if (a.flags.has('control')) return reportControl('codecs', [...controlCases(), ...vanishedCases()]);
  if (a.vals.plant) {
    const r = plantFault(a.vals.plant, refs);
    if (r.err) { console.log(`PLANT ERROR ${r.err}`); return 1; }
    console.log(r.caught ? 'PLANTED CAUGHT' : 'PLANTED MISSED');
    return r.caught ? 0 : 1;
  }
  const up = upstreamView();
  if (a.vals.list) {
    for (const s of statements(up.read(a.vals.list.replace(/\\/g, '/').replace(/^forge\//, '')) || '')) console.log(s.text);
    return 0;
  }
  const port = portView(a.vals['port-root'] || undefined);
  let rels;
  if (a.vals['owns-from']) rels = ownedRels(ownsGlobs(a.vals['owns-from']), javaList(up));
  else if (a.flags.has('all')) rels = javaList(up);
  else { console.log('usage: --all | --owns-from <GATES.md> | --plant <file> | --control'); return 2; }
  const r = check(up, port, rels, refs);
  for (const l of accepted) console.log(l);
  return emit(r.lines, r.lines.length === 0, `CODECS OK ${r.compared} files with codec statements compared, ${rels.length} owned`, 'CODECS');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main());
