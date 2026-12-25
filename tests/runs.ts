// Wyjścia runnerów i narzędzi budowania nagrane w grudniu 2026, skrócone o ślady stosu. W czerwonych padł
// jeden test albo jeden krok, a reszta przeszła.

export const RED_TESTS: Readonly<Record<string, string>> = {
  'npx vitest run': ` ❯ a2.test.js (2 tests | 1 failed) 3ms
     ✓ dodaje 2 1ms
     × mnoży 2 2ms
 FAIL  a2.test.js > mnoży 2
AssertionError: expected 4 to be 5 // Object.is equality

 Test Files  1 failed | 2 passed (3)
      Tests  1 failed | 5 passed (6)
   Start at  18:28:27
   Duration  136ms (transform 56%, import 22%, tests 12%, worker 10%)
`,
  'npx jest': `PASS je/bad/a1.test.cjs
FAIL je/bad/a2.test.cjs
  ● mnoży 2

Test Suites: 1 failed, 2 passed, 3 total
Tests:       1 failed, 5 passed, 6 total
Snapshots:   0 total
Time:        0.287 s
Ran all test suites.
`,
  'npx playwright test': `
Running 6 tests using 2 workers

  ✓  4 pw/bad/a1.spec.js:3:1 › mnoży 1 (0ms)
  ✘  3 pw/bad/a2.spec.js:3:1 › mnoży 2 (1ms)
  ✓  6 pw/bad/a3.spec.js:3:1 › mnoży 3 (0ms)


  1) pw/bad/a2.spec.js:3:1 › mnoży 2 ──────────────

    Error: expect(received).toBe(expected) // Object.is equality

  1 failed
    pw/bad/a2.spec.js:3:1 › mnoży 2 ──────────────
  5 passed (299ms)
`,
  'npx playwright test --reporter=line': `[5/6] pw/bad/a3.spec.js:2:1 › dodaje 3
[6/6] pw/bad/a3.spec.js:3:1 › mnoży 3
  1 failed
    pw/bad/a2.spec.js:3:1 › mnoży 2 ──────────────
  5 passed (292ms)
`,
  'node --test': `✔ dodaje 1 (0.38ms)
✖ mnoży 2 (0.415708ms)
ℹ tests 6
ℹ suites 0
ℹ pass 5
ℹ fail 1
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 79.565333

✖ failing tests:

test at nt/bad/a2.test.js:4:1
✖ mnoży 2 (0.415708ms)
  AssertionError [ERR_ASSERTION]: 4 == 5
`,
  'npx mocha': `  liczby 3
    ✔ dodaje
    ✔ mnoży


  5 passing (2ms)
  1 failing

  1) liczby 2
       mnoży:

      AssertionError [ERR_ASSERTION]: 4 == 5
`,
  'bun test': `a2.test.js:
error: expect(received).toBe(expected)
(fail) dodaje 2 [0.44ms]

 2 pass
 1 fail
 3 expect() calls
Ran 3 tests across 3 files. [4.00ms]
`,
  'deno test': `dodaje 1 ... ok (301µs)
dodaje 2 ... FAILED (1ms)

FAILED | 2 passed | 1 failed (68ms)

error: Test failed
`,
  'go test ./...': `ok  \tproba/a\t0.206s
--- FAIL: TestDodaje (0.00s)
    x_test.go:7: zle
FAIL
FAIL\tproba/b\t0.214s
ok  \tproba/c\t0.210s
FAIL
`,
  'cargo test --no-fail-fast': `test tests::dodaje ... FAILED

test result: FAILED. 0 passed; 1 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s

error: test failed, to rerun pass \`-p a --lib\`
     Running unittests src/lib.rs (target/debug/deps/b-aed96bdfed8af4f6)

test result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s

error: 1 target failed:
    \`-p a --lib\`
`,
  'swift test': `Test Suite 'All tests' passed at 2026-12-25 18:47:24.765.
\t Executed 2 tests, with 0 failures (0 unexpected) in 0.001 (0.002) seconds
◇ Test run started.
✘ Test nowe() failed after 0.001 seconds with 1 issue.
✘ Test run with 1 test in 0 suites failed after 0.001 seconds with 1 issue.
Note: Some test targets reported failures:
  - PTests (Swift Testing)
`,
  'pytest -q': `.F.                                                                      [100%]
=========================== short test summary info ============================
FAILED test_a2.py::Liczby2::test_dodaje - AssertionError: 2 != 3
1 failed, 2 passed in 0.02s
`,
  'python3 -m unittest': `.F.
FAIL: test_dodaje (test_a2.Liczby2.test_dodaje)

----------------------------------------------------------------------
Ran 3 tests in 0.000s

FAILED (failures=1)
`,
  'bin/rails test': `Finished in 0.000440s, 6818.1818 runs/s, 6818.1818 assertions/s.

  1) Failure:
Liczby2#test_dodaje [a2_test.rb:3]:

3 runs, 3 assertions, 1 failures, 0 errors, 0 skips
`,
  'bundle exec rspec': `Finished in 0.01107 seconds (files took 0.08836 seconds to load)
3 examples, 1 failure

Failed examples:

rspec ./a2_spec.rb:2 # liczby 2 dodaje

`,
}

