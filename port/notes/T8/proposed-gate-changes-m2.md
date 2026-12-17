# Proposed gate change, batch M2 (T8; review findings F3 and F4)

The Opus review found two gaps in the batch M tool changes: a standalone `vanished:` mark also served as the mark of the statement below it and could match several upstream statements; an `absent:` mark was honoured for any derived registry fact, not only BCRegistries. Both are fixed in codecs.mjs and ids.mjs with three new control cases counted in `selftest.mjs --extra`: it moves 46 to 49. `--control` stays 11/11, `--unported` stays OK. Only T6 G6 changes. Re-run: T6 G6 (expect CONTROL OK extra 49/49), T6 G2 (11/11), `selftest.mjs --unported`, check-port-docs.

### 1. T6 G6 text and count (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
and an item id derived behind a BCRegistries holder resolves (rulings R5-11 to R5-15, R5-18, R5-32)', c: 'node tools/port-helper/compare/selftest.mjs --extra', e: '/CONTROL OK extra 46\\/46/'
````
After:
````text
an item id derived behind a BCRegistries holder resolves, a vanished mark never serves as the mark of the statement below it, a vanished mark matching several upstream statements is refused, and an absent mark on a tag constant is refused (rulings R5-11 to R5-15, R5-18, R5-32, review of T8)', c: 'node tools/port-helper/compare/selftest.mjs --extra', e: '/CONTROL OK extra 49\\/49/'
````
