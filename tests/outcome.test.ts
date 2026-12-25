import { expect, test } from 'claude-code/testing'

import { buildRun, hasRun, isBackgroundToolCall, testRun } from '../hooks/outcome'
import { proofOf } from '../hooks/shell'
import { GREEN_BUILDS, GREEN_TESTS, RED_BUILDS, RED_TESTS } from './runs'

const run = (output: string, isError = false) => testRun(output, isError) === 'pass'
// Kod wyjścia zjadł potok albo następna komenda.
const PIPED = { ownsExit: false, seesEnd: true, runs: 1 }

test('a call in the background has no result yet, whoever sent it there', () => {
  expect(isBackgroundToolCall('Bash', { command: 'npm test' })).toBe(false)
  expect(isBackgroundToolCall('Bash', { command: 'npm test', run_in_background: true })).toBe(true)
  expect(isBackgroundToolCall('Bash', { command: 'npm test > log 2>&1 &' })).toBe(true)
  // Silnik przenosi komendę w tło po starcie i oddaje jej numer w wyniku.
  expect(isBackgroundToolCall('Bash', { command: 'npm test' }, { backgroundTaskId: 'b1' })).toBe(true)
  expect(isBackgroundToolCall('Bash', { command: 'npm test' }, { backgroundTaskId: ' ' })).toBe(false)
  expect(isBackgroundToolCall('Read', { run_in_background: true })).toBe(false)
})

test('one red summary among many turns the run red, a nonzero exit alone does too', () => {
  expect(run('')).toBe(true)
  expect(run('ok', true)).toBe(false)
  expect(run('test result: FAILED. 1 passed; 1 failed; 0 ignored\ntest result: ok. 4 passed; 0 failed; 0 ignored')).toBe(false)
  // Minitest liczy błędy osobno od porażek.
  expect(run('5 runs, 9 assertions, 0 failures, 1 errors, 0 skips')).toBe(false)
  expect(run('5 runs, 9 assertions, 0 failures, 0 errors, 0 skips')).toBe(true)
  expect(run('packages/a test:  Tests  3 passed (3)\npackages/b test:  Tests  1 failed | 2 passed (3)')).toBe(false)
})

// Kod 1 z innej komendy łańcucha (`npm test; grep -c x plik`): testy przeszły, ale łańcuch padł.
test('a green summary behind a nonzero exit is neither red tests nor a reason for pride', () => {
  for (const output of ['586 pass\n0 fail\n0', 'ℹ pass 10\nℹ fail 0', 'Tests:       12 passed, 12 total', 'test result: ok. 4 passed; 0 failed; 0 ignored', 'Ran 3 tests in 0.010s\n\nOK', 'ok  \tpkg/a\t0.010s', 'ok  pkg/a (cached)', '3 examples, 0 failures', '1 doctest, 3 tests, 0 failures', 'BUILD SUCCESSFUL in 3s', '3 runs, 32 assertions, 0 failures, 0 errors, 0 skips', '[INFO] Tests run: 3, Failures: 0, Errors: 0, Skipped: 0', 'Executed 3 tests, with 0 failures (0 unexpected) in 0.002 (0.002) seconds', '3 scenarios (3 passed)', 'Passed!  - Failed:     0, Passed:     6, Skipped:     0, Total:     6, Duration: 50 ms - A.dll (net8.0)']) {
    expect([output, testRun(`Exit code 1\n${output}`, true)]).toEqual([output, null])
  }
  expect(testRun('Exit code 1\n(fail) a > b\n 3 pass\n 1 fail', true)).toBe('fail')
  // Runner, który nie wstał, nie mówi nic zielonego.
  expect(testRun('Exit code 1\nnpm error Missing script: "test"', true)).toBe('fail')
  expect(testRun('Exit code 1\n0 pass\n0 fail', true)).toBe('fail')
})

