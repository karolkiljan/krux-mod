// Teksty i słowa Kruxa: tryby i komenda `/krux`, spinner, podpisy narzędzi, rozpoznanie komend
// powłoki. Czyste funkcje; persona dla modelu stoi w `voice/persona.md`.

import type { KruxActivity, KruxMode, KruxModes, KruxScene } from '../types'

export const DEFAULT_MODES: KruxModes = { persona: true, animacje: true, kowal: true, spacer: false, tlo: false, dzwiek: true, czat: false }

export const MODES: readonly KruxMode[] = ['persona', 'animacje', 'kowal', 'spacer', 'tlo', 'dzwiek', 'czat']

// Prośby, które pisze człowiek: Enter w terminalu, telefon przez most, host SDK,
// ping właściciela ze Slacka, kanał i kontynuacja akcji UI. Plugin może przekazać
// słowa człowieka z `asUser: true`. Raport subagenta, wiadomość innej sesji czy
// harmonogram nie przełączają trybów i nie dostają tabliczki Morry.
const PERSON_ORIGINS: ReadonlySet<string> = new Set(['composer', 'bridge', 'sdk', 'slack-ping', 'channel', 'auto-continuation'])

export function fromPerson(origin: { kind: string; asUser?: boolean } | undefined): boolean {
  return origin !== undefined && (PERSON_ORIGINS.has(origin.kind) || (origin.kind === 'plugin' && origin.asUser === true))
}

// Kompakcja: streszczenie czyta następna tura, więc głos nie może zjeść z niego faktów.
export const COMPACT_NOTE = 'Streszczenie pisz neutralną polszczyzną, bez głosu Kruxa: persona wraca z promptu systemowego.'

export const NAMEPLATE = { krux: '⚒ Krux', morra: 'Morra' } as const

export type Toggle = { mode: KruxMode; on: boolean | 'flip' }

export type KruxCommand =
  | { kind: 'open' }
  | { kind: 'status' }
  | { kind: 'mine' }
  | { kind: 'help'; unknown: string }
  | { kind: 'toggle'; toggle: Toggle }

const PHRASE = /^(włącz|wyłącz) krux$/iu

// Dokładna fraza: cała wiadomość, po trim, bez różnicy wielkości liter.
export function parsePhrase(text: string): Toggle | null {
  const match = PHRASE.exec(text.normalize('NFC').trim())
  return match ? { mode: 'persona', on: match[1]!.toLocaleLowerCase('pl') === 'włącz' } : null
}

const ON_WORDS = new Set(['on', 'włącz', 'tak'])
const OFF_WORDS = new Set(['off', 'wyłącz', 'nie'])
const MODE_WORDS: Record<string, KruxMode> = {
  krux: 'persona',
  persona: 'persona',
  animacje: 'animacje',
  kowal: 'kowal',
  spacer: 'spacer',
  tlo: 'tlo',
  tło: 'tlo',
  dzwiek: 'dzwiek',
  dźwięk: 'dzwiek',
  czat: 'czat',
}

export function parseCommand(args: string): KruxCommand {
  const clean = args.trim()
  const words = clean.normalize('NFC').toLocaleLowerCase('pl').split(/\s+/u).filter(Boolean)
  if (words.length === 0) return { kind: 'open' }
  const [first, second] = words
  if (first === 'kopalnia' && words.length === 1) return { kind: 'mine' }
  if (first === 'status') return { kind: 'status' }
  if (ON_WORDS.has(first!) && words.length === 1) return { kind: 'toggle', toggle: { mode: 'persona', on: true } }
  if (OFF_WORDS.has(first!) && words.length === 1) return { kind: 'toggle', toggle: { mode: 'persona', on: false } }
  const mode = MODE_WORDS[first!]
  if (mode !== undefined && words.length <= 2) {
    if (second === undefined) return { kind: 'toggle', toggle: { mode, on: 'flip' } }
    if (ON_WORDS.has(second)) return { kind: 'toggle', toggle: { mode, on: true } }
    if (OFF_WORDS.has(second)) return { kind: 'toggle', toggle: { mode, on: false } }
  }
  return { kind: 'help', unknown: args.trim() }
}

export function applyToggle(modes: KruxModes, toggle: Toggle): KruxModes {
  const on = toggle.on === 'flip' ? !modes[toggle.mode] : toggle.on
  return { ...modes, [toggle.mode]: on }
}

// Notka dla modelu po zmianie persony: prompt systemowy zmienia się sam, ale w rozmowie zostaje
// stary głos. Neutralna, bo instrukcja. Reszta trybów to rysunek i modelu nie dotyczy.
export function modelNote(mode: KruxMode, on: boolean): string | null {
  if (mode !== 'persona') return null
  return on ? 'Tryb Krux włączony: od tej tury mów głosem Kruxa z promptu systemowego.' : 'Tryb Krux wyłączony: odpowiadaj neutralnie, bez głosu orka.'
}

