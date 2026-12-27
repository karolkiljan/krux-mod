// Teksty i słowa Kruxa: tryby i komenda `/krux`, spinner, sceny i podpisy narzędzi. Czyste funkcje;
// komendy powłoki rozpoznaje `shell.ts`, a persona dla modelu stoi w `voice/persona.md`.

import type { KruxActivity, KruxMode, KruxModes, KruxScene } from '../types'
import { shellKind, shellWork } from './shell'
import type { ShellKind } from './shell'
import { graphemes } from './terminal-text'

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
      return on ? 'Spacer włączony: w spoczynku Krux chodzi po dole rozmowy, na Desktopie i w terminalu na pełnym ekranie. W terminalu z trybem `czat` łazi po drabinach na całej wysokości okna.' : 'Spacer wyłączony: Krux zostaje w kuźni.'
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
  '/krux spacer [on|off] — w spoczynku Krux chodzi po dole rozmowy (Desktop i terminal na pełnym ekranie), a w terminalu z trybem czat po drabinach na całej wysokości okna',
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
  wait: ['Czekać na znak', 'Łapać oddech', 'Liczyć krople ze stropu'],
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

// Podpis pustej kuźni, gdy Krux chodzi po rozmowie (tryb `spacer`).
export function strollVerb(seed: number): string {
  return pick(['Krux pójść na spacer', 'Krux prostować nogi', 'Krux wyjść na powietrze'], seed)
}

function basename(path: unknown): string {
  if (typeof path !== 'string' || path === '') return ''
  const parts = path.split('/').filter(Boolean)
  return parts[parts.length - 1] ?? path
}

// Adres bez `https://`: w krótkim podpisie liczy się miejsce, nie protokół.
function address(url: unknown): string {
  return typeof url === 'string' ? url.replace(/^https?:\/\/(?:www\.)?/u, '') : ''
}

function clip(text: unknown, size: number): string {
  if (typeof text !== 'string') return ''
  const line = text.replace(/\s+/gu, ' ').trim()
  if (line.length <= size) return line
  // Całe grafemy: emoji przecięte w pół zostawiałoby w podpisie znak zastępczy.
  let kept = ''
  for (const letter of graphemes(line.slice(0, 2 * size))) {
    if (kept.length + letter.length > size - 1) break
    kept += letter
  }
  return `${kept}…`
}

// Scena idzie za rodzajem komendy, tak jak podpis. Komenda, która robi to samo co narzędzie, ma jego
// scenę: `cat` jak Read, `grep` jak Grep, `ls` jak Glob, `sed -i` jak Edit, `ssh` jak WebFetch.
const SHELL_SCENES: Record<ShellKind, KruxScene> = {
  test: 'test',
  seal: 'seal',
  install: 'pick',
  build: 'build',
  wait: 'wait',
  glass: 'scout',
  far: 'raven',
  dig: 'pick',
  shape: 'hammer',
  tear: 'tear',
  path: 'plan',
  haul: 'pick',
  news: 'raven',
  trail: 'torch',
  look: 'torch',
  runes: 'read',
  roam: 'scout',
}

const READING = ['Krux czytać runy', 'Krux ślęczeć nad zwojem', 'Krux wodzić palcem po runach'] as const
const SHAPING = ['Krux kuć', 'Krux przekuwać', 'Krux klepać na kowadle'] as const
const GLASS = ['Krux patrzeć przez lunetę', 'Krux wypatrywać z daleka'] as const
const FAR = ['Krux słać kruka', 'Krux słać gońca za góry'] as const
const LISTING = ['Krux skrobać listę roboty', 'Krux stawiać krzyżyki na mapie'] as const

const SHELL_VERBS: Record<ShellKind, readonly string[]> = {
  test: ['Krux bić próbę stali', 'Krux stukać w ostrze', 'Krux sprawdzać, czy stal trzymać'],
  seal: ['Krux pieczętować robotę', 'Krux odstawiać wózek na górę'],
  install: ['Krux ładować wózek', 'Krux znosić rudę'],
  build: ['Krux hartować', 'Krux wrzucać do pieca'],
  wait: ['Krux czekać na znak', 'Krux czekać cierpliwie'],
  glass: GLASS,
  far: FAR,
  dig: ['Krux walić kilofem', 'Krux kruszyć skałę', 'Krux drążyć dalej'],
  shape: SHAPING,
  tear: ['Krux rozbierać', 'Krux wywalać gruz'],
  path: ['Krux zmieniać chodnik', 'Krux wybierać szlak'],
  haul: ['Krux nosić skrzynie', 'Krux przestawiać skrzynie'],
  news: ['Krux pytać kruka o wieści', 'Krux wyglądać kruka z wieścią'],
  trail: ['Krux czytać ślady w chodniku', 'Krux oglądać stare ślady'],
  look: ['Krux zaglądać w szczelinę', 'Krux świecić w kąt'],
  runes: READING,
  roam: ['Krux rozglądać się', 'Krux wypatrywać z krzaka'],
}

