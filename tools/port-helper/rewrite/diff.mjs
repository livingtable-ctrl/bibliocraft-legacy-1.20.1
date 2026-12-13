// A small line diff (LCS) printed in unified style; enough for the import and constant edits of this script.
export function unifiedDiff(name, a, b, context = 2) {
  const x = a.split(/\r?\n/), y = b.split(/\r?\n/);
  let s = 0;
  while (s < x.length && s < y.length && x[s] === y[s]) s++;
  let ex = x.length, ey = y.length;
  while (ex > s && ey > s && x[ex - 1] === y[ey - 1]) { ex--; ey--; }
  const n = ex - s, m = ey - s;
  const ops = []; // [' '|'-'|'+', line]
  for (let i = 0; i < s; i++) ops.push([' ', x[i]]);
  if (n * m <= 4e7) {
    const w = m + 1;
    const L = new Uint32Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) {
      L[i * w + j] = x[s + i] === y[s + j] ? L[(i + 1) * w + j + 1] + 1 : Math.max(L[(i + 1) * w + j], L[i * w + j + 1]);
    }
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (x[s + i] === y[s + j]) { ops.push([' ', x[s + i]]); i++; j++; }
      else if (L[(i + 1) * w + j] >= L[i * w + j + 1]) ops.push(['-', x[s + i++]]);
      else ops.push(['+', y[s + j++]]);
    }
    while (i < n) ops.push(['-', x[s + i++]]);
    while (j < m) ops.push(['+', y[s + j++]]);
  } else {
    for (let i = 0; i < n; i++) ops.push(['-', x[s + i]]);
    for (let j = 0; j < m; j++) ops.push(['+', y[s + j]]);
  }
  for (let i = ex; i < x.length; i++) ops.push([' ', x[i]]);
  const out = [`--- a/${name}`, `+++ b/${name}`];
  const show = new Array(ops.length).fill(false);
  ops.forEach(([t], k) => { if (t !== ' ') for (let d = -context; d <= context; d++) if (ops[k + d]) show[k + d] = true; });
  let ai = 1, bi = 1, k = 0;
  while (k < ops.length) {
    if (!show[k]) { if (ops[k][0] !== '+') ai++; if (ops[k][0] !== '-') bi++; k++; continue; }
    let e = k; while (e < ops.length && show[e]) e++;
    const hunk = ops.slice(k, e);
    const na = hunk.filter(([t]) => t !== '+').length, nb = hunk.filter(([t]) => t !== '-').length;
    out.push(`@@ -${ai},${na} +${bi},${nb} @@`);
    for (const [t, l] of hunk) out.push(t + l);
    ai += na; bi += nb; k = e;
  }
  return out.join('\n');
}