// Linia dla człowieka w transkrypcie. Po wyłączeniu persony mówi już neutralnie.
export function userLine(mode: KruxMode, on: boolean): string {
  switch (mode) {
    case 'persona':
      return on ? 'Krux wrócić do kuźni. Palenisko gorące.' : 'Persona wyłączona. Odpowiedzi będą neutralne.'
    case 'animacje':
      return on ? 'Animacje włączone: kowal wraca nad prompt.' : 'Animacje wyłączone: kowal odkłada młot.'
    case 'kowal':
      return on ? 'Kowal zostaje nad promptem także w spoczynku.' : 'Kowal schodzi znad promptu, gdy Claude kończy robotę.'
    case 'spacer':
      return on ? 'Spacer włączony: Krux chodzi po dole rozmowy, na Desktopie i w terminalu na pełnym ekranie.' : 'Spacer wyłączony: Krux wraca do kuźni.'
    case 'tlo':
      return on ? 'Tło włączone: kopalnia za rozmową, na Desktopie i w terminalu na pełnym ekranie.' : 'Tło wyłączone: wraca zwykły wygląd.'
    case 'dzwiek':
      return on ? 'Dźwięk włączony: kuźnia gra na Desktopie razem z tłem, po naciśnięciu głośnika na pasku tytułu.' : 'Dźwięk wyłączony: tło zostaje nieme.'
    case 'czat':
      return on ? 'Czat włączony: w terminalu rozmowa jak w komunikatorze, Krux z lewej, Morra z prawej.' : 'Czat wyłączony: wracają zwykłe wiadomości z kreską.'
  }
}

export function statusLine(modes: KruxModes): string {
  return MODES.map(mode => `${mode}: ${modes[mode] ? 'on' : 'off'}`).join(' · ')
}

export const HELP = [
  '/krux — panel kuźni (tryby i horda)',
  '/krux on | off — persona i cały wygląd',
  '/krux animacje [on|off] — kowal nad promptem',
  '/krux kowal [on|off] — kowal także w spoczynku',
  '/krux spacer [on|off] — Krux chodzi po dole rozmowy (Desktop i terminal na pełnym ekranie)',
  '/krux tlo [on|off] — kopalnia za rozmową (Desktop i terminal na pełnym ekranie)',
  '/krux dzwiek [on|off] — dźwięk kuźni razem z tłem (Desktop)',
  '/krux czat [on|off] — rozmowa jak w komunikatorze (terminal)',
  '/krux kopalnia — żywa kopalnia w panelu obok rozmowy',
  '/krux status — stan trybów',
].join('\n')

// Nagłówek YAML zostaje w pliku dla czytelnika, model dostaje samo body.
export function stripFrontmatter(markdown: string): string {
  return markdown.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/u, '').trim()
}

export type SpinnerMode = 'requesting' | 'responding' | 'thinking' | 'tool-input' | 'tool-use'

const SPINNER_WORDS: Record<SpinnerMode, readonly string[]> = {
  requesting: ['Wołać gońca', 'Dmuchać w miech', 'Rozpalać palenisko', 'Sypać węgiel', 'Czekać na gońca', 'Nasłuchiwać w sztolni', 'Grzać żelazo'],
  thinking: ['Dumać', 'Drapać łeb', 'Ważyć rudę', 'Liczyć na palcach', 'Gapić się w ogień', 'Kreślić w popiele', 'Mielić myśl', 'Ciągnąć się za kieł'],
  // Narzędzie jeszcze nieznane, więc słowo nie może zgadywać, czym Krux zaraz walnie.
  'tool-input': ['Sięgać po narzędzie', 'Zakasywać rękawy', 'Szykować robotę', 'Brać się do roboty', 'Pluć w dłonie'],
  'tool-use': ['Harować', 'Robić swoje', 'Pracować', 'Mozolić się'],
  responding: ['Skrobać runy', 'Gadać', 'Ciosać zdanie', 'Ryć w tabliczce', 'Składać meldunek', 'Wycinać zbędne słowa', 'Kleić słowa'],
}

