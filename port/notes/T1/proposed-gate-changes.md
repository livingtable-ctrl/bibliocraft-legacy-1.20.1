# Proposed gate changes, revision 12 (T1; answers coordination/reviews/T1-proposal-round11.md)
T1 edits no ledger, PLAN, generator or LEDGER-SHAS file. The coordinator applies section 1 under R18, runs make-ledgers, runs `check-plan shas --write` (one 26-entry file, copied to port/), re-runs plan/GATES.md and copies the regenerated files to port/.

**How verified:** every "before" below occurs exactly once in its file (checked on the live files). I applied all 19 edits to a throw-away copy of plan/ in a temp folder: `node --check` passed; make-ledgers wrote 22 ledgers; the tightened `--check` printed LEDGERS IN SYNC 22; `make-ledgers --control` printed CONTROL OK make-ledgers 4/4; `check-plan shas --write` wrote **26 entries** (LEDGER SHAS OK 26 files); the stage-A checks passed as in earlier revisions (lint 22/22, owns, controls 22/22, fields 32.2, paths, control 7/7, effort +8.2). The real plan/ and port/ files were not touched.

The text to find is the generator source (JavaScript string escapes: `\\s` for `\s`, `\'` for `'`). The ledger text is rendered from it.

## 0. Things the coordinator must know before applying
- **Gate numbers change (R3-d accepted).** T1: the four new gates are G17-G20, TIMELOG becomes **G21** and the advisor review **G22** (G17 and G18 today). T18: the new modpack gate is **G10**, TIMELOG moves from G10 to **G11** and the review from G11 to **G12**. check-review's header comment now says "the last gate of every ledger: G22 in T1, G12 in T18".
- **Which port/ files regeneration replaces:** port/PLAN.md, port/tasks/T1-bootstrap/GATES.md, T18-integration/GATES.md, T19-ingame-check/GATES.md, T20-package/GATES.md, and port/LEDGER-SHAS.txt. API-DELTA.md, tools/measure-delta.mjs and the other 18 ledgers are unchanged.
- **port/LEDGER-SHAS.txt, stated exactly:** 23 lines today, **26 after**. Four existing ledger lines get a new sha (T1, T18, T19, T20); three lines are new (PLAN.md, API-DELTA.md, tools/measure-delta.mjs); 19 are unchanged (18 other ledgers and tests/COVERAGE.md). The plan and port copies are one identical file: edit 15 adds the three names to check-plan's `shas` file list, so `check-plan shas --write` writes all 26 entries; the path is `tools/measure-delta.mjs` relative to `plan/` (it exists at plan/tools/measure-delta.mjs) and relative to `port/`. Edit 16 updates the stage-A G10 text (a change to plan/GATES.md; its EXPECT `LEDGER SHAS OK` is unchanged and the output now reads `LEDGER SHAS OK 26 files`).
- **T1's copy carries non-generated content:** ticked boxes and `EVIDENCE:` lines written by gate-check runs. Regeneration resets them to `[ ]` and `EVIDENCE: pending` (R3-e accepted; check-port-docs normalises exactly those two things). After the copy I run the full reverify under GRADLE, then `redact-evidence`.
- **check-port-docs needs 26 entries** and fails on today's 23-line file, so G16 stays red until the file lands.

## 1. Edits

### 1. T1 pd (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
pd: 2.25, claims: 'gradle',
  scope: 'Create the port repository
````
After:
````text
pd: 3.25, claims: 'gradle',
  scope: 'Create the port repository
````

### 2. G8 text (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
so the jar sha alone cannot catch it)'
````
After:
````text
so the jar sha alone cannot catch it); a sample that adds to a run\'s `additionalRuntimeClasspath` must fail part 2 the same way; any other task (T18) runs the same check on the full compiled tree under its own claim, so its control runs Gradle as that task with nothing excluded and asserts the jar holds .class files; the dev jar and the reobfuscated release jar are both hashed, and `--task T1` builds the resources-only jar'
````