// `npm test > log; echo $?`, pętla i `if` kończą się kodem 0 także po padłych testach.
test('without the exit code of the tests only a summary in the output counts', () => {
  for (const isError of [false, true]) {
    expect(testRun('', isError, PIPED)).toBe(null)
    expect(testRun('koniec\n1', isError, PIPED)).toBe(null)
    expect(testRun('run 1: 1\n(fail) a > b', isError, PIPED)).toBe('fail')
  }
  // Podsumowanie z przedrostkiem spoza listy nie jest ani zielone, ani czerwone.
  expect(testRun('seed 3: 10 runs, 86 assertions, 1 failures, 0 errors, 0 skips', false, PIPED)).toBe(null)
})

// Potok oddaje kod 0, a filtr pokazuje samą zieloną część: `5 passed` pod listą padłych, `ok` jednego
// pakietu, `✓ built in` pierwszego kroku.
test('a red run never looks green, wherever its output is cut', () => {
  for (const [read, samples] of [[testRun, RED_TESTS], [buildRun, RED_BUILDS]] as const) {
    for (const [command, output] of Object.entries(samples)) {
      expect([command, read(`Exit code 1\n${output}`, true)]).toEqual([command, 'fail'])
      const lines = output.split('\n')
      const cuts = [
        [`${command}; echo koniec`, `${output}koniec`],
        ...lines.flatMap((_, i) => [[`${command} | tail -${i + 1}`, lines.slice(-i - 1).join('\n')], [`${command} | head -${i + 1}`, lines.slice(0, i + 1).join('\n')]]),
        ...['passed', '✓|passed', 'ok', 'passing', 'built'].map(words => [`${command} | grep -E "${words}"`, lines.filter(line => new RegExp(words, 'u').test(line)).join('\n')]),
      ] as [string, string][]
      for (const [cut, seen] of cuts) expect([cut, read(seen, false, proofOf(cut)) === 'pass']).toEqual([cut, false])
    }
  }
})

test('a green run stays green behind the usual filters', () => {
  for (const [read, samples] of [[testRun, GREEN_TESTS], [buildRun, GREEN_BUILDS]] as const) {
    for (const [command, output] of Object.entries(samples)) expect([command, read(output, false, proofOf(command))]).toEqual([command, 'pass'])
  }
})

// Filtr zostawia nieraz sam ostatni wiersz: słowo runnera o całym przebiegu wystarcza.
test('one line is enough when the runner tells about the whole run in it', () => {
  for (const line of [
    'FAILED (failures=1)',
    '[ERROR] Tests run: 3, Failures: 0, Errors: 1, Skipped: 0',
    'BUILD FAILED in 3s',
    '[INFO] BUILD FAILURE',
    '0 examples, 0 failures, 1 error occurred outside of examples',
    'npm error Lifecycle script `test` failed with error:',
    ' ELIFECYCLE  Test failed. See above for more details.',
  ]) expect([line, testRun(line, false, PIPED)]).toEqual([line, 'fail'])
  for (const line of ['     Summary [   0.015s] 3 tests run: 3 passed, 0 skipped', 'OK (12 tests, 34 assertions)']) {
    expect([line, testRun(line, false, { ...PIPED, seesEnd: false })]).toEqual([line, 'pass'])
  }
})

test('every run in the chain has to say that it passed', () => {
  const row = '      Tests  6 passed (6)'
  expect(testRun(`${row}\n${row}`, false, { ...PIPED, runs: 2 })).toBe('pass')
  expect(testRun(`${row}\nCannot find module 'x'`, false, { ...PIPED, runs: 2 })).toBe(null)
  // Nie wiadomo, ile ich miało być.
  expect(testRun(`${row}\n${row}`, false, { ...PIPED, runs: Infinity })).toBe(null)
  expect(buildRun('Syntax OK', false, { ...PIPED, runs: Infinity })).toBe(null)
  // Go pisze wiersz na pakiet, a nie na przebieg.
  expect(testRun('ok  \ta\t0.1s\nok  \tb\t0.1s', false, { ...PIPED, runs: 2 })).toBe(null)
})

