// CI step: fails unless the GameTest server log says "All N required tests passed" with N > 0 (exit 0 with 0 tests is
// a false pass). --control: a log with 0 tests and a log with a failure are refused.
import fs from 'node:fs';
import { reportControl } from './lib.mjs';

export function verdict(log) {
  const m = /All (\d+) required tests passed/.exec(log);
  if (/(\d+) required tests failed|GameTest .* failed|Failed tests/i.test(log)) return 'failures in the log';
  if (!m) return 'no "All N required tests passed" line';
  if (Number(m[1]) < 1) return 'zero tests ran';
  return null;
}
const argv = process.argv.slice(2);
if (argv.includes('--control')) {
  process.exit(reportControl('check-gametest-result', [
    ['a log with N > 0 passed tests is accepted', verdict('All 12 required tests passed :)') === null],
    ['a log with zero tests is refused', verdict('All 0 required tests passed :)') !== null],
    ['a log with a failed test is refused', verdict('1 required tests failed :(\nAll 11 required tests passed') !== null],
  ]));
}
const file = argv[0];
if (!file || !fs.existsSync(file)) { console.log('GAMETEST RESULT FAILED log not found'); process.exit(1); }
const why = verdict(fs.readFileSync(file, 'utf8'));
if (why) { console.log(`GAMETEST RESULT FAILED ${why}`); process.exit(1); }
console.log('GAMETEST RESULT OK');