### 3. G8 EXPECT (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
CONTROL OK check-modpack-isolation 2\\/2/'
````
After:
````text
CONTROL OK check-modpack-isolation 4\\/4/'
````

### 4. G12 (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
ignores the planted foreign one', c: 'node tools/owned-errors.mjs --control', e: 'CONTROL OK owned-errors 2/2'
````
After:
````text
ignores the planted foreign one, and refuses a log in which compileJava did not run', c: 'node tools/owned-errors.mjs --control', e: 'CONTROL OK owned-errors 3/3'
````

### 5. G13 CHECK (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
c: 'node tools/infra/scan-paths.mjs && node tools/infra/scan-paths.mjs --control'
````
After:
````text
c: 'node tools/infra/redact-evidence.mjs && node tools/infra/scan-paths.mjs && node tools/infra/scan-paths.mjs --control'
````

### 6. G14 (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
planted unredacted fields are caught', c: 'node tools/infra/redact-evidence.mjs --check && node tools/infra/redact-evidence.mjs --control', e: '/REDACTION OK[\\s\\S]*CONTROL OK redact-evidence/'
````
After:
````text
planted unredacted cwd fields are caught, and a username planted in a non-cwd field (shell=, path=) is neither masked by redaction nor passes the check, because `--check` scans every field of every evidence line with the needles scan-paths uses', c: 'node tools/infra/redact-evidence.mjs && node tools/infra/redact-evidence.mjs --check && node tools/infra/redact-evidence.mjs --control', e: '/REDACTION OK[\\s\\S]*CONTROL OK redact-evidence 3\\/3/'
````

