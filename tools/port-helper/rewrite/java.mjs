// Java source helpers: a same-length mask that blanks comments and literals, and the import statements of a file.

// Replace every comment, string literal, text block and char literal with spaces (newlines kept), so a regex over the mask finds code only.
export function mask(src) {
  const out = src.split('');
  const n = src.length;
  const blank = (a, b) => { for (let k = a; k < b; k++) if (out[k] !== '\n' && out[k] !== '\r') out[k] = ' '; };
  let i = 0;
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') {
      let j = i; while (j < n && src[j] !== '\n' && src[j] !== '\r') j++;
      blank(i, j); i = j;
    } else if (c === '/' && d === '*') {
      let j = src.indexOf('*/', i + 2); j = j < 0 ? n : j + 2;
      blank(i, j); i = j;
    } else if (c === '"' && src.startsWith('"""', i)) {
      let j = i + 3;
      while (j < n && !src.startsWith('"""', j)) j += src[j] === '\\' ? 2 : 1;
      j = Math.min(n, j + 3);
      blank(i, j); i = j;
    } else if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n && src[j] !== c && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1;
      j = Math.min(n, j + 1);
      blank(i, j); i = j;
    } else i++;
  }
  return out.join('');
}

// Import statements found on the mask: { start, end, isStatic, name (dotted, without `.*`), wild, nameStart, nameEnd }.
export function parseImports(masked) {
  const re = /(^|[;{}\s])import(\s+static)?\s+([A-Za-z_$][\w$]*(?:\s*\.\s*[A-Za-z_$][\w$]*)*)(\s*\.\s*\*)?\s*;/g;
  const out = [];
  let m;
  while ((m = re.exec(masked))) {
    const start = m.index + m[1].length;
    const end = m.index + m[0].length;
    const nameStart = masked.indexOf(m[3], start + 6);
    out.push({ start, end, isStatic: !!m[2], raw: m[3], name: m[3].replace(/\s+/g, ''), wild: !!m[4], nameStart, nameEnd: nameStart + m[3].length });
  }
  return out;
}

export function eolOf(src) { return src.includes('\r\n') ? '\r\n' : '\n'; }