test('a build without its own exit code is green only by the word of the tool', () => {
  for (const output of ['', 'koniec', '0', 'This is not the tsc command you are looking for']) expect([output, buildRun(output, false, PIPED)]).toEqual([output, null])
  expect(buildRun('koniec', true, PIPED)).toBe(null)
  // Same ostrzeżenia mówią o jednym przebiegu, a drugi mógł paść.
  expect(buildRun('✖ 1 problem (0 errors, 1 warning)', false, { ...PIPED, runs: 2 })).toBe(null)
  // RuboCop poprawił tylko część.
  expect(buildRun('1 file inspected, 6 offenses detected, 5 offenses corrected', false, PIPED)).toBe('fail')
  expect(buildRun('', false)).toBe('pass')
})

test('a command that was refused or stopped never ran', () => {
  expect(hasRun('Exit code 1\n1 failed', true)).toBe(true)
  expect(hasRun('Exit code 1370', true)).toBe(true)
  expect(hasRun('', false)).toBe(true)
  for (const text of ['Permission to use Bash with command npm test has been denied.', "The user doesn't want to proceed with this tool use.", '', 'Exit code 137\n\nThis command was cut off: it was killed', 'Exit code 130', 'Exit code 143\n1 failed']) expect([text, hasRun(text, true)]).toEqual([text, false])
})

test('padded output costs nothing: a wide table does not hold the tool result back', () => {
  const started = Date.now()
  testRun(Array.from({ length: 15 }, () => `${' '.repeat(2000)}x`).join('\n'), false)
  for (const filler of [' ', '1', '1.', '[1', '(1 ']) testRun(`FAIL a${filler.repeat(15_000)}x`, false)
  expect(Date.now() - started).toBeLessThan(200)
})

test('failures in the output win over a zero exit, as behind a pipe to tail', () => {
  expect(run('(fail) auth > login\n 3 pass\n 1 fail')).toBe(false)
})

test('ERROR lines from logs or bundlers do not fail a passing run; pytest errors still do', () => {
  expect(run('ERROR:root:connection refused (expected)\n...\nRan 3 tests in 0.010s\n\nOK')).toBe(true)
  expect(run('ERROR in ./src/x.ts\n  5 passing (20ms)')).toBe(true)
  expect(run('ERROR tests/test_db.py::test_connect - RuntimeError\n1 passed, 1 error in 0.10s')).toBe(false)
})

test('counts come from the summary, not from the first number in the output', () => {
  const jest = 'FAIL src/a.test.js\n  ✕ returns 2 failed items (5 ms)\nTest Suites: 1 failed, 3 passed, 4 total\nTests:       1 failed, 39 passed, 40 total\n'
  expect(run(jest)).toBe(false)
  const vitest = ' ❯ src/a.test.ts (2 tests | 1 failed) 4ms\n Test Files  1 failed | 2 passed (3)\n      Tests  1 failed | 10 passed (11)\n'
  expect(run(vitest)).toBe(false)
  const cargo = 'test result: ok. 4 passed; 0 failed; 0 ignored\ntest result: FAILED. 2 passed; 1 failed; 0 ignored\n'
  expect(run(cargo)).toBe(false)
})

test('failing names lose timings, packages and summary lines', () => {
  const go = '--- FAIL: TestLogin (0.00s)\nFAIL\nFAIL\tgithub.com/a/b\t0.012s\n'
  expect(run(go)).toBe(false)
  expect(run('FAIL: test_login (tests.AuthTest)\nFAILED (failures=1)')).toBe(false)
})

test('a failed count alone marks the run as failing even with a zero exit and no names', () => {
  const mocha = '  ✓ parses\n\n  10 passing (12ms)\n  2 failing\n\n  1) auth\n       logs in:\n'
  expect(run(mocha)).toBe(false)
})

test('failing names come from every runner marker, once each, across CRLF lines', () => {
  const output = '× adds\r\n✗ subtracts\r\nnot ok 3 - divides\r\nnot ok 4 multiplies\r\n× adds\r\n'
  expect(run(output)).toBe(false)
  const jest = 'FAIL src/a.test.js\n  ✕ logs in (5 ms)\n\nSummary of all failing tests\nFAIL src/a.test.js\n  ✕ logs in (5 ms)\nTests:       1 failed, 2 passed, 3 total\r\n'
  expect(run(jest)).toBe(false)
})