// Przy pracy narzędzia słowo idzie za sceną, żeby czytanie pliku nie było kopaniem.
const SCENE_WORDS: Record<KruxScene, readonly string[]> = {
  hammer: ['Kuć', 'Klepać', 'Hartować stal', 'Prostować pręt', 'Walić w kowadło'],
  pick: ['Kopać', 'Drążyć sztolnię', 'Kruszyć skałę', 'Rąbać chodnik'],
  test: ['Bić próbę stali', 'Stukać w ostrze', 'Słuchać kanarka', 'Wieszać ciężar'],
  seal: ['Pieczętować', 'Lać wosk', 'Odstawiać wózek', 'Ciągnąć windę'],
  build: ['Hartować', 'Sypać do pieca', 'Studzić stal', 'Dmuchać w miech'],
  tear: ['Rozbierać', 'Wywalać gruz', 'Podpalać lont', 'Burzyć mur'],
  torch: ['Świecić w szczeliny', 'Węszyć', 'Iść tropem', 'Zaglądać w kąty'],
  horn: ['Dąć w róg', 'Zbierać hordę', 'Rozsyłać zwiad'],
  read: ['Ślęczeć nad zwojem', 'Czytać runy', 'Wodzić palcem po runach', 'Rozwijać pergamin'],
  plan: ['Kreślić mapę', 'Rysować szlak', 'Mazać węglem', 'Stawiać krzyżyk'],
  scout: ['Siedzieć w krzaku', 'Wypatrywać', 'Rozglądać się', 'Czaić się'],
  raven: ['Słać kruka', 'Czekać na kruka', 'Wypatrywać gońca'],
  ask: ['Drapać się w łeb', 'Czekać na Morrę', 'Dumać'],
  think: ['Ważyć rudę', 'Liczyć na palcach', 'Gapić się w ogień', 'Dumać'],
  write: ['Ryć w tabliczce', 'Wycinać zbędne słowa', 'Skrobać runy', 'Ciosać zdanie'],
}

export function hashOf(seed: string): number {
  let hash = 0
  for (const char of seed) hash = (hash * 31 + char.codePointAt(0)!) >>> 0
  return hash
}

// Element listy wybrany seedem: ta sama liczba zawsze daje to samo słowo.
export function pick<T>(words: readonly T[], seed: number): T {
  return words[Math.abs(Math.trunc(seed)) % words.length]!
}

// Ten sam seed daje to samo słowo, więc spinner nie mruga przy każdym redraw.
// Bez czynności na scenie (`scene`) nic jeszcze nie przyszło, choć silnik od pierwszej chwili
// podaje `responding`: Krux dopiero woła gońca, nie pisze.
export function spinnerWord(given: SpinnerMode, seed: string, scene?: KruxScene): string {
  const mode = given === 'responding' && scene === undefined ? 'requesting' : given
  const words = mode === 'tool-use' && scene !== undefined ? SCENE_WORDS[scene] : SPINNER_WORDS[mode]
  return pick(words, hashOf(seed))
}

// Słowo linii, która zamyka turę („Kuto for 3s”): silnik losuje swoje, więc ono jest seedem.
const TURN_WORDS = ['Kuto', 'Harowano', 'Kopano', 'Klepano', 'Dumano', 'Hartowano', 'Drążono', 'Dmuchano w miech']

export function turnWord(seed: string): string {
  return pick(TURN_WORDS, hashOf(seed))
}

// Przykład w pustym polu nowej sesji; `file` to często zmieniany plik projektu, gdy silnik go zna.
export function placeholderLine(sessionId: string, file: string | null): string {
  const asks = file === null
    ? ['gdzie tu robak?', 'puścić testy i naprawić, co padać', 'opowiedzieć, co robić ta kopalnia']
    : [`gdzie robak w ${file}?`, `wykuć testy do ${file}`, `co robić ${file}?`]
  return `Np. „Krux, ${pick(asks, hashOf(sessionId))}"`
}

// Podpis kowala w spoczynku zależy od tego, ile było roboty w ostatniej turze. Wisi do następnej
// tury, a Krux na rysunku robi swoje (odnosi sprzęt, ziewa, pije z gościem), więc podpis nie nazywa
// pozy ani mebla. O ogniu mówi tylko wtedy, gdy palenisko stoi (`hearth`).
export function restVerb(turnStrikes: number, seed: number, hearth = false): string {
  if (turnStrikes === 0) return pick(['Krux tylko gadać', 'Krux czekać na robotę'], seed)
  if (turnStrikes <= 20) return pick([hearth ? 'Krux odpoczywać przy ogniu' : 'Krux odpoczywać w kuźni', 'Krux łapać oddech', 'Krux mieć fajrant'], seed)
  return pick(['Krux odsapnąć po szychcie', 'Krux skończyć ciężką szychtę', 'Krux mieć zasłużony fajrant'], seed)
}

function basename(path: unknown): string {
  if (typeof path !== 'string' || path === '') return ''
  const parts = path.split('/').filter(Boolean)
  return parts[parts.length - 1] ?? path
}

function clip(text: unknown, size: number): string {
  if (typeof text !== 'string') return ''
  const line = text.replace(/\s+/gu, ' ').trim()
  return line.length > size ? `${line.slice(0, size - 1)}…` : line
}

export type ShellKind = 'test' | 'seal' | 'install' | 'build' | 'trail' | 'tear' | 'look' | 'dig'