// Tyle znaków komendy mieszczą dwa wiersze podpisu obok płótna (`twoRows` w `band.ts`).
const SHELL_TARGET = 56

// Rodzaj roboty narzędzia: kronika bierze z niego testy i zawały, a pas wie, kiedy Krux czeka
// na hordę. `null` — nic z tych rzeczy.
export type ToolWork = 'edit' | 'agent' | ShellKind

const EDIT_TOOLS = new Set(['Edit', 'MultiEdit', 'Write', 'NotebookEdit'])

// `Task` to dawna nazwa `Agent`: stare sesje i historia mogą ją jeszcze nieść.
const AGENT_TOOLS = new Set(['Agent', 'Task'])

export function workOf(tool: string, input: Record<string, unknown>): ToolWork | null {
  if (EDIT_TOOLS.has(tool)) return 'edit'
  if (AGENT_TOOLS.has(tool)) return 'agent'
  if (tool === 'Bash') return shellKind(input.command)
  return null
}

// Oddanie raportu: po tym podpisie `mate-voice.ts` poznaje, że kumpel ma na to własną linię.
export const HANDBACK_VERB = 'Krux oddawać meldunek'

// Co kowal robi przy danym narzędziu. Zawsze Krux, nigdy kumpel: kumpel dostaje
// robotę tylko wtedy, gdy ktoś go naprawdę wysłał (Agent). `seed` wybiera synonim,
// żeby ta sama robota nie brzmiała w kółko tak samo; 0 daje słowo podstawowe.
export function describeTool(tool: string, input: Record<string, unknown>, seed = 0): KruxActivity {
  switch (tool) {
    case 'Read':
      return { verb: pick(READING, seed), target: basename(input.file_path), scene: 'read' }
    case 'Edit':
    case 'MultiEdit':
    case 'NotebookEdit':
      return { verb: pick(SHAPING, seed), target: basename(input.file_path ?? input.notebook_path), scene: 'hammer' }
    case 'Write':
      return { verb: pick(['Krux wykuć nowe', 'Krux odlewać nowe', 'Krux ciosać od zera'], seed), target: basename(input.file_path), scene: 'hammer' }
    case 'Grep':
      return { verb: pick(['Krux węszyć', 'Krux szukać tropu', 'Krux świecić po ścianach'], seed), target: clip(input.pattern, 32), scene: 'torch' }
    case 'Glob':
      return { verb: pick(['Krux wypatrywać z krzaka', 'Krux szukać tropu', 'Krux rozglądać się'], seed), target: clip(input.pattern, 32), scene: 'scout' }
    case 'Bash': {
      const { kind, target } = shellWork(input.command)
      return { verb: pick(SHELL_VERBS[kind], seed), target: clip(target, SHELL_TARGET), scene: SHELL_SCENES[kind] }
    }
    case 'WebFetch':
      return { verb: pick(['Krux słać gońca po zwój', 'Krux słać gońca'], seed), target: clip(address(input.url), 40), scene: 'raven' }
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
      return { verb: pick(LISTING, seed), target: '', scene: 'plan' }
    // Kumpel oddaje raport tym narzędziem silnika: zwija zwój, zaraz go rzuci.
    case 'SubagentHandback':
      return { verb: HANDBACK_VERB, target: '', scene: 'read' }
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
      if (tool.startsWith('mcp__')) return describeMcp(tool, input, seed)
      return { verb: pick(['Krux dłubać', 'Krux majstrować', 'Krux kręcić korbą'], seed), target: tool, scene: 'hammer' }
  }
}

// Narzędzie MCP gada z cudzą kuźnią, więc wieść niesie kruk, jak przy sieci. Dwa wyjątki: przeglądarkę
// i ekran Krux ogląda przez lunetę, a listę roboty skrobie na mapie. Serwer, który zamiast nazwy ma
// sam identyfikator, w podpisie milczy.
const SCREEN_SERVER = /browser|chrome|playwright|puppeteer|devtools|computer-use|simulator/iu
const LIST_TOOL = /(?:^|_)(?:plan|todos?|checklist)(?:_|$)/iu

function describeMcp(tool: string, input: Record<string, unknown>, seed: number): KruxActivity {
  const [, server = '', ...rest] = tool.split('__')
  const name = rest.join('/')
  if (LIST_TOOL.test(name)) return { verb: pick(LISTING, seed), target: '', scene: 'plan' }
  if (SCREEN_SERVER.test(server)) return { verb: pick(GLASS, seed), target: clip(address(input.url) || input.action, 40) || name, scene: 'scout' }
  return { verb: pick(FAR, seed), target: /^[\da-f]{8}-/iu.test(server) ? name : [server, name].filter(Boolean).join('/'), scene: 'raven' }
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
