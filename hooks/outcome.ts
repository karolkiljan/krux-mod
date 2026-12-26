// Wynik komendy z jej wyjścia: czy przebieg testów padł. Służy minom i kanarkowi, więc nie
// liczy testów, tylko odróżnia czerwone od zielonego.

import { exitCodes, inBackground } from './shell'

// Wywołanie powłoki w tle nie ma jeszcze końcowego wyniku. Silnik może je
// przenieść w tło także po starcie: po Ctrl+B, limicie czasu albo zmianie tury.
// Robota puszczona w tle samą powłoką (`npm test > log 2>&1 &`) też go nie ma.
export function isBackgroundToolCall(tool: string, input: Record<string, unknown>, result?: unknown): boolean {
  if (tool !== 'Bash') return false
  if (input.run_in_background === true || inBackground(input.command)) return true
  if (result === null || typeof result !== 'object' || Array.isArray(result)) return false
  const id = (result as Record<string, unknown>).backgroundTaskId
  return typeof id === 'string' && id.trim() !== ''
}

// Linia padającego testu w popularnych runnerach: bun, jest, vitest, mocha, TAP,
// reporter `node --test` (`✖`), go (`--- FAIL:`), unittest (`FAIL:`, `ERROR: test (moduł…)`),
// pytest (`ERROR plik::test`, błąd kolekcji `ERROR plik.py`), cargo bez kompilacji
// (`error: could not compile`). Gołe `ERROR` to log albo bundler, nie test.
const FAILURE_LINE = /^\s*(?:\(fail\)|✗|✕|✖|×|--- FAIL:|FAIL(?:ED)?(?!\p{L}):?|ERROR:(?=\s+\S+\s+\()|ERROR(?=\s+\S+::|\s+\S+\.py(?:\s+-\s|\s*$))|error:(?=\s+could not compile\b)|not ok \d+(?: -)?)\s*(.*)$/u

// Nazwa przed wynikiem: cargo (`test tests::bad ... FAILED`), deno (`fails ... FAILED (3ms)`).
const FAILED_AFTER = [/^test (\S+) \.\.\. FAILED$/u, /^\s*(\S.*?) \.\.\. FAILED \(\d+(?:\.\d+)?m?s\)$/u]

// Czas na końcu nazwy: `[3ms]`, `(5 ms)`, `(0.00s)`, `4ms`.
const TIMING = /(?:\[\d+(?:\.\d+)?\s*m?s\]|\(\d+(?:\.\d+)?\s*m?s\)|(?<![\d.])\d+(?:\.\d+)?m?s)$/u

// Test `todo` albo `skip` nie pada: dyrektywa TAP (`not ok 2 - x # TODO`) i reporter
// `node --test`, który po czasie pisze samą wiadomość dyrektywy (`✖ x (0.5ms) # not yet`).
const DIRECTIVE = /(?:^|\s)#\s*(?:todo|skip)\b|\(\d+(?:\.\d+)?ms\) # /iu

// Nazwa bez czasu, bez reszty po tabulatorze (go: pakiet, czas) i bez czasu nextest
// na początku (`FAIL [   0.003s] crate tests::b`). Pusta, podsumowanie w nawiasie
// (`FAILED (failures=1)`), nagłówek z dwukropkiem (`✖ failing tests:`), podsumowanie
// deno (`FAILED | 1 passed | 1 failed`) i ESLint bez błędów (`✖ 1 problem (0 errors, …)`) to nie test.
function isFailureLine(line: string): boolean {
  const raw = FAILURE_LINE.exec(line)?.[1] ?? FAILED_AFTER.map(pattern => pattern.exec(line)?.[1]).find(name => name !== undefined)
  if (raw === undefined || DIRECTIVE.test(raw)) return false
  const name = raw.split('\t')[0]!.trimEnd().replace(TIMING, '').replace(/^\[\s*\d+(?:\.\d+)?s\]\s*/u, '').trim()
  return !(name === '' || name.startsWith('(') || name.startsWith('|') || name.endsWith(':') || /^\d+ problems? \(0 errors?,/u.test(name))
}

// Prefiks strumienia przed linią runnera: turbo (`web:test: `), `pnpm -r` (`packages/web test: `),
// docker compose (`app-1  | `). Tylko od pierwszej kolumny i z nazwą zadania, więc wcięty log
// (`    b_test.go:3: …`) i goła linia („batch done: 2 failed, 8 ok”) zostają logiem.
const STREAM_PREFIX = /^(?:[\w@./-]+:[\w:.-]+: |[\w@.-]*\/[\w@./-]+ [\w:.-]+: |[\w.-]+ +\| )/u

// Linia podsumowania to same frazy `liczba słowo`, etykiety runnerów, czasy i separatory
// (`Tests:  1 failed, 12 passed, 13 total`, `=== 2 passed in 0.12s ===`, ` 3 pass`). Log, nazwa
// testu i komunikat zostawiają inne słowa („b_test.go:3: 3 failed attempts”). Gradle
// (`2 tests completed, 1 failed`) i XCTest (`Executed 3 tests, with 1 failure (0 unexpected)
// in 0.002 (0.002) seconds`) mają własne słowa; czas mocha i playwright bywa w minutach (`(2m)`).
const SUMMARY_LABELS: ReadonlySet<string> = new Set(['test', 'tests', 'files', 'suites', 'summary', 'run', 'ok', 'failed', 'errors'])

function isSummary(line: string): boolean {
  const rest = line
    .replace(/^\d+ tests? completed,/u, ' ')
    .replace(/\bExecuted \d+ tests?, with \d+ failures? \(\d+ unexpected\) in [\d.]+ \([\d.]+\) seconds$/u, ' ')
    .replace(/\bin \d+(?:\.\d+)?s\b(?:\s*\(\d+:\d{2}:\d{2}\))?/gu, ' ')
    .replace(/[[(]\s*\d+(?:\.\d+)?\s*(?:m?s|m)\s*[\])]/gu, ' ')
    .replace(/\(\d+\)/gu, ' ')
    .replace(/(?<![\p{L}\d])\d+ \p{L}+/gu, ' ')
    .replace(/[=,|:;#!.()\-\s]+/gu, ' ')
    .trim()
  return rest === '' || rest.split(' ').every(word => SUMMARY_LABELS.has(word.toLowerCase()))
}

const FAILED_COUNT = /(?<![\p{L}\d])[1-9]\d* (?:fail(?:ed|ing|ures?)?|errors?)(?!\p{L})/u

// Runnery, które liczbę piszą po słowie albo we własnym zdaniu: `node --test` (`# fail 1`, `ℹ fail 1`),
// cargo, unittest, dotnet i phpunit.
const FAILED_SUMMARY = [
  /^(?:#|ℹ) fail [1-9]/u,
  /test result: \w+\. \d+ passed; [1-9]\d* failed/u,
  /^FAILED\s*\([^)]*\b(?:failures|errors)=[1-9]/u,
  /^\s*Failed!\s+-\s+Failed:\s+[1-9]/u,
  /^Tests: \d+, Assertions: \d+.*\b(?:Errors|Failures): [1-9]/u,
]

// Sekwencje CSI (kolory): przy wymuszonych kolorach (`--color=yes`, `FORCE_COLOR`)
// stoją przed liczbami i znacznikami, więc parser czyta tekst bez nich.
const ANSI = /\x1b\[[0-?]*[ -\/]*[@-~]/gu

// Podsumowanie, w którym coś przeszło: te same runnery co wyżej, od zielonej strony. Go, rspec,
// ExUnit, Gradle, Maven i XCTest piszą je własnym zdaniem.
const PASSED_COUNT = /(?<![\p{L}\d])[1-9]\d* pass(?:ed|ing|es)?(?!\p{L})/u
const PASSED_SUMMARY = [/^(?:#|ℹ) pass [1-9]/u, /test result: ok\. [1-9]/u, /^OK(?: \(|$)/u, /^\s*Passed!\s+-\s+Failed:\s+0/u, /^ok\s+\S+\s+(?:\(cached\)|\d+(?:\.\d+)?s)/u, /^\s*(?:\d+ doctests?, )?[1-9]\d* (?:examples?|tests?), 0 failures/u, /^BUILD SUCCESSFUL/u, /Tests run: [1-9]\d*, Failures: 0, Errors: 0/u, /\bExecuted [1-9]\d* tests?, with 0 failures/u]

// Komenda ruszyła i skończyła sama: silnik zaczyna wtedy błąd od jej kodu wyjścia. Odmowa zgody
// i blokada niczego nie uruchomiły, a kod 130, 137 albo 143 to sygnał: ktoś ją zabił w połowie.
// Taki błąd nic nie mówi o robocie, więc nikt nie ma się na co krzywić.
export function hasRun(output: string, isError: boolean): boolean {
  return !isError || /^\s*Exit code (?!(?:130|137|143)(?!\d))\d+/u.test(output)
}

// Czy robota, która prowadzi łańcuch, skończyła się zerem. `null`: jej kod zginął po drodze albo jej samej
// nie widać, więc nikt nie wie. Gdy wiersze z kodem mówią różnie (dwa przebiegi z tym samym `echo $?`),
// też nie wiadomo.
export function endedWell(command: unknown, output: string, isError: boolean): boolean | null {
  const codes = exitCodes(command).map(code => {
    if (code === null || code === 'exit') return code && !isError
    const zeros = [...output.matchAll(code)].map(([, digits]) => Number(digits) === 0)
    return zeros.length > 0 && zeros.every(zero => zero === zeros[0]) ? zeros[0]! : null
  })
  return codes.includes(false) ? false : codes.length === 0 || codes.includes(null) ? null : true
}

// Wynik przebiegu testów. Padłe testy w wyjściu wygrywają z kodem 0. Przy kilku podsumowaniach (monorepo)
// wystarcza jedno czerwone. Zieleń daje tylko kod samych testów (`isGood`), nigdy słowa: ucięte wyjście
// padłego przebiegu bywa całe zielone. Zielone podsumowanie przy niezerowym kodzie znaczy, że padło coś
// innego w łańcuchu (`npm test && git push`): `null`, czyli ani czerwone testy, ani powód do dumy.
export function testRun(output: string, isGood: boolean | null): 'pass' | 'fail' | null {
  const lines = output.replace(ANSI, '').split(/\r?\n/u).map(line => line.replace(STREAM_PREFIX, ''))
  if (lines.some(line => isFailureLine(line) || FAILED_SUMMARY.some(pattern => pattern.test(line)) || (FAILED_COUNT.test(line) && isSummary(line)))) return 'fail'
  if (isGood !== false) return isGood && 'pass'
  return lines.some(line => PASSED_SUMMARY.some(pattern => pattern.test(line)) || (PASSED_COUNT.test(line) && isSummary(line))) ? null : 'fail'
}
