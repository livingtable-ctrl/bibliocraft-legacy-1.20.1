// A small Java method-declaration finder (T3): comments and string/char literals are blanked first, then every `name(` that is a declaration
// (a return type before it, a body or `;` after the parameters) is returned. Calls, `new X(`, `return f(x);` and `x.f(...)` are not declarations.
const KEYWORDS = new Set(['return', 'new', 'throw', 'else', 'case', 'assert', 'yield', 'do', 'instanceof', 'in', 'extends', 'implements', 'super', 'this']);

export function blank(src) {
  let out = '';
  for (let i = 0; i < src.length;) {
    const c = src[i], n = src[i + 1];
    if (c === '/' && n === '/') { while (i < src.length && src[i] !== '\n') { out += ' '; i++; } }
    else if (c === '/' && n === '*') { const e = src.indexOf('*/', i + 2); const end = e < 0 ? src.length : e + 2; out += src.slice(i, end).replace(/[^\n]/g, ' '); i = end; }
    else if (src.startsWith('"""', i)) { const e = src.indexOf('"""', i + 3); const end = e < 0 ? src.length : e + 3; out += src.slice(i, end).replace(/[^\n]/g, ' '); i = end; }
    else if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < src.length && src[j] !== c && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1;
      const end = Math.min(j + 1, src.length);
      out += c + src.slice(i + 1, end - 1).replace(/[^\n]/g, ' ') + (src[j] === c ? c : '');
      i = end;
    } else { out += c; i++; }
  }
  return out;
}

function matchClose(s, open, o, c) {
  let depth = 0;
  for (let i = open; i < s.length; i++) { if (s[i] === o) depth++; else if (s[i] === c && --depth === 0) return i; }
  return -1;
}

export function splitTop(s) {
  const parts = []; let depth = 0, cur = '';
  for (const ch of s) {
    if (ch === '<' || ch === '(' || ch === '[') depth++;
    else if (ch === '>' || ch === ')' || ch === ']') depth--;
    if (ch === ',' && depth === 0) { parts.push(cur); cur = ''; } else cur += ch;
  }
  if (cur.trim()) parts.push(cur);
  return parts;
}

function stripGenerics(t) {
  let out = '', depth = 0;
  for (const ch of t) { if (ch === '<') depth++; else if (ch === '>') depth--; else if (depth === 0) out += ch; }
  return out;
}

// "final @Nullable net.minecraft.core.HolderLookup.Provider provider" -> "Provider"
export function paramType(p) {
  let s = p.replace(/@[\w.]+(\s*\([^)]*\))?/g, ' ').replace(/\bfinal\b/g, ' ');
  s = stripGenerics(s).replace(/\s*\.\.\.\s*/g, '[] ').replace(/\s+/g, ' ').trim();
  const m = /^(.*?)\s*([A-Za-z_$][\w$]*)(\s*\[\s*\])*$/.exec(s);
  if (!m) return s;
  let type = m[1].trim() + (m[3] ? '[]' : '');
  type = type.replace(/\s*\.\s*/g, '.').replace(/\s*\[\s*\]/g, '[]');
  const dims = (type.match(/(\[\])+$/) || [''])[0];
  const base = type.slice(0, type.length - dims.length).split('.').pop();
  return base + dims;
}

export function findDeclarations(raw) {
  const s = blank(raw);
  const decls = [];
  const re = /([A-Za-z_$][\w$]*)\s*\(/g;
  for (let m; (m = re.exec(s));) {
    const name = m[1];
    if (KEYWORDS.has(name) || ['if', 'for', 'while', 'switch', 'catch', 'synchronized', 'try'].includes(name)) continue;
    // what stands before the name
    let b = m.index - 1;
    while (b >= 0 && /\s/.test(s[b])) b--;
    if (b < 0) continue;
    let prev = s[b];
    if (prev === '>') {
      const lt = matchOpenAngle(s, b);
      if (lt < 0) continue; // an arrow or a comparison, not a generic type
      let q = lt - 1; while (q >= 0 && /\s/.test(s[q])) q--;
      if (q >= 0 && s[q] === '.') continue; // x.<T>f(...)
      prev = 'type';
    } else if (prev === ']') prev = 'type';
    else if (/[\w$]/.test(prev)) {
      let a = b; while (a >= 0 && /[\w$]/.test(s[a])) a--;
      const word = s.slice(a + 1, b + 1);
      if (KEYWORDS.has(word)) continue;
      prev = 'type';
    } else continue;
    if (prev !== 'type') continue;
    const open = m.index + m[0].length - 1;
    const close = matchClose(s, open, '(', ')');
    if (close < 0) continue;
    let k = close + 1;
    while (k < s.length && /\s/.test(s[k])) k++;
    if (s.startsWith('throws', k)) { while (k < s.length && s[k] !== '{' && s[k] !== ';') k++; }
    if (s[k] !== '{' && s[k] !== ';') continue;
    // return type: the word before the name, generics dropped
    let r = b;
    if (s[r] === '>') r = matchOpenAngle(s, r) - 1;
    while (r >= 0 && /\s/.test(s[r])) r--;
    let e = r + 1; while (r >= 0 && /[\w$.\[\]]/.test(s[r])) r--;
    const ret = s.slice(r + 1, e).split('.').pop();
    const params = splitTop(s.slice(open + 1, close)).map(paramType);
    decls.push({ name, ret, params, index: m.index });
  }
  return decls;
}

function matchOpenAngle(s, gt) {
  if (s[gt - 1] === '-') return -1;
  let depth = 0;
  for (let i = gt; i >= 0; i--) {
    if (s[i] === '>') depth++;
    else if (s[i] === '<') { if (--depth === 0) return /^[\w\s,.?<>\[\]&$@]*$/.test(s.slice(i, gt + 1)) ? i : -1; }
    else if (!/[\w\s,.?\[\]&$@]/.test(s[i])) return -1;
  }
  return -1;
}

// Every call or declaration `name(...)` of the text with its top-level arguments (balanced brackets, comments and strings blanked): [{ index, args }].
export function callArgs(raw, name) {
  const s = blank(raw), out = [];
  const re = new RegExp('\\b' + name + '\\s*\\(', 'g');
  for (let m; (m = re.exec(s));) {
    const open = m.index + m[0].length - 1;
    const close = matchClose(s, open, '(', ')');
    if (close < 0) continue;
    out.push({ index: m.index, args: splitTop(s.slice(open + 1, close)).map((a) => a.trim()) });
  }
  return out;
}