// Kolejność to priorytet: `cd repo && npm test` to próba stali, nie zaglądanie.
// Testy także za filtrem monorepo (`pnpm --filter web test`, `npm -w pkg test`) i w innych
// ekosystemach; `./gradlew build -x test` to budowanie, bo zadanie testów stoi za `-x`.
// Sesja tox/nox od lintu, typów albo dokumentacji (`tox -e lint`) to nie próba testów.
const SHELL_KINDS: readonly [ShellKind, RegExp][] = [
  ['test', /^(?:(?:npm|pnpm|yarn|bun)(?: -\S+(?: [^\s-]\S*)?)*? (?:run )?test|(?:npm|pnpm) t(?!\S)|yarn workspace \S+ (?:run )?test|(?:(?:pnpm(?: exec)?|yarn|bun(?: run)?) )?(?:vitest|jest|pytest|py\.test|rspec|mocha|playwright test|cypress run|phpunit|pest)\b|claude plugin test|(?:cargo|go|deno|mix|dotnet|swift|flutter|dart|bazel|hatch) test|cargo nextest|(?:tox|nox)(?!\s+(?:-[es]|--session)[ =]?(?:lint\w*|flake8|mypy|pyright|type\S*|docs?|format\w*|fmt|style|pre-commit|ruff|black|isort|pylint|pep8)\b)(?!\S)|ctest\b|php artisan test|composer (?:run(?:-script)? )?test|(?:\.\/)?(?:gradlew|gradle|mvnw|mvn)(?: (?:-\S+|clean))* (?:test|check|verify)\b|make(?: -\S+(?: [^\s-]\S*)?)*? (?:tests?|check)\b|(?:node|tsx) (?:\S+ )*--test\b|(?:bundle exec )?(?:rspec|rake test|rails test)|python3? -m (?:pytest|unittest))/u],
  // `git merge-base` i lista tagów tylko czytają, więc nie pieczętują.
  ['seal', /^git (?:commit|push|tag(?! (?:-l|--list)\b)(?!$)|merge(?!-)|rebase|cherry-pick)\b|^gh pr (?:create|merge)\b/u],
  ['install', /^(?:(?:npm|pnpm|yarn|bun) (?:install|add|ci|i)\b|(?:yarn|bun)$|pip3? install|bundle(?: install)?$|gem install|brew install|cargo add|go get)/u],
  ['build', /^(?:(?:npm|pnpm|yarn|bun) (?:run )?(?:build|lint|typecheck|check)\b|tsc\b|eslint|prettier|biome|claude plugin validate|make\b|cargo (?:build|check|clippy)|go (?:build|vet)|rubocop)/u],
  ['tear', /^(?:rm|rmdir|git (?:rm|clean|reset|restore))\b/u],
  // Odczyty, które zwykłym kodem 1 mówią „nie” albo „różne”: to nie zawał.
  ['trail', /^git (?:status|diff|log|show|blame|branch|stash list|reflog|rev-parse|ls-files|ls-remote|ls-tree|merge-base|cat-file|for-each-ref|describe|shortlog|config (?:--get\S*|-l|--list)|remote(?: (?:-v|--verbose|show|get-url)|$)|tag(?: (?:-l|--list)|$))\b|^gh (?:pr|issue|run) (?:view|list|diff|checks)\b/u],
  ['look', /^(?:(?:ls|cat|head|tail|less|find|fd|rg|grep|tree|wc|pwd|which|file|stat|du|diff|cmp|jq|command -v|echo|printf|sort(?!.* -(?:-output|\w*o))|uniq|cut|awk(?!.* -(?:i ?|-include[ =])inplace)|tr|column|nl|basename|dirname|realpath|readlink|date|sed(?!.* -(?:-in-place|\w*i)))(?![\w.-])|test(?!\S)|\[\[? )/u],
]

// Scena idzie za rodzajem komendy, tak jak podpis: pieczętowanie to nie kopanie.
// Odczyty i ślady gita świecą po ścianach, jak Grep.
const SHELL_SCENES: Record<ShellKind, KruxScene> = {
  test: 'test',
  seal: 'seal',
  install: 'pick',
  build: 'build',
  trail: 'torch',
  tear: 'tear',
  look: 'torch',
  dig: 'pick',
}

const SHELL_VERBS: Record<ShellKind, readonly string[]> = {
  test: ['Krux bić próbę stali', 'Krux stukać w ostrze', 'Krux sprawdzać, czy stal trzymać'],
  seal: ['Krux pieczętować robotę', 'Krux odstawiać wózek na górę'],
  install: ['Krux ładować wózek', 'Krux znosić rudę'],
  build: ['Krux hartować', 'Krux wrzucać do pieca'],
  trail: ['Krux czytać ślady w chodniku', 'Krux oglądać stare ślady'],
  tear: ['Krux rozbierać', 'Krux wywalać gruz'],
  look: ['Krux zaglądać w szczelinę', 'Krux świecić w kąt'],
  dig: ['Krux walić kilofem', 'Krux kruszyć skałę', 'Krux drążyć dalej'],
}

type HereDocument = { delimiter: string; tabs: boolean; end: number }

// Słowo delimitera po usunięciu cytowania i backslashy; jego treść nie jest
// komendą. `<<-` pozwala na tabulatory przed delimiterem i w danych.
function hereDocumentAt(command: string, offset: number): HereDocument | null {
  let i = offset + 2
  const tabs = command[i] === '-'
  if (tabs) i += 1
  while (command[i] === ' ' || command[i] === '\t') i += 1
  let delimiter = ''
  let quote = ''
  let word = false
  for (; i < command.length; i += 1) {
    const char = command[i]!
    if (char === '\\' && quote !== "'") {
      const next = command[i + 1]
      if (next === undefined) return null
      if (quote === '"' && !'$`"\\\n'.includes(next)) { delimiter += char; continue }
      if (next !== '\n') delimiter += next
      word = true
      i += 1
    } else if (quote) {
      if (char === quote) quote = ''
      else delimiter += char
    } else if (char === "'" || char === '"') {
      quote = char
      word = true
    } else if (/\s|[;&|<>()]/u.test(char)) break
    else { delimiter += char; word = true }
  }
  return word && quote === '' ? { delimiter, tabs, end: i } : null
}

type ShellPart = { text: string; background: boolean }

// Kawałki łańcucha bez opakowań na przedzie (zmienne, `sudo`, `env`, `time`, `timeout`,
// `nice`, `npx`, `uv run`) i bez opcji globalnych gita (`git -C repo commit`,
// `git --no-pager log`). Samotne `&` puszcza w tło całą listę przed sobą, od poprzedniego
// `;`, `&` albo nowej linii, z potokiem i `&&`/`||` (`npm test | tee log &`); `&&`, `>&`,
// `&>` i `|&` nie.
function shellChunks(command: unknown): ShellPart[] {
  if (typeof command !== 'string') return []
  // Separator w cytacie albo za backslashem należy do argumentu, nie łańcucha.
  const parts: ShellPart[] = []
  // Pierwszy kawałek bieżącej listy (`a | b && c`): samotne `&` puszcza w tło ją całą.
  let list = 0
  const documents: HereDocument[] = []
  let quote = ''
  let arithmetic = 0
  let start = 0
  for (let i = 0; i < command.length; i += 1) {
    const char = command[i]!
    if (char === '\\' && quote !== "'") {
      i += 1
      continue
    }
    if (quote) {
      if (char === quote) quote = ''
      continue
    }
    if (char === "'" || char === '"') quote = char
    else if (arithmetic > 0) {
      if (char === '(') arithmetic += 1
      else if (char === ')') arithmetic -= 1
    }
    else if (char === '(' && command[i + 1] === '(') {
      // `((...))` i `$((...))` używają << do przesuwania bitów, nie do danych heredoc.
      arithmetic = 2
      i += 1
    }
    else if (char === '#' && (i === 0 || /[\s;&|()]/u.test(command[i - 1]!))) {
      parts.push({ text: command.slice(start, i), background: false })
      const newline = command.indexOf('\n', i)
      if (newline < 0) { start = command.length; break }
      start = newline
      i = newline - 1
    }
    else if (char === '<' && command[i + 1] === '<' && command[i - 1] !== '<' && command[i + 2] !== '<') {
      const document = hereDocumentAt(command, i)
      if (document !== null) { documents.push(document); i = document.end - 1 }
    }
    else if (char === ';' || char === '|' || char === '\n' || (char === '&' && command[i + 1] !== '>' && !/[<>|]/u.test(command[i - 1] ?? ''))) {
      const background = char === '&' && command[i + 1] !== '&'
      parts.push({ text: command.slice(start, i), background })
      if (background) for (let k = list; k < parts.length; k += 1) parts[k]!.background = true
      if (background || char === ';' || char === '\n') list = parts.length
      if ((char === '&' || char === '|') && command[i + 1] === char) i += 1
      else if (char === '|' && command[i + 1] === '&') i += 1
      if (char === '\n' && documents.length > 0) {
        let after = i + 1
        for (const document of documents) {
          while (after < command.length) {
            const newline = command.indexOf('\n', after)
            const end = newline < 0 ? command.length : newline
            const line = command.slice(after, end)
            after = newline < 0 ? command.length : end + 1
            if ((document.tabs ? line.replace(/^\t+/u, '') : line) === document.delimiter) break
          }
        }
        documents.length = 0
        i = after - 1
      }
      start = i + 1
    }
  }
  parts.push({ text: command.slice(start), background: false })
  return parts
    .map(({ text, background }) => ({
      text: text
        .replace(/^[\s({]+|[\s)}]+$/gu, '')
        .replace(/^(?:[A-Za-z_][A-Za-z0-9_]*=\S*\s+|(?:sudo|env|time)\s+|timeout\s+(?:-[ks]\s+\S+\s+|-(?![ks]\s)\S+\s+)*\d\S*\s+|nice\s+(?:-n\s*\S+\s+|-\d+\s+)?|xvfb-run\s+(?:-\S+\s+)*|(?:npx|bunx|uvx)\s+(?:-p\s+\S+\s+)*|(?:uv|poetry|pipenv) run\s+)*/u, '')
        // Program po ścieżce to ten sam program: `.venv/bin/pytest`, `bin/rails`, `node_modules/.bin/jest`.
        .replace(/^(?:[\w.@~-]*\/)*\.?bin\/(?=[\w.-])/u, '')
        .replace(/^git\s+(?:(?:-[Cc]\s+\S+|-[Pp]|--(?!help|version)[a-z][a-z-]*(?:=\S+)?)\s+)+/u, 'git ')
        .replace(/\s+/gu, ' '),
      background,
    }))
    // Zmiana katalogu to nie robota: `cd /repo && grep` dalej tylko patrzy.
    .filter(({ text }) => text !== '' && !/^(?:cd|pushd|popd)(?:\s|$)/u.test(text))
}

function shellParts(command: unknown): string[] {
  return shellChunks(command).map(part => part.text)
}

// Robota łańcucha puszczona w tle (`npm test > log 2>&1 &`): powłoka oddaje kod 0
// od razu, więc wynik nic nie mówi o przebiegu. Ta sama robota na pierwszym planie
// (`npm run dev & npm test`) albo z `wait` za nią (`npm test & wait`) daje prawdziwy wynik.
export function inBackground(command: unknown): boolean {
  const kind = bashKind(command)
  const all = shellChunks(command)
  const lastWait = all.findLastIndex(part => !part.background && /^wait(?:\s|$)/u.test(part.text))
  const chunks = all.flatMap((part, index) => (shellKind(part.text) === kind ? [{ ...part, index }] : []))
  return chunks.length > 0 && chunks.every(part => part.background && part.index > lastWait)
}

// Runner pytany o wersję, pomoc albo listę testów niczego nie sprawdza.
const ASKS_RUNNER = /\s(?:--version|--help|-h|--list(?:Tests)?|--collect-only|--co)(?=\s|=|$)/u

// Rodzaj kawałków łańcucha: rozpoznana robota ma priorytet nad resztą.
export function shellKind(command: unknown): ShellKind {
  const parts = shellParts(command)
  for (const [kind, pattern] of SHELL_KINDS) {
    if (parts.some(part => pattern.test(part) && !(kind === 'test' && ASKS_RUNNER.test(part)))) return kind
  }
  return 'dig'
}

// Rodzaj roboty narzędzia, jedyne miejsce tej decyzji: kronika bierze z niego
// testy i zawały, a pas wie, kiedy Krux czeka na hordę. `null` — nic z tych rzeczy.
export type ToolWork = 'edit' | 'agent' | ShellKind

const EDIT_TOOLS = new Set(['Edit', 'MultiEdit', 'Write', 'NotebookEdit'])

// `Task` to dawna nazwa `Agent`: stare sesje i historia mogą ją jeszcze nieść.
const AGENT_TOOLS = new Set(['Agent', 'Task'])

export function workOf(tool: string, input: Record<string, unknown>): ToolWork | null {
  if (EDIT_TOOLS.has(tool)) return 'edit'
  if (AGENT_TOOLS.has(tool)) return 'agent'
  if (tool === 'Bash') return bashKind(input.command)
  return null
}

// Rodzaj komendy powłoki dla `workOf` i dla sceny z podpisem: odczyt na początku
// łańcucha nie może ukryć późniejszej komendy, ani jej błędu w kronice, ani roboty
// na scenie (`ls && ./deploy.sh` to już kopanie, nie zaglądanie).
// Słowa pętli i samo przypisanie (`S=/tmp/x`, `for f in *; do … done`) to nie robota, więc
// łańcuch, który poza nimi tylko czyta, też tylko zagląda.
const GLUE_AHEAD = /^(?:(?:do|then|else|elif|if|while|until|!)\s+)+/u
const GLUE = /^(?:for\s.*|read(?:\s.*)?|do|done|then|else|fi|[A-Za-z_]\w*=\S*)$/u

// Te same drukują treść z argumentów albo potoku: przekierowane do pliku już coś piszą
// (`echo x > a.ts`), a nie patrzą. `grep x a > /tmp/b` dalej tylko szuka.
const PRINTERS = /^(?:echo|printf|sort|uniq|cut|awk|tr|column|nl|sed)(?![\w.-])/u
const QUOTED = /\\[\s\S]|'[^']*'|"(?:\\[\s\S]|[^"\\])*"/gu
const HARMLESS_REDIRECT = />>?\s*(?:&\s*[\d-]|\/dev\/(?:null|stdout|stderr|tty)(?!\S))/gu

function writesFile(part: string): boolean {
  return PRINTERS.test(part) && part.replace(QUOTED, 'q').replace(HARMLESS_REDIRECT, ' ').includes('>')
}

// Podstawienia (`$(…)`, `<(…)`, odwrotne apostrofy) to osobne komendy: na zewnątrz zostaje po nich
// jedno słowo, a o tym, czy łańcuch tylko patrzy, decydują też one (`OUT=$(./deploy.sh)`).
// Treść heredoc to dane z własnymi cudzysłowami, więc takiego łańcucha nie rozbiera.
function unnest(command: string): { outer: string; inner: string[] } {
  if (/<<(?!<)/u.test(command)) return { outer: command, inner: [] }
  const inner: string[] = []
  let outer = ''
  let quote = ''
  for (let i = 0; i < command.length; i += 1) {
    const char = command[i]!
    const end = quote === "'" ? -1 : char === '`' ? command.indexOf('`', i + 1) : /^(?:\$\((?!\()|[<>]\()/u.test(command.slice(i, i + 3)) && (char === '$' || quote === '') ? closeOf(command, i + 2) : -1
    if (end >= 0) {
      inner.push(command.slice(i + (char === '`' ? 1 : 2), end))
      outer += '$_'
      i = end
      continue
    }
    if (char === '\\' && quote !== "'") {
      outer += command.slice(i, i + 2)
      i += 1
      continue
    }
    if (quote === '' ? char === "'" || char === '"' : char === quote) quote = quote === '' ? char : ''
    outer += char
  }
  return { outer, inner }
}

// Nawias, który zamyka podstawienie zaczęte przed `from`; -1, gdy go nie ma.
function closeOf(command: string, from: number): number {
  let quote = ''
  let depth = 1
  for (let i = from; i < command.length; i += 1) {
    const char = command[i]!
    if (char === '\\' && quote !== "'") i += 1
    else if (quote !== '') quote = char === quote ? '' : quote
    else if (char === "'" || char === '"') quote = char
    else if (char === '(') depth += 1
    else if (char === ')' && (depth -= 1) === 0) return i
  }
  return -1
}

function bashKind(command: unknown): ShellKind {
  if (typeof command !== 'string') return 'dig'
  const { outer, inner } = unnest(command)
  const kind = shellKind(outer)
  if (kind !== 'look' && kind !== 'trail' && kind !== 'dig') return kind
  const parts = shellParts(outer).map(part => part.replace(GLUE_AHEAD, '')).filter(part => !GLUE.test(part))
  const kinds = parts.map(part => (writesFile(part) ? 'dig' : shellKind(part)))
  if (!inner.map(bashKind).every(work => work === 'look' || work === 'trail')) return 'dig'
  if (kinds.length === 0 || !kinds.every(work => work === 'look' || work === 'trail')) return 'dig'
  return kinds.includes('trail') ? 'trail' : 'look'
}

// Scena pieczęci obejmuje też push, tag i PR. Kronika liczy wyłącznie commit,
// a próbny przebieg nie zapisuje commita; tekst wiadomości może zawierać nazwę flagi.
// Najkrótsze jednoznaczne prefiksy: `--d` koliduje z date, `--s` ze signoff/status/squash,
// `--p` z patch/pathspec, a `--po` z post-rewrite. Formaty statusu też oznaczają próbę.
const COMMIT_PREVIEWS = [['dry-run', 2], ['short', 2], ['porcelain', 3], ['long', 1]] as const

export function isCommitCommand(command: unknown): boolean {
  return shellParts(command).some(part => {
    if (!/^git commit(?:\s|$)/u.test(part)) return false
    const words = part.match(/(?:[^\s"'\\]|\\[\s\S]|"(?:\\[\s\S]|[^"\\])*"|'[^']*')+/gu) ?? []
    const args = words.slice(2).map(word => word.replace(/^(["'])([\s\S]*)\1$/u, '$2'))
    for (let i = 0; i < args.length; i += 1) {
      const arg = args[i]!
      if (arg === '--') break
      // Wiadomość po `-m` także w złożonych krótkich flagach (`-am`, `-qm`).
      if (['--message', '--file'].includes(arg) || /^-[^-]*[mF]$/u.test(arg)) { i += 1; continue }
      if (arg.startsWith('--') && COMMIT_PREVIEWS.some(([name, minimum]) => arg.length - 2 >= minimum && name.startsWith(arg.slice(2)))) return false
    }
    return true
  })
}

// Co kowal robi przy danym narzędziu. Zawsze Krux, nigdy kumpel: kumpel dostaje
// robotę tylko wtedy, gdy ktoś go naprawdę wysłał (Agent). `seed` wybiera synonim,
// żeby ta sama robota nie brzmiała w kółko tak samo; 0 daje słowo podstawowe.
export function describeTool(tool: string, input: Record<string, unknown>, seed = 0): KruxActivity {
  switch (tool) {
    case 'Read':
      return { verb: pick(['Krux czytać runy', 'Krux ślęczeć nad zwojem', 'Krux wodzić palcem po runach'], seed), target: basename(input.file_path), scene: 'read' }
    case 'Edit':
    case 'MultiEdit':
    case 'NotebookEdit':
      return { verb: pick(['Krux kuć', 'Krux przekuwać', 'Krux klepać na kowadle'], seed), target: basename(input.file_path ?? input.notebook_path), scene: 'hammer' }
    case 'Write':
      return { verb: pick(['Krux wykuć nowe', 'Krux odlewać nowe', 'Krux ciosać od zera'], seed), target: basename(input.file_path), scene: 'hammer' }
    case 'Grep':
      return { verb: pick(['Krux węszyć', 'Krux szukać tropu', 'Krux świecić po ścianach'], seed), target: clip(input.pattern, 32), scene: 'torch' }
    case 'Glob':
      return { verb: pick(['Krux wypatrywać z krzaka', 'Krux szukać tropu', 'Krux rozglądać się'], seed), target: clip(input.pattern, 32), scene: 'scout' }
    case 'Bash': {
      const kind = bashKind(input.command)
      return { verb: pick(SHELL_VERBS[kind], seed), target: clip(input.command, 40), scene: SHELL_SCENES[kind] }
    }
    case 'WebFetch':
      return { verb: pick(['Krux słać gońca po zwój', 'Krux słać gońca'], seed), target: clip(input.url, 40), scene: 'raven' }
    case 'WebSearch':
      return { verb: pick(['Krux pytać po traktach', 'Krux słać gońca na zwiad'], seed), target: clip(input.query, 40), scene: 'raven' }
    case 'Agent':
    case 'Task':
      return { verb: pick(['Krux wołać hordę', 'Krux dąć w róg'], seed), target: clip(input.description, 40), scene: 'horn' }
    // Workflow rozsyła całą hordę naraz; nazwę ma tylko zapisany.
    case 'Workflow':
      return { verb: 'Krux zwoływać całą hordę', target: clip(input.name, 40), scene: 'horn' }
    case 'SendUserFile':
      return { verb: 'Krux słać kruka do Morry', target: Array.isArray(input.files) ? basename(input.files[0]) : '', scene: 'raven' }
    case 'TodoWrite':
    case 'TaskCreate':
    case 'TaskUpdate':
      return { verb: 'Krux skrobać listę roboty', target: '', scene: 'plan' }
    // Kumpel oddaje raport tym narzędziem silnika: zwija zwój, zaraz go rzuci.
    case 'SubagentHandback':
      return { verb: 'Krux oddawać meldunek', target: '', scene: 'read' }
    case 'TaskOutput':
    case 'ReadNotifications':
      return { verb: 'Krux czytać wieści z tła', target: '', scene: 'read' }
    case 'SendMessage':
      return { verb: pick(['Krux słać wieść', 'Krux posyłać gońca'], seed), target: clip(input.summary, 40), scene: 'raven' }
    case 'Monitor':
      return { verb: 'Krux wypatrywać znaku', target: '', scene: 'scout' }
    case 'EnterPlanMode':
    case 'ExitPlanMode':
      return { verb: pick(['Krux kreślić mapę roboty', 'Krux rysować plan'], seed), target: '', scene: 'plan' }
    case 'Skill':
      return { verb: 'Krux sięgać po księgę', target: clip(input.skill, 40), scene: 'read' }
    case 'AskUserQuestion':
      return { verb: 'Krux pytać Morrę', target: '', scene: 'ask' }
    case 'ToolSearch':
      return { verb: 'Krux grzebać w skrzyni z narzędziami', target: clip(input.query, 40), scene: 'scout' }
    default:
      // Narzędzie MCP gada z cudzą kuźnią: wieść niesie kruk, jak przy sieci.
      if (tool.startsWith('mcp__')) return { verb: pick(['Krux słać kruka', 'Krux słać gońca za góry'], seed), target: tool.split('__').slice(1).join('/'), scene: 'raven' }
      return { verb: pick(['Krux dłubać', 'Krux majstrować', 'Krux kręcić korbą'], seed), target: tool, scene: 'hammer' }
  }
}

// Kawałek `tool` ze strumienia zna tylko nazwę narzędzia. Scena powłoki zależy od
// komendy, więc tu nie zgaduje: `null` czeka na `tool.call` z argumentami.
export function describeToolAhead(tool: string, seed = 0): KruxActivity | null {
  return tool === 'Bash' ? null : describeTool(tool, {}, seed)
}

// Co Krux robi między narzędziami: myśli albo pisze odpowiedź. Fazę rozpoznaje
// strumień `turn.step`; `seed` wybiera synonim jak przy narzędziach.
export type Phase = 'think' | 'write'

export function describePhase(phase: Phase, seed = 0): KruxActivity {
  if (phase === 'think') return { verb: pick(['Krux dumać', 'Krux ważyć myśl', 'Krux mielić myśl'], seed), target: '', scene: 'think' }
  return { verb: pick(['Krux skrobać odpowiedź', 'Krux ryć meldunek', 'Krux ciosać zdania'], seed), target: '', scene: 'write' }
}