test('node --test reads its TAP summary, where the count follows the word', () => {
  const tap = 'not ok 2 - logs in\n# tests 5\n# suites 0\n# pass 4\n# fail 1\n# cancelled 0\n'
  expect(run(tap)).toBe(false)
  expect(run('# tests 2\n# pass 2\n# fail 0\n')).toBe(true)
})

test('node --test reads its default reporter: ✖ names, ℹ counts, the failing-tests header is not a test', () => {
  const spec = [
    '✔ kowadło trzyma (0.38ms)',
    '✖ cache przy drugim żądaniu (0.38ms)',
    '✖ walidacja brzegów (0.13ms)',
    'ℹ tests 3',
    'ℹ pass 1',
    'ℹ fail 2',
    'ℹ duration_ms 119.6',
    '',
    '✖ failing tests:',
    '',
    '✖ cache przy drugim żądaniu (0.38ms)',
  ].join('\n')
  expect(run(spec)).toBe(false)
})

test('a cargo build error behind a pipe stays red with the crate that did not compile', () => {
  const tail = [
    'error[E0425]: cannot find function `nie_ma` in this scope',
    ' --> a/src/lib.rs:3:23',
    '  |',
    '3 |     #[test] fn ok() { nie_ma(); }',
    '  |                       ^^^^^^ not found in this scope',
    '',
    'For more information about this error, try `rustc --explain E0425`.',
    'error: could not compile `a` (lib test) due to 1 previous error',
  ].join('\n')
  expect(run(tail)).toBe(false)
})

test('dotnet and phpunit summaries put the count after the word', () => {
  const dotnet = '  Failed MyTests.FooTests.Bar [12 ms]\n  Error Message:\n   Assert.Equal() Failure\n\nFailed!  - Failed:     1, Passed:     5, Skipped:     0, Total:     6, Duration: 50 ms - MyTests.dll (net8.0)\n'
  expect(run(dotnet)).toBe(false)
  const projects = 'Passed!  - Failed:     0, Passed:     6, Skipped:     0, Total:     6, Duration: 50 ms - A.dll (net8.0)\nPassed!  - Failed:     0, Passed:     2, Skipped:     0, Total:     2, Duration: 9 ms - B.dll (net8.0)'
  expect(run(projects)).toBe(true)
  expect(run('FAILURES!\nTests: 4, Assertions: 4, Failures: 1.')).toBe(false)
  expect(run('ERRORS!\nTests: 4, Assertions: 3, Errors: 1, Failures: 1.')).toBe(false)
  expect(run('OK, but some tests were skipped!\nTests: 5, Assertions: 5, Skipped: 1.')).toBe(true)
})

test('lint warnings before the tests and todo tests do not fail a passing run', () => {
  // `npm test` z `pretest: eslint .`: same ostrzeżenia, kod 0.
  const lint = '\n/repo/lint/a.js\n  1:7  warning  \'unused\' is assigned a value but never used  no-unused-vars\n\n✖ 1 problem (0 errors, 1 warning)\n\nTAP version 13\n# Subtest: works\nok 1 - works\n1..1\n# tests 1\n# pass 1\n# fail 0\n'
  expect(run(lint)).toBe(true)
  // Błędy lintera dalej zatrzymują przebieg za potokiem.
  expect(run('✖ 2 problems (2 errors, 0 warnings)\n')).toBe(false)
  const tap = 'TAP version 13\n# Subtest: works\nok 1 - works\n# Subtest: flaky thing\nnot ok 2 - flaky thing # TODO not yet\n  ---\n  error: \'1 == 2\'\n  ...\nnot ok 3 - later # skip\n1..3\n# tests 3\n# pass 1\n# fail 0\n# todo 1\n'
  expect(run(tap)).toBe(true)
  const spec = '✔ works (0.587263ms)\n✖ flaky thing (0.560083ms) # not yet\nℹ tests 2\nℹ pass 1\nℹ fail 0\nℹ todo 1\n\n✖ failing tests:\n\ntest at a.test.mjs:4:1\n✖ flaky thing (0.560083ms) # not yet\n  AssertionError [ERR_ASSERTION]: 1 == 2\n'
  expect(run(spec)).toBe(true)
  expect(run('not ok 1 - flaky # TODO\n# pass 0\n# fail 1\n')).toBe(false)
})