### 7. G16 + 4 new T1 gates (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
PLAN.md, API-DELTA.md, tests/COVERAGE.md and every task ledger byte-identical to the coordinator-accepted copies listed with their sha256 in port/LEDGER-SHAS.txt; planted fault: a ledger copy with one changed byte is refused', c: 'node tools/infra/check-port-docs.mjs && node tools/infra/check-port-docs.mjs --control', e: '/PORT DOCS OK[\\s\\S]*CONTROL OK check-port-docs/' },
````
After:
````text
PLAN.md, API-DELTA.md, tools/measure-delta.mjs, tests/COVERAGE.md and every task ledger byte-identical to the coordinator-accepted copies listed with their sha256 in port/LEDGER-SHAS.txt (26 entries are required); planted faults: a ledger copy with one changed byte is refused, a LEDGER-SHAS.txt without the tools/measure-delta.mjs line is refused (expected 26), a 26-line file in which the PLAN.md, API-DELTA.md, measure-delta or COVERAGE line is replaced by a duplicate is refused with its own message, a hashed ../outside.md line in place of the COVERAGE line is refused, a 27-line file (a listed 23rd ledger) is refused, a junk line is refused, a path listed twice is refused, a ledger on disk that is not listed is refused, a listed ledger missing from disk is refused, a PLAN.md shrunk below 100 bytes is refused, a hashed tasks/../GATES.md line in place of a deleted ledger is refused, and a deleted ledger replaced by a hashed T99 ledger is refused by the PLAN dispatch-table check, and a PLAN.md without its dispatch markers is refused (16 cases); the mutation sweep removes each of the 13 marked conditions of the check in a temp copy and every mutant must make the control fail (its own control: a no-op marker is MISSED, zero markers, a wrong --expect, a failing unmutated control and a hanging mutant all fail)', c: 'node tools/infra/check-port-docs.mjs && node tools/infra/check-port-docs.mjs --control && node tools/infra/mutation-sweep.mjs tools/infra/check-port-docs.mjs --expect 13 && node tools/infra/mutation-sweep.mjs --control', e: '/PORT DOCS OK 26 files[\\s\\S]*CONTROL OK check-port-docs 16\\/16[\\s\\S]*MUTATION SWEEP OK 13\\/13 mutants caught[\\s\\S]*CONTROL OK mutation-sweep 6\\/6/' },
    { t: 'server-boot exists and can fail: its log check passes a canned clean Forge boot log and a canned NeoForge-style 47.1 boot log (`--neoforge 47.1`), and refuses a log with one client class loaded, a log that never reaches `Done` and a log that is not a NeoForge 47.1 server under `--neoforge 47.1`; the EULA rule has planted faults too: with MINECRAFT_EULA unset the eula writer refuses and no eula.txt appears in a temp server folder, the working directory or the repo root, with it set to true the file is written into that folder only; SEAM_CLAIMS_DIR moves the TEST SERVER claim folder; a boot log with a planted home path is masked before it is saved (the saved file has 0 hits) and saving is refused when a hit is left; the real boot (T18) needs the TEST SERVER claim and MINECRAFT_EULA=true set by the owner, and T1 runs no server', c: 'node tools/infra/server-boot.mjs --control', e: 'CONTROL OK server-boot 9/9' },
    { t: 'ci-status exists and can fail: on canned GitHub API answers a green run with a GameTest step passes, and a failed check run, a commit with no check runs (never pushed), a commit whose every check is skipped (no success) and a green run without a GameTest step (`--require-gametests`) are each refused', c: 'node tools/infra/ci-status.mjs --control', e: 'CONTROL OK ci-status 4/4' },
    { t: 'check-client-smoke exists and can fail: it reads build/logs/<task>-runClient.log under the contract (`[bibliocraft-smoke] placed block <id>`, `opened screen <id>`, `world saved`, `world reloaded`, `DONE blocks=N screens=M`), compares the placed block ids with the block list (the file names in forge/src/main/generated/assets/bibliocraft/blockstates/), the opened menu screens with the menu types registered in BCMenus.java and the opened non-menu screens (named by simple class name) with the client/screen classes declared `extends Screen`, and on canned logs passes the clean one and refuses a missing model, an exception, a DONE count that disagrees with the lines, a missing DONE line, a missing world reload, one registered block id missing (counts consistent), a menu type never opened and a non-menu screen never opened; the three expected-list readers (blockstate files, BCMenus.java, client/screen classes declared `extends Screen`) are run on a canned tree with a known count (an abstract screen class and a container screen are not counted), and `--counts` on the real tree prints the three counts', c: 'node tools/infra/check-client-smoke.mjs --counts && node tools/infra/check-client-smoke.mjs --control', e: '/EXPECTED 947 blocks, 11 menus, 9 non-menu screens[\\s\\S]*CONTROL OK check-client-smoke 9\\/9/' },
    { t: 'check-jar exists and can fail: on canned jar trees it passes a good one and refuses each of: LICENSE_<mod name> removed, a class that calls a Mojang-named member of a net.minecraft class directly or through the mod\'s own subclass (read from the class-file constant pool; the tsrg lookup keys on owner, name and descriptor and resolves inherited members through the class chain), a local user path inside an entry, a wrong modId and a wrong displayName; DyeColor.values(), a name that collides across owners and a field the mod class declares itself (ToggleableSlot.container shadowing Slot.container) pass, while a method the mod class overrides is still refused while a private one and a static one pass; `--sums` passes a matching SHA256SUMS and refuses a changed file; a jar made with the JDK jar tool round-trips and the zip reader reads it', c: 'node tools/infra/check-jar.mjs --control', e: 'CONTROL OK check-jar 17/17' },
````

