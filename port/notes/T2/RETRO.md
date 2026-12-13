# T2 retro (new lessons only)

- A regex built from a string with `replace(/\./g, ...)` needs one level of escaping; a doubled backslash made a warning that could never fire, and only a selftest case for that exact form would have caught it.
- Give every check a selftest case that plants its own fault (golden mutations, doctored table) from the start; the advisor's best findings were checks that could not fail.
- `TextDecoder` drops a leading BOM unless `ignoreBOM: true`; a fatal UTF-8 decode is the cheap way to refuse a non-UTF-8 file.
- Seam Kit's API-shape directory holds support stubs that are not copies; count and skip them explicitly, and refuse a stub that carries a copy header.
- Rules owned by other tasks (K2, K7, K8) leave import lines in the copies; list them with a count instead of hiding them.