// Udane przebiegi z typowym filtrem i to, co po nim zostaje, także z pominiętymi testami i `(cached)`.
export const GREEN_TESTS: Readonly<Record<string, string>> = {
  'npx vitest run 2>&1 | tail -5': '\n Test Files  3 passed (3)\n      Tests  6 passed (6)\n   Start at  18:28:23\n   Duration  129ms (transform 56%, import 25%, worker 10%, tests 8%)',
  'npx vitest run 2>&1 | grep -E "Tests"': '      Tests  6 passed | 2 skipped (8)',
  'npx jest | tail -5': 'Test Suites: 3 passed, 3 total\nTests:       1 skipped, 6 passed, 7 total\nSnapshots:   0 total\nTime:        0.287 s\nRan all test suites.',
  'npx playwright test | tail -4': '  ✓  6 pw/ok/a3.spec.js:3:1 › mnoży 3 (1ms)\n\n  1 skipped\n  6 passed (302ms)',
  'npx playwright test --reporter=line | tail -2': '[6/6] pw/ok/a3.spec.js:3:1 › mnoży 3\n  6 passed (292ms)',
  'node --test | grep -E "^ℹ (pass|fail)"': 'ℹ pass 6\nℹ fail 0',
  'npx mocha | tail -4': '    ✔ mnoży\n\n\n  6 passing (2ms)',
  'bun test | tail -5': ' 3 pass\n 1 skip\n 0 fail\n 3 expect() calls\nRan 4 tests across 3 files. [4.00ms]',
  'deno test | tail -2': '\nok | 3 passed (4 steps) | 0 failed (68ms)',
  'go test ./... | tail -3': 'ok  \tproba/a\t0.197s\nok  \tproba/b\t(cached)\nok  \tproba/c\t0.197s',
  'cargo test 2>&1 | tail -4': 'test tests::dodaje ... ok\n\ntest result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s\n',
  'swift test | tail -20': "Test Suite 'All tests' passed at 2026-12-25 18:47:05.936.\n\t Executed 2 tests, with 0 failures (0 unexpected) in 0.002 (0.005) seconds\n◇ Test run started.\n✔ Test run with 1 test in 0 suites passed after 0.001 seconds.",
  'pytest -q | tail -1': '3 passed, 1 warning in 0.02s',
  'python3 -m unittest 2>&1 | tail -3': 'Ran 3 tests in 0.000s\n\nOK (skipped=1)',
  'bin/rails test | tail -1': '3 runs, 3 assertions, 0 failures, 0 errors, 0 skips',
  'bundle exec rspec | tail -2': '3 examples, 0 failures, 1 pending\n',
}

export const RED_BUILDS: Readonly<Record<string, string>> = {
  'npm run build': `
> web@1.0.0 build
> vite build && vite build --ssr zly.js --outDir s

✓ 3 modules transformed.
✓ built in 12ms
✓ 2 modules transformed.
✗ Build failed in 12ms
error during build:
  Build failed with 1 error:
`,
  'npx tsc --noEmit --pretty -p .': `zly.ts:1:7 - error TS2322: Type 'string' is not assignable to type 'number'

1 const a: number = "x"
        ~


Found 1 error in zly.ts:1

`,
  'npx esbuild zly.js --bundle --outfile=o.js': `✘ [ERROR] Could not resolve "./nie-ma.js"

    zly.js:1:18:

1 error
`,
  'npx eslint --max-warnings 0 l-warn.js': `
/repo/l-warn.js
  1:7  warning  'a' is assigned a value but never used  no-unused-vars

✖ 1 problem (0 errors, 1 warning)

ESLint found too many warnings (maximum: 0).
`,
  'npx prettier --check a.js b.js': `Checking formatting...
[warn] b.js
[warn] Code style issues found in the above file. Run Prettier with --write to fix.
`,
  'node --check zly.mjs': `/repo/zly.mjs:1
const a = ;
          ^

SyntaxError: Unexpected token ';'

Node.js v26.15.1
`,
  'ruby -c zly.rb': `ruby: zly.rb:1: syntax error, unexpected end-of-input, expecting ')' (SyntaxError)
def a(
      ^

`,
  make: 'buduje\nmake: *** [all] Error 1\n',
  'go build ./...': '# p/b\nb/b.go:3:23: undefined: nieMa\n',
  'bundle exec rubocop -a a.rb': `Inspecting 1 file
W

Offenses:

a.rb:2:3: C: Style/EvalWithLocation: Pass a binding, __FILE__, and __LINE__ to eval.

1 file inspected, 6 offenses detected, 5 offenses corrected
`,
  'cargo build': `   Compiling p v0.1.0 (/repo)
error[E0425]: cannot find function \`nie_ma\` in this scope
error: could not compile \`p\` (bin "p") due to 1 previous error
`,
  'claude plugin validate --strict .': `✘ Found 2 errors:

  ❯ name: Plugin name cannot contain spaces. Use kebab-case (e.g., "my-plugin")
  ❯ version: Invalid input: expected string, received number

✘ Validation failed
`,
}

export const GREEN_BUILDS: Readonly<Record<string, string>> = {
  'bin/rubocop app | tail -1': '5 files inspected, no offenses detected',
  'bin/rubocop -a app | tail -1': '5 files inspected, 2 offenses detected, 2 offenses corrected',
  'ruby -c a.rb; git status --short': 'Syntax OK\n M a.rb',
  'npx eslint l-warn.js | tail -3': "  1:7  warning  'a' is assigned a value but never used  no-unused-vars\n\n✖ 1 problem (0 errors, 1 warning)\n",
  'npx esbuild main.js --bundle --outfile=o.js 2>&1 | tail -3': '  o.js  60b \n\n⚡ Done in 4ms',
  'npx vite build | tail -2': 'dist/index.html  0.10 kB\n✓ built in 12ms',
  'npx prettier --check a.js | tail -1': 'All matched files use Prettier code style!',
  'cargo clippy 2>&1 | tail -1': '    Finished `dev` profile [unoptimized + debuginfo] target(s) in 0.42s',
  'claude plugin validate --strict . | tail -1': '✔ Validation passed with warnings',
}
