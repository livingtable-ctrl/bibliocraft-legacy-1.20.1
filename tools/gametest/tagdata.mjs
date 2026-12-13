// Tag data readers: collect tag JSON of several jars, resolve nested `#tag` references into item id sets.
// 1.21 folders are singular (data/<ns>/tags/item/...), 1.20.1 folders are plural (data/<ns>/tags/items/...).
export function collectTags(zips, folder) {
  const tags = new Map(); // "ns:path" -> { values: [...], replace }
  for (const z of zips) {
    for (const name of z.names()) {
      const m = new RegExp(`^data/([^/]+)/tags/${folder}/(.+)\\.json$`).exec(name);
      if (!m) continue;
      const json = JSON.parse(z.read(name).toString('utf8'));
      const id = `${m[1]}:${m[2]}`;
      const entry = tags.get(id) || { values: [], replace: false };
      if (json.replace) entry.values = [];
      for (const v of json.values || []) entry.values.push(typeof v === 'string' ? { id: v, required: true } : { id: v.id, required: v.required !== false });
      tags.set(id, entry);
    }
  }
  return tags;
}

// Resolve to a sorted array of ids. A `#ref` to a tag that does not exist is an error when required, ignored when optional.
export function resolveTag(tags, id, stack = []) {
  if (stack.includes(id)) throw new Error(`tag cycle ${[...stack, id].join(' -> ')}`);
  const entry = tags.get(id);
  if (!entry) throw new Error(`unknown tag ${id}`);
  const out = new Set();
  for (const v of entry.values) {
    if (v.id.startsWith('#')) {
      const ref = v.id.slice(1);
      if (!tags.has(ref)) { if (v.required) throw new Error(`tag ${id} requires missing tag ${ref}`); continue; }
      for (const x of resolveTag(tags, ref, [...stack, id])) out.add(x);
    } else out.add(v.id);
  }
  return [...out].sort();
}