### 8. T18 NeoForge gate text (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
{ t: 'a NeoForge 47.1.x dedicated server with the Forge jar boots to "Done" (load check only)', c: 'node tools/infra/server-boot.mjs --task T18 --neoforge 47.1', e: 'SERVER BOOT OK neoforge 47.1'
````
After:
````text
{ t: 'a NeoForge 47.1.x dedicated server with the Forge jar boots to "Done" (load check only); the checker itself writes the real boot log, with any username or local path masked and none left, to the fixed path port/reports/integration/neoforge-47.1-boot.log, and the second command judges that saved copy; if the judge misses on the real log, T18 sends the coordinator an R18 request and never edits the checker', c: 'node tools/infra/server-boot.mjs --task T18 --neoforge 47.1 && node tools/infra/server-boot.mjs --log port/reports/integration/neoforge-47.1-boot.log --neoforge 47.1', e: '/SERVER BOOT OK neoforge 47\\.1[\\s\\S]*SERVER BOOT OK neoforge 47\\.1/'
````

### 9. T18 new gate (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
e: '/CI OK \\d+\\/\\d+ checks, gametests passed/' },
````
After:
````text
e: '/CI OK \\d+\\/\\d+ checks, gametests passed/' },
    { t: 'the modpack hook stays isolated on the full compiled tree: with a sample forge/modpack.gradle present, the built dev jar and the reobfuscated release jar (sha256), the runtimeClasspath and the classpaths of the four non-modpack runs are identical with and without `-Pbibliocraft.modpack`, and the default build prints `modpack hook: off`; the control runs Gradle as T18 with nothing excluded, asserts the jars hold .class files, and the planted faults still fail', c: 'node tools/infra/check-modpack-isolation.mjs --task T18 && node tools/infra/check-modpack-isolation.mjs --task T18 --control', e: '/modpack hook: off[\\s\\S]*MODPACK HOOK ISOLATED jar, runtimeClasspath, 4 run classpaths[\\s\\S]*CONTROL OK check-modpack-isolation 4\\/4/' },
````

### 10. T19 G2 (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
fails on a canned log with one missing model and one exception', c: 'node tools/infra/check-client-smoke.mjs --control', e: 'CONTROL OK 2/2'
````
After:
````text
fails on a canned log with one missing model, one exception, a count mismatch, a missing DONE line, a missing world reload, a registered block id never placed, a menu type never opened and a non-menu screen never opened, and each expected-list reader (blocks, menus, non-menu screens) counting a canned tree exactly, an abstract screen class and a container screen not counted', c: 'node tools/infra/check-client-smoke.mjs --control', e: 'CONTROL OK check-client-smoke 9/9'
````

### 11. T20 G2 (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
planted faults: check-jar fails on temp jars with LICENSE removed, a Mojang-named class, and a planted local path', c: 'node tools/infra/check-jar.mjs --control', e: 'CONTROL OK 3/3'
````
After:
````text
planted faults: check-jar passes a good jar and fails on temp jars with the LICENSE removed, a class that calls a Mojang-named member, a planted local path, a wrong modId and a wrong displayName; the tsrg lookup matches on owner, name and descriptor, so DyeColor.values() and a name that collides across owners pass; a Mojang-named call through the mod\'s own subclass is refused; a field the mod class declares itself passes while the same reference with no declaring class is refused; a method the mod class overrides is refused while a private one and a static one pass; --sums passes a matching file and refuses a changed one; a jar built with the JDK jar tool round-trips and the zip reader reads it', c: 'node tools/infra/check-jar.mjs --control', e: 'CONTROL OK check-jar 17/17'
````

### 12. PLAN effort row (`ports/bibliocraft/plan/PLAN.md`)
Before:
````text
| Toolchain (2) | T1 (2.25) | +0.25 | JEI, Buzzier Bees and Blueprint dependencies, four run configurations with the test source set, and a planted-fault control on every T1 check |
````
After:
````text
| Toolchain (2) | T1 (3.25) | +1.25 | JEI, Buzzier Bees and Blueprint dependencies, four run configurations with the test source set, a planted-fault control on every T1 check, and the four checkers later tasks run (server-boot, ci-status, check-client-smoke, check-jar), written here so no task judges itself |
````

### 13. PLAN range (`ports/bibliocraft/plan/PLAN.md`)
Before:
````text
Range: 29-33.5 pd.
````
After:
````text
Range: 30-34.5 pd.
````

### 14. check-plan plant (`ports/bibliocraft/plan/tools/check-plan.mjs`)
Before:
````text
'| +0.25 | JEI', '| +0.5 | JEI'
````
After:
````text
'| +1.25 | JEI', '| +1.5 | JEI'
````

### 15. check-plan shas file list (R3-c) (`ports/bibliocraft/plan/tools/check-plan.mjs`)
Before:
````text
files = rows.map((r) => r.ledger).concat(['tests/COVERAGE.md']);
````
After:
````text
files = rows.map((r) => r.ledger).concat(['tests/COVERAGE.md', 'PLAN.md', 'API-DELTA.md', 'tools/measure-delta.mjs']);
````