test('counts come only from summary lines, not from logs or test names in a green run', () => {
  // `go test -v` z `t.Log`, pytest `-rA` z przechwyconym logiem: prawdziwe zielone przebiegi.
  const go = '=== RUN   TestB\n    b_test.go:3: 3 failed attempts tolerated\n--- PASS: TestB (0.00s)\nPASS\nok  \texample.com/m/b\t(cached)\n'
  expect(run(go)).toBe(true)
  const pytest = [
    '------------------------------ Captured log call -------------------------------',
    'WARNING  sync:test_jobs.py:5 batch done: 2 failed, 8 ok',
    '=========================== short test summary info ============================',
    'PASSED py/test_jobs.py::test_retries_after_3_failed_attempts',
    'PASSED py/test_jobs.py::test_logs',
    '============================== 2 passed in 0.01s ===============================',
  ].join('\n')
  expect(run(pytest)).toBe(true)
  const jest = ' PASS  src/jobs.test.js\n    ✓ retries after 3 failed attempts (5 ms)\n    console.log\n      batch done: 2 failed, 8 ok\n\nTest Suites: 1 passed, 1 total\nTests:       2 passed, 2 total\nSnapshots:   0 total\n'
  expect(run(jest)).toBe(true)
  expect(run(' ✓ src/a.test.ts (3 tests) 2ms\n   ✓ counts 2 failing checks\n\n Test Files  1 passed (1)\n      Tests  3 passed (3)\n')).toBe(true)
  expect(run('  report\n    ✔ shows 1 failing job\n\n  5 passing (20ms)\n')).toBe(true)
  // Podsumowania z etykietą, czasem i separatorami dalej dają liczby.
  expect(run('==== 120 passed, 2 skipped in 65.12s (0:01:05) ====')).toBe(true)
  expect(run('ok | 2 passed (4 steps) | 0 failed (1s)')).toBe(true)
  expect(run('     Summary [   0.010s] 3 tests run: 2 passed, 1 failed, 0 skipped')).toBe(false)
  expect(run('5 examples, 1 failure, 1 pending')).toBe(false)
})

test('forced colors do not hide counts or failing names', () => {
  const pytest = '\x1b[36m\x1b[1m=========================== short test summary info ============================\x1b[0m\n\x1b[31mFAILED\x1b[0m py/test_bad.py::\x1b[1mtest_x\x1b[0m - assert 1 == 2\n\x1b[31m\x1b[31m\x1b[1m1 failed\x1b[0m, \x1b[32m2 passed\x1b[0m\x1b[31m in 0.03s\x1b[0m\x1b[0m\n'
  expect(run(pytest)).toBe(false)
  const jest = '\x1b[1mTests:       \x1b[22m\x1b[1m\x1b[31m1 failed\x1b[39m\x1b[22m, \x1b[1m\x1b[32m12 passed\x1b[39m\x1b[22m, 13 total\n'
  expect(run(jest)).toBe(false)
  const bun = '\x1b[0m\x1b[31m(fail)\x1b[0m a > b \x1b[0m\x1b[2m[0.30ms]\x1b[0m\n\x1b[0m\x1b[32m 3 pass\x1b[0m\n\x1b[0m\x1b[31m 1 fail\x1b[0m\n'
  expect(run(bun)).toBe(false)
})

