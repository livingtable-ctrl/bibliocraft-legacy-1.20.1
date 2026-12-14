# Proposed gate change, batch M (T8; ruling R5-32)

T8 extended `codecs.mjs` and `ids.mjs` (standalone `// API-DIFF <row> vanished: <text>` marks, `BCRegistries.*` skipped when deriving ids, `// API-DIFF <row> absent: <NAME>` for an absent registry declaration, accepted differences printed as ACCEPTED-VANISH and ACCEPTED-ABSENT) and added six control cases: `codecs.vanishedCases()` (3) and `ids.derivedAndAbsentCases()` (3). They are counted in `selftest.mjs --extra`, so its count moves 40 to 46. `selftest.mjs --control` stays 11/11 (G2 of T6), `--unported` stays OK (4 tools). The two tools also run their own `--control`: codecs 5/5 (was 2/2), ids 4/4 (was 1/1); no ledger runs those two commands directly. The only gate text that changes is T6 G6. No T8 gate text changes.

Re-run to check: T6 G6 (`node tools/port-helper/compare/selftest.mjs --extra`, expect CONTROL OK extra 46/46), T6 G2 (`selftest.mjs --control`, CONTROL OK 11/11), T6 `selftest.mjs --unported` (UNPORTED TREE OK 4 tools); then regenerate the ledgers, update port/LEDGER-SHAS.txt and run `node tools/infra/check-port-docs.mjs`.

### 1. T6 G6 text and count (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
and a coverage run over a failed log are each refused (rulings R5-11 to R5-15, R5-18)', c: 'node tools/port-helper/compare/selftest.mjs --extra', e: '/CONTROL OK extra 40\\/40/'
````
After:
````text
and a coverage run over a failed log are each refused, and an unmarked vanished codec statement, a standalone vanished mark naming no upstream statement and an unmarked absent registry declaration are refused while a marked vanished statement and a marked absent declaration are accepted and listed, and an item id derived behind a BCRegistries holder resolves (rulings R5-11 to R5-15, R5-18, R5-32)', c: 'node tools/port-helper/compare/selftest.mjs --extra', e: '/CONTROL OK extra 46\\/46/'
````