### 16. plan/GATES.md stage-A G10 text (`ports/bibliocraft/plan/GATES.md`)
Before:
````text
G10: LEDGER-SHAS.txt holds the sha256 of every task ledger and of the frozen tests/COVERAGE.md as handed to the coordinator
````
After:
````text
G10: LEDGER-SHAS.txt holds the sha256 of every task ledger, of the frozen tests/COVERAGE.md and of PLAN.md, API-DELTA.md and tools/measure-delta.mjs (26 entries) as handed to the coordinator
````

### 17. make-ledgers --check compares content (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
  if (check) { if (!fs.existsSync(p)) { drift++; console.error('missing ' + p); } }
````
After:
````text
  if (check) { if (driftOf(fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null, want)) { drift++; console.error('missing or differs from the task data: ' + p); } }
````

### 18. make-ledgers: --control spawns --check on a temp plan copy (`ports/bibliocraft/plan/tools/make-ledgers.mjs`)
Before:
````text
const check = process.argv.includes('--check');
````
After:
````text
const driftOf = (have, want) => have === null || have !== want;
if (process.argv.includes('--control')) {
  // runs `--check` itself (a child process, cwd = a temp root holding a copy of the plan) on a clean copy and on three mutated copies
  const os = await import('node:os');
  const { fileURLToPath } = await import('node:url');
  const { spawnSync } = await import('node:child_process');
  const self = fileURLToPath(import.meta.url);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mkled-'));
  const results = [];
  try {
    const copy = () => {
      const root = fs.mkdtempSync(path.join(tmp, 'c-'));
      const dst = path.join(root, PLAN_DIR);
      fs.mkdirSync(dst, { recursive: true });
      fs.cpSync(path.join(PLAN_DIR, 'tasks'), path.join(dst, 'tasks'), { recursive: true });
      fs.copyFileSync(path.join(PLAN_DIR, 'PLAN.md'), path.join(dst, 'PLAN.md'));
      return { root, dst, ledger: path.join(dst, 'tasks', T[0].dir, 'GATES.md'), plan: path.join(dst, 'PLAN.md') };
    };
    const exitOf = (c) => spawnSync(process.execPath, [self, '--check'], { cwd: c.root, encoding: 'utf8' }).status;
    let c = copy();
    results.push(['a clean copy of the plan passes --check (exit 0)', exitOf(c) === 0]);
    c = copy(); { const b = fs.readFileSync(c.ledger); b[2] ^= 0x20; fs.writeFileSync(c.ledger, b); } // one byte changed in place, same length
    results.push(['one byte changed in one ledger fails --check (exit 1)', exitOf(c) === 1]);
    c = copy(); fs.rmSync(c.ledger);
    results.push(['one ledger deleted fails --check (exit 1)', exitOf(c) === 1]);
    c = copy();
    const text = fs.readFileSync(c.plan, 'utf8');
    const at = text.indexOf(T[0].title, text.indexOf('<!-- dispatch:start -->'));
    fs.writeFileSync(c.plan, text.slice(0, at) + (text[at] === 'x' ? 'y' : 'x') + text.slice(at + 1)); // same length
    results.push(['one byte changed in the PLAN dispatch table fails --check (exit 1)', exitOf(c) === 1]);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  for (const [name, ok] of results) console.log((ok ? 'ok   ' : 'FAIL ') + name);
  const good = results.every(([, ok]) => ok);
  console.log((good ? 'CONTROL OK make-ledgers ' : 'CONTROL FAILED make-ledgers ') + results.filter(([, ok]) => ok).length + '/' + results.length);
  process.exit(good ? 0 : 1);
}
const check = process.argv.includes('--check');
````

### 19. plan/GATES.md stage-A G9 (`ports/bibliocraft/plan/GATES.md`)
Before:
````text
agree with it
  CHECK: node ports/bibliocraft/plan/tools/make-ledgers.mjs --check
  EXPECT: LEDGERS IN SYNC
````
After:
````text
agree with it, byte for byte; planted faults (the control runs --check on a temp copy of the plan): a clean copy passes, and one changed byte in a ledger, a deleted ledger and one changed byte in the PLAN dispatch table each fail
  CHECK: node ports/bibliocraft/plan/tools/make-ledgers.mjs --check && node ports/bibliocraft/plan/tools/make-ledgers.mjs --control
  EXPECT: /LEDGERS IN SYNC[\s\S]*CONTROL OK make-ledgers 4\/4/
````

## 2. What the checkers now do (all re-run; controls print these exact strings)
| Checker | Control line | Notes |
|---|---|---|
| owned-errors | `CONTROL OK owned-errors 3/3` | refuses a log in which compileJava did not run |
| check-modpack-isolation | `CONTROL OK check-modpack-isolation 4/4` | `--task` real; the control runs Gradle under TASK; for a task other than T1 it asserts every recorded argument list has no `-x`, ran as that task, and the dev jar holds .class files; any non-T1 task also hashes the one reobfuscated release jar. f2 now matches the exact string "the built jar differs". The T18 path is untested here (T1's tree does not compile) and fails closed |
| redact-evidence | `CONTROL OK redact-evidence 3/3` | `--check` scans every field of every evidence line |
| check-port-docs | `CONTROL OK check-port-docs 16/16` | thirteen conditions, each on its own line marked `// cond:<name>`: count (!== 26), named-PLAN, named-API-DELTA, named-measure-delta, named-COVERAGE, planned (the listed ledger set must equal the ledger column of the listed PLAN.md dispatch table, both ways; the same markers and row filter as check-plan.mjs, the ledger being the last column, which is its c[10]), foreign (a listed path that is neither a named file nor tasks/<dir>/GATES.md, <dir> limited to letters, digits, _ and -; so ., .. and the like are refused), format (an unparseable line), duplicate (a path listed twice, case-insensitive), unlisted (a tasks/*/GATES.md on disk that is not listed), missing, sha, doc. Sixteen cases (new: 14 a hashed tasks/../GATES.md line in place of a deleted ledger; 15 a deleted ledger replaced by a hashed T99 ledger; 16 a PLAN.md without its dispatch markers, sha updated, must give exactly the no-dispatch-table message), each requiring its own exact message. The G16 CHECK now also runs `mutation-sweep.mjs ... --expect 13` (13/13 mutants caught, section 2a) and `mutation-sweep.mjs --control` (6/6) |
| mutation-sweep | `CONTROL OK mutation-sweep 6/6` | copies the checker folder to an os.tmpdir() folder, removes one marked line at a time, a mutant that passes, hangs (timeout) or prints nothing is MISSED; zero markers or a count different from `--expect N` fail; a failing unmutated control prints `MUTATION SWEEP FAILED unmutated control: <line>`. Control cases: a good fixture passes; a no-op marker is MISSED; zero markers fail; a wrong --expect fails; a failing unmutated control is reported; a hanging mutant is MISSED |
| server-boot | `CONTROL OK server-boot 9/9` | R4-a: `bootReal` also writes the NeoForge boot log to the fixed path port/reports/integration/neoforge-47.1-boot.log with every needles() hit masked (`<masked>`) and refuses to write if a hit is left; the T18 gate's second command judges that saved file (two cases: a planted home path is masked and the saved file has 0 hits; saving is refused when masking leaves a hit). The EULA cases also assert no eula.txt in the working directory or the repo root; SEAM_CLAIMS_DIR; the NeoForge-style log. Run folder build/server-boot/<loader>/ is gitignored and emptied each run |
| ci-status | `CONTROL OK ci-status 4/4` | needs at least one `success` |
| check-client-smoke | `CONTROL OK check-client-smoke 9/9` | three lists read from the tree under test, not from the smoke hook: blocks = file names in forge/src/main/generated/assets/bibliocraft/blockstates/; menus = every `MENUS.register("<id>"` in BCMenus.java; non-menu screens = every class in client/screen declared `extends Screen` (logged by simple class name). Each reader is run on a canned tree with a known count (3, 2, 2). `--counts` prints `EXPECTED 947 blocks, 11 menus, 9 non-menu screens` on the real tree (the 9: BigBook, Clipboard, Clock, ClockTriggerEdit, FancySign, RedstoneBook, StockroomCatalog, Typewriter, TypewriterPage) |
| check-jar | `CONTROL OK check-jar 17/17` | tsrg lookup on owner + name + descriptor (fields: owner + name), inherited members resolved through the class chain. A mod class that declares a field itself ends the walk (ToggleableSlot.container shadows Slot.container: passes; the same reference with no declaring class is refused); a private or static method ends it; an overriding method does not and is still refused. modId and displayName checked |

Controls that exit now clean up their temp folder first. Header comments fixed in check-review (review gate numbers), check-port-docs (26 entries), check-modpack-isolation (T1 G8 / T18 G10) and the check-jar control (Item.values).

## 2a. Mutation sweep of check-port-docs (the G16 CHECK now runs it; one marked line is removed at a time in a temp copy)
```text
unmutated: CONTROL OK check-port-docs 16/16
caught  without cond:format -> CONTROL FAILED check-port-docs 15/16
caught  without cond:count -> CONTROL FAILED check-port-docs 14/16
caught  without cond:named-PLAN -> CONTROL FAILED check-port-docs 15/16
caught  without cond:named-API-DELTA -> CONTROL FAILED check-port-docs 15/16
caught  without cond:named-measure-delta -> CONTROL FAILED check-port-docs 15/16
caught  without cond:named-COVERAGE -> CONTROL FAILED check-port-docs 15/16
caught  without cond:foreign -> CONTROL FAILED check-port-docs 14/16
caught  without cond:planned -> CONTROL FAILED check-port-docs 14/16
caught  without cond:duplicate -> CONTROL FAILED check-port-docs 15/16
caught  without cond:unlisted -> CONTROL FAILED check-port-docs 15/16
caught  without cond:missing -> CONTROL FAILED check-port-docs 15/16
caught  without cond:sha -> CONTROL FAILED check-port-docs 15/16
caught  without cond:doc -> CONTROL FAILED check-port-docs 15/16
MUTATION SWEEP OK 13/13 mutants caught
```

## 2b. Attacker pass over check() (ways a LEDGER-SHAS.txt could pass while something escapes checking, each with its condition and case)
- a named doc's line swapped for a hashed foreign file: cond:named-COVERAGE (and the three other named lines), case 6
- a listed path outside port/ or off the allowed shapes (../outside.md, ./PLAN.md, plan.md, absolute paths, backslashes, tasks/../GATES.md, tasks/./GATES.md): cond:foreign (the ledger shape is tasks/[A-Za-z0-9][A-Za-z0-9_-]*/GATES.md), cases 7 and 14
- a PLAN.md whose dispatch table is gone (the null branch of cond:planned): case 16
- the required ledger set coming only from what is on disk (a deleted ledger whose line is replaced by another hashed ledger): cond:planned compares the listed ledgers with the PLAN.md dispatch table both ways, case 15; the shape regex was mutation-tested by hand too (with the old `[^/]+` shape case 14 fails: control 14/15)
- 27 or more entries: cond:count is !== 26, case 8
- an unparseable line silently skipped (uppercase hex, short hash, junk, comments): cond:format, case 9
- a path listed twice, also with a different letter case on a case-insensitive disk: cond:duplicate (lower-cased), case 10
- a ledger on disk that is not listed: cond:unlisted, case 11; a listed file absent: cond:missing, case 12; content changed: cond:sha, case 1
- a named doc present but tiny (now all four named files): cond:doc, case 13
- LEDGER-SHAS.txt itself missing: listed() throws and the script exits non-zero (fails closed; not a marked condition)
- the normaliser only rewrites checkbox lines and whole EVIDENCE lines, so a CHECK, EXPECT or text change always changes the hash (case 1)

## 3. Notes
- **NeoForge log (R3-a, amended by R4-a):** the log in server-boot's control is hand-written and named "NeoForge-style". With `--task T18 --neoforge 47.1`, server-boot itself writes the masked copy of the real 47.1 boot log to port/reports/integration/neoforge-47.1-boot.log (edit 8), and the gate's second command (`server-boot.mjs --log <that file> --neoforge 47.1`) judges it; a miss is an R18 request, never an edit of the checker. The header comment in server-boot.mjs says the same.
- **Known limit (R4 item 8), to be measured on the real jar:** the method walk could still flag a good jar when a public mod method has the same name and descriptor as a private, or other-package package-private, Minecraft method (not an override, so reobf keeps the name). T18 or T20 measures this on the real compiled jar; any false refusal goes to the coordinator as an R18 request.
- **Stage-A G9 changes (R4-b, tightened in round 5):** edit 17 makes `make-ledgers --check` compare content (not just existence); edit 18 adds `make-ledgers --control` (4/4), which copies PLAN.md and tasks/ into a temp root and spawns `--check` there: a clean copy exits 0; one byte changed in a ledger, a deleted ledger and one byte changed in the PLAN dispatch table each exit 1; edit 19 is the stage-A G9 text, CHECK and EXPECT (`CONTROL OK make-ledgers 4\/4`). The changed-byte cases change one byte in place without changing the length (ledger: byte 2 xor 0x20; PLAN: the first character of the T1 title becomes x or y). Mutation tests on a temp copy: with edit 17's content comparison reverted to an existence test the control printed CONTROL FAILED make-ledgers 3/4, and with it reduced to a length-only comparison it printed CONTROL FAILED make-ledgers 3/4 as well; the unmutated control prints 4/4.
- **EXPECT escapes (round 5, item 1):** edits 7 and 8 are fixed (double backslashes in the generator source). On the regenerated temp tree I read every EXPECT of the edited gates and each is the intended regex (G8/T18 G10 `[\s\S]`, `4\/4`; G14 `3\/3`; G16 `16\/16`; G19 `/EXPECTED 947 blocks, 11 menus, 9 non-menu screens[\s\S]*CONTROL OK check-client-smoke 9\/9/`; T18 NeoForge `/SERVER BOOT OK neoforge 47\.1[\s\S]*SERVER BOOT OK neoforge 47\.1/`, which needs both lines). Canned gates run on a temp port copy with the regenerated T1 ledger: re-run for revision 12 on the revision-12 tree: G12, G13, G14, G16 (PORT DOCS OK 26 files, CONTROL OK check-port-docs 16/16, MUTATION SWEEP OK 13/13 mutants caught, CONTROL OK mutation-sweep 6/6), G17, G18, G19 and G20 all PASS with EXPECT=matched. G0-G3, G5-G7 and G9-G11 were not re-run by me this round (they need the full repo; the coordinator's Opus reviewer ran them on a fresh clone in rounds 9-11 and none of them changed).
- **.gitattributes (R5-a):** I added `port/** text=auto eol=lf` and `tools/** text=auto eol=lf` (text=auto, so a binary file later added under port/ or tools/ is not converted) to the repo's .gitattributes (uncommitted; it needs the owner's yes with the next commit). It keeps LF on a fresh Windows clone (core.autocrlf=true), so check-port-docs, which hashes raw bytes, sees the accepted bytes. I will prove it with a temp `git clone` of the local repo after the commit.
- **EULA (R-a):** `writeEula` is the only place `eula.txt` is written; it refuses unless the owner set MINECRAFT_EULA=true and writes only into the folder it is given.
- **Effort:** T1 3.25 pd, total 32.2, range 30-34.5, T18 stays 0.75.
- Real-input outputs: `SERVER BOOT OK ...` and `CI OK n/n checks, gametests passed` (T18), `CLIENT SMOKE OK n blocks, m screens` (T19), `JAR OK <jar>` and `SUMS OK n file(s)` (T20); `check-jar --release` was run only on canned jar trees.
- G15-G22 keep an absolute `cwd=` after a run; I run `redact-evidence` before every commit.