test('cargo, deno and nextest name their failing tests; the deno summary is not a test', () => {
  const cargo = 'running 2 tests\ntest tests::ok ... ok\ntest tests::bad ... FAILED\n\nfailures:\n\n---- tests::bad stdout ----\nthread \'tests::bad\' panicked at a/src/lib.rs:4:24:\n\nfailures:\n    tests::bad\n\ntest result: FAILED. 1 passed; 1 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.23s\n'
  expect(run(cargo)).toBe(false)
  const deno = 'running 2 tests from ./a_test.ts\nworks ... ok (2ms)\nfails ... FAILED (3ms)\n\n ERRORS \n\nfails => ./a_test.ts:5:6\nerror: AssertionError\n\n FAILURES \n\nfails => ./a_test.ts:5:6\n\nFAILED | 1 passed | 1 failed (10ms)\n\nerror: Test failed\n'
  expect(run(deno)).toBe(false)
  expect(run('        FAIL [   0.003s] crate tests::b\n     Summary [   0.010s] 3 tests run: 2 passed, 1 failed, 0 skipped\n')).toBe(false)
})

test('stream prefixes from turbo, pnpm -r and docker compose do not turn a failing run green behind a pipe', () => {
  // `pnpm test` ze skryptem `turbo run test`: każda linia runnera ma prefiks zadania, a `tail` daje kod 0.
  const turbo = [
    'web:test:  FAIL  src/a.test.ts > adds',
    'web:test: AssertionError: expected 2 to be 3',
    'web:test:  Test Files  1 failed (1)',
    'web:test:       Tests  1 failed | 9 passed (10)',
    'web:test:  ELIFECYCLE  Test failed. See above for more details.',
    ' Tasks:    0 successful, 1 total',
    'Failed:    web#test',
  ].join('\n')
  expect(run(turbo)).toBe(false)
  expect(run('@acme/web:test: Tests:       1 failed, 5 passed, 6 total')).toBe(false)
  const recursive = 'packages/web test:  FAIL  src/a.test.ts > adds\npackages/web test:       Tests  1 failed | 9 passed (10)\npackages/web test: Failed\n'
  expect(run(recursive)).toBe(false)
  expect(run('app-1  |       Tests  1 failed | 9 passed (10)')).toBe(false)
  // Bezpieczny sąsiad: zielony turbo zostaje zielony, a goła linia logu z dwukropkiem dalej nie jest podsumowaniem.
  expect(run('web:test:       Tests  10 passed (10)\n Tasks:    1 successful, 1 total')).toBe(true)
  expect(run('batch done: 2 failed, 8 ok\n 3 passed')).toBe(true)
})

test('gradle, XCTest and minute timings keep their summary counts', () => {
  const gradle = '> Task :test FAILED\n\nFooTest > adds() FAILED\n    org.opentest4j.AssertionFailedError at FooTest.java:10\n\n2 tests completed, 1 failed\n\nFAILURE: Build failed with an exception.\n'
  expect(run(gradle)).toBe(false)
  expect(run('3 tests completed, 0 failed')).toBe(true)
  const xctest = "Test Case '-[FooTests.FooTests testAdd]' failed (0.001 seconds).\n\t Executed 3 tests, with 1 failure (0 unexpected) in 0.002 (0.002) seconds\n"
  expect(run(xctest)).toBe(false)
  expect(run('\t Executed 3 tests, with 0 failures (0 unexpected) in 0.002 (0.002) seconds')).toBe(true)
  expect(run('  3 passing (2m)\n')).toBe(true)
  expect(run('  1 failed\n  3 passed (1.2m)\n')).toBe(false)
})

test('a pytest collection error and unittest errors behind a pipe stay red', () => {
  const tail = [
    "E   ModuleNotFoundError: No module named 'nie_ma_modulu'",
    '=========================== short test summary info ============================',
    'ERROR pyimp/test_imp.py',
    '!!!!!!!!!!!!!!!!!!!! Interrupted: 1 error during collection !!!!!!!!!!!!!!!!!!!!',
    '=============================== 1 error in 0.06s ===============================',
  ].join('\n')
  expect(run(tail)).toBe(false)
  expect(run('1 error in 0.05s')).toBe(false)
  expect(run('ERROR    sync:test_jobs.py:5 lost connection\n=== 2 passed, 1 warning in 0.01s ===')).toBe(true)
  expect(run('ERROR: test_import (probe_unittest.Probe.test_import)\nRan 1 test in 0.000s\nFAILED (errors=1)')).toBe(false)
})
