// Wynik komendy z jej wyjścia: czy testy albo budowanie padły. Służy minom i kanarkowi, więc nie
// liczy testów, tylko odróżnia czerwone od zielonego.

import { inBackground, type Proof } from './shell'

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

// Runnery, które porażkę piszą własnym zdaniem: `node --test` (`# fail 1`, `ℹ cancelled 1`), cargo,
// unittest, dotnet, phpunit, Maven, Gradle, XCTest i Swift Testing, Go (samotne `FAIL` na końcu), rspec,
// npm i pnpm, gdy padł skrypt.
const FAILED_SUMMARY = [
  /^(?:#|ℹ) (?:fail|cancelled) [1-9]/u,
  /test result: \w+\. \d+ passed; [1-9]\d* failed/u,
  /^error: (?:test|\d+ targets?) failed/u,
  /^FAILED\s*\([^)]*\b(?:failures|errors)=[1-9]/u,
  /^\s*Failed!\s+-\s+Failed:\s+[1-9]/u,
  /^Tests: \d+, Assertions: \d+.*\b(?:Errors|Failures): [1-9]/u,
  /\bTests run: \d+, (?:Failures: [1-9]|Failures: 0, Errors: [1-9])/u,
  /^(?:\[\w+\] )?BUILD FAIL(?:ED|URE)\b/u,
  /^(?:\*\* TEST FAILED \*\*|✘ Test run with |Note: Some test targets reported failures)/u,
  /^FAIL$/u,
  /\berrors? occurred outside of examples/u,
  /^(?:npm (?:error|ERR!) Lifecycle script|\s*(?:ELIFECYCLE|ERR_PNPM_RECURSIVE_))/u,
]

// Sekwencje CSI (kolory): przy wymuszonych kolorach (`--color=yes`, `FORCE_COLOR`)
// stoją przed liczbami i znacznikami, więc parser czyta tekst bez nich.
const ANSI = /\x1b\[[0-?]*[ -\/]*[@-~]/gu

// Wyjście bez kolorów i przedrostków strumienia.
function plain(output: string): string {
  return output.replace(ANSI, '').split(/\r?\n/u).map(line => line.replace(STREAM_PREFIX, '')).join('\n')
}

// Podsumowanie, w którym runner sam dopisałby padłe testy, więc bez nich przeszło wszystko, choćby
// reszty wyjścia nie było widać. Goła liczba (`6 passed (1.5s)`, `12 pass`) tego nie mówi: Playwright
// pisze padłe testy nad nią, a bun pod nią, i ucięte wyjście ich nie pokaże.
const ALL_PASSED = [
  // vitest, jest, pest. Pliku, który się nie wczytał, vitest i jest tu nie liczą, tylko wiersz wyżej.
  /^\s*Tests:?\s+(?:\d+ \p{L}+(?:,| \|) )*[1-9]\d* passed/gmu,
  // pytest, nextest, deno
  /(?<!\S)[1-9]\d* passed(?:, \d+ \p{L}+)* in \d/gu,
  /\btests? run: [1-9]\d* passed/gu,
  /(?<!\S)[1-9]\d* passed(?: \([^)\n]*\))? \| 0 failed/gu,
  // minitest, rspec, ExUnit, phpunit
  /^\s*[1-9]\d* runs?, \d+ assertions?, 0 failures, 0 errors/gmu,
  /^\s*(?:\d+ doctests?, )?[1-9]\d* (?:examples?|tests?), 0 failures(?:, \d+ \p{L}+)*$/gmu,
  /^OK \([1-9]\d* tests?, \d+ assertions?\)/gmu,
  // `node --test`, bun, unittest: liczba i zero padłych obok siebie.
  /^(?:#|ℹ) pass [1-9]\d*\n(?:#|ℹ) fail 0$/gmu,
  /^\s*[1-9]\d* pass\n(?:\s*\d+ (?:skip|todo)\n)*\s*0 fail$/gmu,
  /^Ran [1-9]\d* tests? in [\d.]+s\n+OK(?: \(|$)/gmu,
]

// Runnery, które padłe testy piszą obok, za liczbą albo osobno dla każdego pakietu: przeszło wszystko,
// gdy widać cały koniec wyjścia, a przebieg był jeden. Cargo, Go, Gradle, Maven, XCTest i mocha;
// w Playwrighcie tuż nad liczbą stoi wtedy ostatni test, a nie lista padłych.
const PASSED_AT_END = [
  /test result: ok\. [1-9]/u,
  /^ok\s+\S+\s+(?:\(cached\)|\d+(?:\.\d+)?s)/mu,
  /^BUILD SUCCESSFUL/mu,
  /\bTests run: [1-9]\d*, Failures: 0, Errors: 0/u,
  /\bExecuted [1-9]\d* tests?, with 0 failures/u,
  /^\s*[1-9]\d* passing \(/mu,
  /^(?:\[\d+\/\d+\]|Running \d+ tests?|\s*(?:✓|ok|-|·)).*\n+(?:\s*\d+ skipped\n)?\s*[1-9]\d* passed \(/mu,
]

// Cokolwiek zielonego: wystarcza, żeby kod 1 uznać za cudzy.
const PASSED = /(?<![\p{L}\d])[1-9]\d* pass(?:ed|ing)?(?!\p{L})/u
const PASSED_ELSEHOW = /^\s*Passed!\s+-\s+Failed:\s+0/mu

// Komenda ruszyła i skończyła sama: silnik zaczyna wtedy błąd od jej kodu wyjścia. Odmowa zgody
// i blokada niczego nie uruchomiły, a kod 130, 137 albo 143 to sygnał: ktoś ją zabił w połowie.
// Taki błąd nic nie mówi o robocie, więc nikt nie ma się na co krzywić.
export function hasRun(output: string, isError: boolean): boolean {
  return !isError || /^\s*Exit code (?!(?:130|137|143)(?!\d))\d+/u.test(output)
}

export type Result = 'pass' | 'fail' | null

const OWN: Proof = { ownsExit: true, seesEnd: true, runs: 1 }

function matches(text: string, patterns: readonly RegExp[]): number {
  return patterns.reduce((count, pattern) => count + (text.match(pattern)?.length ?? 0), 0)
}

// Wynik przebiegu testów. Padłe testy w wyjściu wygrywają z kodem 0: `npm test | tail` kończy się
// kodem `tail`. Przy kilku podsumowaniach (monorepo) wystarcza jedno czerwone. Zielone podsumowanie
// przy niezerowym kodzie znaczy, że padło coś innego w łańcuchu (`npm test; grep -c x plik`): `null`,
// czyli ani czerwone testy, ani powód do dumy. Gdy kod nie jest kodem testów (pętla, `if`, potok),
// zieleń daje tylko podsumowanie, które mówi o wszystkich testach, po jednym na przebieg.
export function testRun(output: string, isError: boolean, proof: Proof = OWN): Result {
  const text = plain(output)
  const lines = text.split('\n')
  if (lines.some(line => isFailureLine(line) || FAILED_SUMMARY.some(pattern => pattern.test(line)) || (FAILED_COUNT.test(line) && isSummary(line)))) return 'fail'
  const passed = matches(text, ALL_PASSED)
  const hasEnded = PASSED_AT_END.some(pattern => pattern.test(text))
  if (isError) return proof.ownsExit && passed === 0 && !hasEnded && !PASSED_ELSEHOW.test(text) && !lines.some(line => PASSED.test(line) && isSummary(line)) ? 'fail' : null
  if (proof.ownsExit || passed >= proof.runs) return 'pass'
  return hasEnded && proof.runs === 1 && proof.seesEnd ? 'pass' : null
}

// Błąd budowania w wyjściu: `| tail` zjada kod wyjścia, a mina mówi tylko prawdę.
// Podsumowanie ESLinta i stylelinta „✖ 3 problems (0 errors, 3 warnings)” stoi też
// przy samych ostrzeżeniach i kodzie 0: to nie padłe budowanie. Chyba że lint odmawia
// przez limit ostrzeżeń (`--max-warnings 0`): ESLint „too many warnings”, stylelint
// „Max warnings exceeded”; kod 1 zjada wtedy `| tail`. RuboCop liczy wykroczenia i mówi, ile z nich poprawił.
const BUILD_ERROR = /(?<![\p{L}\d])error(?:\[\w+\]|:|\s+TS\d+)|✖\s+[1-9](?!\d*\s+problems?\s+\(0\s+errors?)|too many warnings|max warnings exceeded|(?<!\d)([1-9]\d*) offenses? detected(?!, \1 offenses? corrected)/iu

// Ostatnie słowo narzędzia, które się udało. Po błędzie żadne z nich tego nie pisze: RuboCop (gdy
// poprawił tylko część, łapie go `BUILD_ERROR`), `ruby -c`, esbuild, `claude plugin validate`, cargo,
// vite, Prettier.
const BUILT = [/\bno offenses detected$|\boffenses? corrected$|^Syntax OK$|^⚡ Done in \d|^✔ Validation passed|^\s*Finished .* target\(s\) in \d|^✓ built in \d|^All matched files use Prettier code style!$/gmu]

// Same ostrzeżenia ESLinta: limit ostrzeżeń odmawia dopiero pod tym wierszem.
const ONLY_WARNINGS = /^✖ \d+ problems? \(0 errors, \d+ warnings?\)/mu

// Wynik budowania. Bez własnego kodu wyjścia zieleń daje tylko potwierdzenie narzędzia, po jednym na
// przebieg. Cisza i każdy inny tekst nic nie znaczą: koniec wyjścia, w którym nie widać błędu, stoi też
// pod błędem.
export function buildRun(output: string, isError: boolean, proof: Proof = OWN): Result {
  const text = plain(output)
  if (BUILD_ERROR.test(text) || (isError && proof.ownsExit)) return 'fail'
  if (isError) return null
  if (proof.ownsExit || matches(text, BUILT) >= proof.runs) return 'pass'
  return ONLY_WARNINGS.test(text) && proof.runs === 1 && proof.seesEnd ? 'pass' : null
}
