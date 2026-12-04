import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, RenderElement, RenderInput, SessionUsage, Timer } from 'claude-code'

import type { KruxActivity, KruxBoard, KruxEvent, KruxGit, KruxHordeMember, KruxLore, KruxMate, KruxMode, KruxModes, KruxMood, KruxTestRun } from '../types'
import { CAPTION_COLUMNS, CAPTION_GAP, bandPlan } from './band'
import type { BandInput } from './band'
import { EMPTY_CREW, crewAfter } from './crew'
import type { CrewEvent } from './crew'
import { gauge, matesNamed } from './gauge'
import { EMPTY_LORE, foeOf, hordeNote, moodNote, recallOf, recordAnswer, recordTool, rememberAfter, replay, traceOf, turnsAfter } from './lore'
import type { Recall } from './lore'
import { CALM, EVENT_HOLD_MS, eventOf, mateIn, mateMoodAfter, mateOfType, moodsAfter, moodsTick } from './mood'
import { MATES, ROSTER } from './roster'
import type { BoardCall } from './board'
import { EMPTY_BOARD, boardAfter, replayBoard, returnNote, testsStale, usageOf } from './board'
import { factsLine, groundingGate } from './grounding'
import type { Facts } from './grounding'
import { AUDIT_SYSTEM, auditClaims, auditPrompt, auditReason, auditWorthy, evidenceOf } from './audit'
import { GIT_CHECK, GIT_CHECK_CACHED, GIT_LOCAL, GIT_LOG, GIT_STATUS, GIT_UNPUSHED, gitOf } from './git'
import { EMPTY_THREADS, THREAD_SPEC, replayThreads, saveThread, threadsAfter, threadsReport } from './threads'
import { dayReport } from './report'
import { EMPTY_MUSTER, anyRunning, musterDone, musterRows, musterSpawn, musterTool } from './muster'
import { KRUX_COLOR, ORC_COLOR, shaftTabs, shaftTree } from './shaft'
import { TOOL_INDENT, chatTree, isCommandText, toolIndent } from './chat'
import { MORRA_COLOR } from './avatar'
import type { AvatarSpeaker } from './avatar'
import { EMPTY_JOURNAL, journalAfter, journalTree, toolLine } from './journal'
import { echoLine, echoPrompt } from './echo'
import { BACKDROP_ALT, BACKDROP_GLASS, BACKDROP_SCENE, backdropSvg, backdropValues } from './backdrop'
import Forge from './forge'
import type { ForgeProps } from './forge'
import { ALARM_COLOR, ANNEX_MIN, FRAME_MS, OK_COLOR, ROOM_ROWS, forgeColumns } from './sprites'
import { drawHeadless, headless, svgOf } from './vector'
import type { Headless } from './vector'
import { ORCA_SCENE_DEBOUNCE, ORCA_SCENE_VERSION, orcaSceneFile, orcaSceneKey, orcaSceneText } from './orca'
import type { OrcaScene } from './orca'
import {
  DEFAULT_MODES,
  HELP,
  MODES,
  NAMEPLATE,
  COMPACT_NOTE,
  anchorFor,
  applyToggle,
  asksRelease,
  changesRepo,
  describeTool,
  describeToolAhead,
  describePhase,
  formatHint,
  fromPerson,
  modelNote,
  parseCommand,
  parsePhrase,
  personaSections,
  promptKind,
  riskHint,
  spinnerWord,
  statusLine,
  stripFrontmatter,
  userLine,
  workOf,
} from './voice'
import type { Texts, Toggle } from './voice'

const PANE = 'krux'
// Panel ze stanem roboty; w pełnoekranowym terminalu dokuje się obok transkryptu.
const SHAFT_PANE = 'sztolnia'
// Komórka przycisku trybu w panelu `/krux`: najdłuższy „6: sztolnia: off” i oddech.
const MODE_CELL = 18
const SHAFT_COLUMNS = 56
// Tabliczki, kreska bloków, pas i płótno kuźni liczą siatkę znaków terminala:
// pusty wiersz nad wiadomością, piksele z półbloków. Desktop rysuje je krzywo
// (tabliczka na tekście, piksele z przerwami), więc stoją tylko w terminalu.
const GRID_SURFACE = 'terminal'
// Desktop dostaje płótno jako `Svg`: ten sam `Forge` liczy tam klatki w module hooków.
const DESK_SURFACE = 'desktop'
// Piksele CSS na komórkę płótna: tyle co krok czcionki kodu Desktopu.
const DESK_CELL = 8
// Tyle klatek bez rysunku i zegar płótna staje: miejsce zniknęło (ankieta, zamknięty panel).
const DESK_STALE = 14

const modes = atom({ plugin: 'krux-mod', key: 'modes' } as const, DEFAULT_MODES)
const activity = atom({ plugin: 'krux-mod', key: 'activity' } as const, null)
const strikes = atom({ plugin: 'krux-mod', key: 'strikes' } as const, 0)
const sessionStrikes = atom({ plugin: 'krux-mod', key: 'sessionStrikes' } as const, 0)
// Zdarzenia z roboty kumpli: ziarno ich dymków. `sessionStrikes` stoi, póki główna pętla czeka na
// `Agent`, więc samo dawało każdemu wynikowi kumpla tę samą parzystość i tę samą kwestię.
const mateEvents = atom({ plugin: 'krux-mod', key: 'mateEvents' } as const, 0)
const still = atom({ plugin: 'krux-mod', key: 'still' } as const, false)
const turns = atom({ plugin: 'krux-mod', key: 'turns' } as const, 0)
const drift = atom({ plugin: 'krux-mod', key: 'drift' } as const, null)
const lore = atom({ plugin: 'krux-mod', key: 'lore' } as const, EMPTY_LORE)
// Kumpel notki o hordzie tej tury: po turze ostatnią wstawkę ma on, gdy odpowiedź go wymienia.
const noteMate = atom({ plugin: 'krux-mod', key: 'noteMate' } as const, null)
// Zdarzenie kroniki, o którego nastroju model już słyszał: linia nastroju raz na zdarzenie.
const moodSeen = atom({ plugin: 'krux-mod', key: 'moodSeen' } as const, null)
const replayed = atom({ plugin: 'krux-mod', key: 'replayed' } as const, false)
const moods = atom({ plugin: 'krux-mod', key: 'mood' } as const, CALM)
const crew = atom({ plugin: 'krux-mod', key: 'crew' } as const, EMPTY_CREW)
// Wywołania `Agent` w toku z wątku głównego: Krux czeka na hordę.
const waiting = atom({ plugin: 'krux-mod', key: 'waiting' } as const, 0)
const board = atom({ plugin: 'krux-mod', key: 'board' } as const, EMPTY_BOARD)
const usage = atom({ plugin: 'krux-mod', key: 'usage' } as const, null)
const muster = atom({ plugin: 'krux-mod', key: 'muster' } as const, EMPTY_MUSTER)
const musterNow = atom({ plugin: 'krux-mod', key: 'musterNow' } as const, 0)
const git = atom({ plugin: 'krux-mod', key: 'git' } as const, null)
const threads = atom({ plugin: 'krux-mod', key: 'threads' } as const, EMPTY_THREADS)
const autoKonkret = atom({ plugin: 'krux-mod', key: 'autoKonkret' } as const, false)
const turnAt = atom({ plugin: 'krux-mod', key: 'turnAt' } as const, null)
const seenAt = atom({ plugin: 'krux-mod', key: 'seenAt' } as const, null)
const lastPrompt = atom({ plugin: 'krux-mod', key: 'lastPrompt' } as const, null)
const longAnswer = atom({ plugin: 'krux-mod', key: 'longAnswer' } as const, false)
const ownRed = atom({ plugin: 'krux-mod', key: 'ownRed' } as const, null)
const journal = atom({ plugin: 'krux-mod', key: 'journal' } as const, { entries: [] })
const shaftTab = atom({ plugin: 'krux-mod', key: 'shaftTab' } as const, 'stan')
const deskFrame = atom({ plugin: 'krux-mod', key: 'deskFrame' } as const, 0)

// Godzina pierwszego rysunku po id wiadomości, bez niedozwolonego zapisu $.state
// w ui.render. Nie ma zegara historii: redraw i resize zachowują tę samą godzinę.
const messageTimes = new Map<string, number>()
// Mina mówcy z pierwszego rysunku wiadomości: przerysowany dawny blok jej nie zmienia.
const messageMoods = new Map<string, KruxMood>()
// Id narzędzi z grup w czacie: wcięcie daje grupa, jej wiersze `ToolUse` (także
// zwinięty wiersz, który silnik rysuje przez `ToolUse`) stoją w niej bez drugiego.
const groupedTools = new Set<string>()
// Obie pamięci rosną z sesją; limit z dużym zapasem, żeby redraw dawnej wiadomości
// nie przesunął godziny ani nie zgubił wcięcia, a długa sesja nie rosła bez końca.
const MESSAGE_TIMES_LIMIT = 2000
const GROUPED_TOOLS_LIMIT = 4000

// Najstarsze wpisy wypadają pierwsze (kolejność wstawiania Map i Set).
function trimOldest(entries: Map<string, unknown> | Set<string>, limit: number): void {
  for (const key of entries.keys()) {
    if (entries.size <= limit) return
    entries.delete(key)
  }
}
let journalWatch: { cancel: () => void } | null = null
let journalWatchVersion = 0
let journalWatchRequests = 0
// Płótno `Client` (`forge.ts`) padło w tej sesji: pas i panel rysują sam tekst.
// Silnik po `ui.fault` sam rysuje miejsce od nowa; reload modułu próbuje znowu.
let forgeFault = false
// Ostatnia widoczność Dziennika z zegara: wiersze narzędzi czytają ją zamiast `$.ui.panes()`.
let journalVisible = false

// Teksty głosu czyta session.start; reload modułu czyta je od nowa.
let texts: Texts = { persona: '', konkret: '', flow: '' }

// Notki dla modelu po przełączeniu z panelu: dojadą z następnym promptem.
const NOTES_LIMIT = 16
const NOTES_TTL_MS = 5 * 60 * 1000
let pendingNotes: { text: string; at: number }[] = []

function freshNotes(now: number): typeof pendingNotes {
  return pendingNotes.filter(note => now - note.at <= NOTES_TTL_MS).slice(-NOTES_LIMIT)
}

// Jeden zegar apelu naraz; reload modułu zaczyna bez zegara.
let ticking = false

function savedModes(saved: unknown): KruxModes {
  const result: KruxModes = { ...DEFAULT_MODES }
  if (typeof saved !== 'object' || saved === null) return result
  for (const mode of MODES) {
    const value = (saved as Record<string, unknown>)[mode]
    if (typeof value === 'boolean') result[mode] = value
  }
  return result
}

// Stary obiekt zostaje źródłem trybów jeszcze niezapisanych pod osobnym kluczem.
// Migracja przy zapisie jednego trybu nie nadpisuje zmian z równoległej sesji.
async function readSavedModes($: EngineInterface): Promise<KruxModes> {
  const loaded = savedModes(await $.store.get('modes'))
  const values = await Promise.all(MODES.map(mode => $.store.get(`mode.${mode}`)))
  MODES.forEach((mode, index) => {
    if (typeof values[index] === 'boolean') loaded[mode] = values[index] as boolean
  })
  return loaded
}

async function loadModes($: EngineInterface): Promise<void> {
  const loaded = await readSavedModes($)
  await update($, modes, () => loaded)
}

// Zapis trybu i notka dla modelu, jeśli ten tryb ją ma. Przełącznik bez `on`/`off`
// odwraca to, co pokazuje ta sesja (przycisk, status), nie wpis innej sesji w `$.store`.
async function setModes($: EngineInterface, toggle: Toggle): Promise<{ next: KruxModes; on: boolean; note: string | null }> {
  let next = applyToggle(await read($, modes), toggle)
  const on = next[toggle.mode]
  await $.store.set(`mode.${toggle.mode}`, on)
  await update($, modes, current => {
    next = { ...current, [toggle.mode]: on }
    return next
  })
  // Persona wraca po przerwie: pierwsza tura znowu dostaje pełną kotwicę.
  if (toggle.mode === 'persona' && on) await update($, turns, () => 0)
  return { next, on, note: modelNote(toggle.mode, on) }
}

// Tło Desktopu (tryb `tlo`): scena za rozmową. Motyw sesji jest jeden i wygrywa ostatni ustawiony,
// więc stawiamy go tylko przy włączonym trybie, a zdejmujemy tylko na prośbę Morry (`/krux tlo off`).
// Powierzchnia bez tła (terminal) odmawia: to nie błąd, tryb zostaje na następny Desktop.
async function syncBackdrop($: EngineInterface, on: boolean): Promise<void> {
  try {
    const result = on ? await $.theme.set({ backdrop: { scene: BACKDROP_SCENE, glass: BACKDROP_GLASS } }) : await $.theme.clear()
    if (on && !result.isDrawn) $.ui.log(`tło: ${JSON.stringify(result)}`, { to: 'debug' })
  } catch (error) {
    $.ui.log(`tło: ${error instanceof Error ? error.message : String(error)}`, { to: 'debug' })
  }
}

async function readText($: EngineInterface, name: string): Promise<string> {
  try {
    return stripFrontmatter(await $.fs.read(`${$.plugin.root}/voice/${name}.md`))
  } catch {
    $.ui.log(`brak voice/${name}.md — ten tryb nie trafi do promptu`)
    return ''
  }
}

// Tryby i ruch od nowa: na starcie i po komendach, które zerują `$.state`.
async function loadSession($: EngineInterface): Promise<void> {
  messageTimes.clear()
  messageMoods.clear()
  groupedTools.clear()
  resetPlates()
  journalWatch?.cancel()
  journalWatch = null
  journalWatchVersion += 1
  journalVisible = false
  knownRunning = null
  await loadModes($)
  await loadMotion($)
}

async function loadMotion($: EngineInterface): Promise<void> {
  let reduced = false
  try {
    const settings = (await $.settings.read()) as Record<string, unknown>
    reduced = settings.prefersReducedMotion === true
  } catch {
    reduced = false
  }
  await update($, still, () => reduced)
}

// Plugin Krux i ten mod naraz to podwójna persona i podwójna kotwica.
async function warnAboutPlugin($: EngineInterface): Promise<void> {
  try {
    const commands = await $.command.list()
    if (commands.some(command => command.plugin === 'krux' || command.name.startsWith('krux:'))) {
      $.ui.toast('Plugin krux też aktywny: persona podwójna. Wyłącz go: claude plugin disable krux@krux-marketplace')
    }
  } catch {
    // Brak listy komend to nie powód, by psuć start sesji.
  }
}

// Pusty `$.state` przy niepustej historii to wznowiona sesja: licznik tur,
// kronikę, dryf i tablicę Sztolni odtwarzamy raz, przy pierwszym prompcie po
// starcie albo notatce czy raporcie. Równoległe wywołania czekają na wynik,
// żeby zapis notatki nie wyprzedził odtworzenia wątków.
let restoring: Promise<void> | null = null

function restore($: EngineInterface): Promise<void> {
  if (restoring === null) restoring = restoreOnce($).finally(() => { restoring = null })
  return restoring
}

async function restoreOnce($: EngineInterface): Promise<void> {
  // Sprawdzenie i zapis w jednym `update`: dwa równoległe prompty nie odtworzą dwa razy.
  let first = false
  await update($, replayed, was => {
    first = !was
    return true
  })
  if (!first) return
  try {
    const messages = await $.session.messages()
    if (messages.length === 0) return
    const restored = replayBoard(messages)
    await update($, board, () => restored)
    await update($, ownRed, () => redTest(restored))
    await update($, threads, () => replayThreads(messages))
    const found = replay(messages)
    await update($, turns, () => found.turns)
    await update($, lore, () => found.lore)
    const last = found.lore.last
    if (last !== null) await update($, moods, () => moodsAfter(last, found.lore))
    await update($, drift, () => found.drift)
  } catch (error) {
    $.ui.log(`nie odtworzyć historii: ${String(error)}`, { to: 'debug' })
  }
}

// Pamięć hordy: jeden klucz `$.store` na katalog projektu sesji.
async function memoryKey($: EngineInterface): Promise<string> {
  return `memory.${await $.session.root()}`
}

// Pierwszy padły test ostatniego przebiegu Kruxa, gdy ten przebieg czerwony.
function redTest({ test: run }: KruxBoard): string | null {
  return run !== null && !run.ok && run.who === 'Krux' ? run.failures[0] ?? null : null
}

// Ślad sesji do pamięci repo po każdej turze z robotą. Awaria magazynu kosztuje
// tylko wspomnienie, więc idzie do debug logu.
async function remember($: EngineInterface): Promise<void> {
  try {
    const trace = traceOf(await read($, lore), await $.session.id(), await $.clock.now(), await read($, ownRed))
    if (trace === null) return
    const key = await memoryKey($)
    await $.store.set(key, rememberAfter(await $.store.get(key), trace))
  } catch (error) {
    $.ui.log(`nie zapisać pamięci hordy: ${String(error)}`, { to: 'debug' })
  }
}

async function recallFor($: EngineInterface): Promise<Recall | null> {
  try {
    return recallOf(await $.store.get(await memoryKey($)), await $.session.id(), await $.clock.now())
  } catch (error) {
    $.ui.log(`nie odczytać pamięci hordy: ${String(error)}`, { to: 'debug' })
    return null
  }
}

// Jedno przejście sceny; bez zapisu, gdy nic się nie zmienia.
async function crewStep($: EngineInterface, event: CrewEvent): Promise<void> {
  const now = await $.clock.now()
  const seen = await read($, crew)
  if (crewAfter(seen, event, now) === seen) return
  await update($, crew, current => crewAfter(current, event, now))
}

// Faza strumienia na scenie: Krux w pasie albo kumpel na płótnie, od chwili, gdy się zaczęła.
async function noteStep($: EngineInterface, agentId: string | undefined, description: KruxActivity | null): Promise<void> {
  if (description === null) return
  const doing = { ...description, startedAt: await $.clock.now() }
  if (agentId === undefined) await update($, activity, () => doing)
  else await crewStep($, { kind: 'mate-tool', agentId, doing })
}

// Agenci, których silnik widzi jako `running`; `null`, gdy listy nie ma.
// Ostatnia lista biegnących z silnika: póki zegar apelu tyka co sekundę, pas bierze ją
// zamiast pytać `$.agent.list()` przy każdym rysunku.
let knownRunning: ReadonlySet<string> | null = null

async function runningIds($: EngineInterface): Promise<ReadonlySet<string> | null> {
  try {
    knownRunning = new Set((await $.agent.list()).filter(agent => agent.status === 'running').map(agent => agent.id))
  } catch {
    knownRunning = null
  }
  return knownRunning
}

// Agenci w tle kończą się poza turą: na scenie zostaje tylko to, co silnik widzi jako `running`.
async function liveMembers($: EngineInterface, members: KruxHordeMember[]): Promise<KruxHordeMember[]> {
  if (members.length === 0) return members
  const ids = ticking && knownRunning !== null ? knownRunning : await runningIds($)
  return ids === null ? members : members.filter(member => ids.has(member.agentId))
}

// Kumpel wznowiony przez `SendMessage` nie odpala `agent.spawn` (mods-reference
// „Subagents”): pierwsze jego narzędzie po oddaniu zwoju wprowadza go z powrotem na
// scenę i do apelu, z imieniem i opisem z apelu. Obcy `agentId` nic nie zmienia.
async function rejoinMate($: EngineInterface, agentId: string): Promise<void> {
  const run = (await read($, muster)).runs.find(one => one.agentId === agentId)
  if (run === undefined || run.endedAt === null) return
  await crewStep($, { kind: 'spawn', member: { agentId, mate: run.mate, scene: 'hammer', target: '' } })
  const now = await $.clock.now()
  await update($, muster, current => musterSpawn(current, agentId, run.mate, run.description, now))
  tickMuster($)
}

// Własne narzędzie Kruxa: kronika, humor, a po zdarzeniu wtręt na cztery sekundy.
async function afterOwnTool($: EngineInterface, tool: string, input: Record<string, unknown>, isError: boolean, text: string, failure?: string, result?: unknown): Promise<KruxEvent | null> {
  let after = EMPTY_LORE
  let found: KruxEvent | null = null
  // Kronika liczona w środku `update`: równoległe narzędzia nie gubią sobie zapisów.
  await update($, lore, before => {
    after = recordTool(before, tool, input, isError, text, result)
    found = eventOf(before, after)
    return after
  })
  const event = found as KruxEvent | null
  if (event === null) {
    await update($, moods, now => moodsTick(now))
  } else {
    await update($, moods, () => moodsAfter(event, after))
    // Martwy wpis nie dostanie wtrętu: najpierw scena według listy silnika.
    const ids = await runningIds($)
    if (ids !== null) await crewStep($, { kind: 'running', ids })
  }
  await crewStep($, { kind: 'own-tool', event, lore: after, seed: await read($, sessionStrikes), failure })
  // Timer startuje po zapisie dymka, więc nigdy nie wyprzedzi jego `until`.
  if (event !== null) expireTalk($)
  return event
}

// Fakty sesji dla bramki i linii stanu: ostatni przebieg testów z tablicy, jego świeżość i odczyt gita.
async function factsOf($: EngineInterface): Promise<Facts> {
  const now = await read($, board)
  return { board: now, stale: testsStale(now), git: await read($, git) }
}

// Audyt odpowiedzi małym modelem (tryb `audyt`): powód zatrzymania albo `null`. Odpowiedź bez słów
// o sprawdzaniu nie kosztuje wywołania, a awaria modelu nic nie blokuje: idzie do debug logu.
// Model po aliasie (silnik rozwiązuje go i sprawdza listę dozwolonych organizacji), z limitem czasu,
// żeby koniec tury nie wisiał na wolnym modelu.
const AUDIT_MODEL = 'haiku'
const AUDIT_TIMEOUT_MS = 20_000
async function auditAnswer($: EngineInterface, answer: string, facts: Facts): Promise<string | null> {
  if (!auditWorthy(answer)) return null
  try {
    const evidence = evidenceOf(await $.session.messages(), factsLine(facts))
    const verdict = await $.model.complete({ model: AUDIT_MODEL, system: AUDIT_SYSTEM, prompt: auditPrompt(answer, evidence), maxTokens: 400, timeoutMs: AUDIT_TIMEOUT_MS })
    if (!verdict.isAnswered) return null
    const claims = auditClaims(verdict.text, answer)
    return claims.length === 0 ? null : auditReason(claims)
  } catch (error) {
    $.ui.log(`audyt: ${error instanceof Error ? error.message : String(error)}`, { to: 'debug' })
    return null
  }
}

// Wtręt, odszczekanie pary i riposta wiszą po `EVENT_HOLD_MS`; zegar bez kwestii do zmiany nic nie robi.
function expireTalk($: EngineInterface): void {
  for (const turn of [1, 2, 3]) $.clock.after(turn * EVENT_HOLD_MS, () => void crewStep($, { kind: 'expire' }))
}

// Narzędzie kumpla na scenie: wynik jego roboty zmienia jego minę i daje jego wtręt
// na cztery sekundy. Kronika Kruxa go nie liczy: to nie robota Kruxa.
async function afterMateTool($: EngineInterface, agentId: string, tool: string, input: Record<string, unknown>, isError: boolean, text: string, failure?: string, result?: unknown): Promise<void> {
  const single = recordTool(EMPTY_LORE, tool, input, isError, text, result)
  const event = eventOf(EMPTY_LORE, single)
  if (event === null) return
  const member = (await read($, crew)).members.find(one => one.agentId === agentId)
  if (member === undefined) return
  const mate = member.mate
  if (mate !== null) await update($, moods, now => mateMoodAfter(now, mate, event))
  let count = 0
  await update($, mateEvents, seen => { count = seen; return seen + 1 })
  await crewStep($, { kind: 'mate-event', agentId, event, lore: single, seed: (await read($, sessionStrikes)) + count, failure })
  expireTalk($)
}

// Sztolnia idzie za trybem: otwarty, gdy `sztolnia` on. Bez pytania silnik
// stawia go od 144 kolumn; poniżej czeka, aż terminal się poszerzy.
async function syncShaftPane($: EngineInterface, on: boolean): Promise<void> {
  try {
    if (on) await $.ui.open({ id: SHAFT_PANE, title: 'Sztolnia', columns: SHAFT_COLUMNS })
    else await $.ui.close({ id: SHAFT_PANE })
  } catch (error) {
    $.ui.log(`sztolnia: ${String(error)}`, { to: 'debug' })
  }
}

// Tabliczka raz na turę. Silnik stawia kropkę (`isFirstOfReply`) na każdym
// bloku po grupie narzędzi, a stanu w trakcie rysowania zapisać nie wolno:
// `turn.start` zaznacza turę, pierwszy blok z kropką zabiera tabliczkę po
// `requestId` (przerysowanie go nie gubi). Historia sprzed pierwszej żywej tury
// (po wczytaniu modułu, `/clear`, `/resume` i forku) dostaje tabliczkę na każdej
// kropce i zostaje w pamięci (`history`), więc resize jej nie gubi. Żywe bloki
// zachowują tabliczkę przy przerysowaniu, a dawny blok przerysowany przed pierwszym
// blokiem tury nie zabiera jej tabliczki.
// Bloki historii, tabliczki i decyzje echa: z zapasem jak godziny czatu, żeby przerysowana
// dawna wiadomość nie zgubiła tabliczki ani nie wzięła tabliczki lub echa bieżącej prośby.
const SEEN_LIMIT = MESSAGE_TIMES_LIMIT
const plates = { live: false, pending: false, ids: new Set<string>(), history: new Set<string>(), echoed: false, echoes: new Map<string, string | null>() }

function resetPlates(): void {
  plates.live = false
  plates.pending = false
  plates.echoed = false
  plates.ids.clear()
  plates.history.clear()
  plates.echoes.clear()
}

function claimPlate(id: string): boolean {
  if (!plates.live) {
    plates.history.add(id)
    trimOldest(plates.history, SEEN_LIMIT)
    return true
  }
  if (plates.ids.has(id) || plates.history.has(id)) return true
  // `echoAt` zapisuje każdy żywy blok z kropką, więc znany blok to dawny blok przerysowany
  // (resize, ctrl+o): tabliczka tury czeka na pierwszy nowy blok.
  if (!plates.pending || plates.echoes.has(id)) return false
  plates.pending = false
  plates.ids.add(id)
  trimOldest(plates.ids, SEEN_LIMIT)
  return true
}

// Echo prośby: jeden raz na turę, na pierwszym bloku z kropką, gdy praca już
// jest długa. Decyzja zapada przy pierwszym rysunku bloku i zostaje przy
// przerysowaniu, więc późniejsze narzędzia nie zmieniają starej odpowiedzi. Historia
// echa nie dostaje: to nie blok bieżącej tury.
async function echoAt($: EngineInterface, id: string): Promise<string | null> {
  if (!plates.live || plates.history.has(id)) return null
  if (plates.echoes.has(id)) return plates.echoes.get(id) ?? null
  const started = await read($, turnAt)
  const elapsed = started === null ? 0 : (await $.clock.now()) - started
  const line = plates.echoed ? null : echoLine(await read($, lastPrompt), await read($, strikes), elapsed)
  if (line !== null) plates.echoed = true
  plates.echoes.set(id, line)
  trimOldest(plates.echoes, SEEN_LIMIT)
  return line
}

// Stan repo po narzędziu, które mogło go zmienić; poza repo albo bez gita `null`.
// Bez zmiany bez zapisu: zapis przerysowuje Sztolnię i pas.
let gitRefresh: Promise<void> | null = null
let gitAgain = false

// Lista commitów z `rev-list`; błąd, kod różny od 0 i ucięte wyjście to brak odczytu.
async function revsOf($: EngineInterface, argv: readonly string[]): Promise<string | null> {
  const run = await $.process.run(argv, { timeoutMs: 5000 }).catch(() => null)
  return run?.exitCode === 0 && !run.isStdoutTruncated ? run.stdout : null
}

function refreshGit($: EngineInterface): Promise<void> {
  if (gitRefresh !== null) {
    // Narzędzia mogły zmienić repo podczas odczytu: jeden wspólny odczyt po nim.
    gitAgain = true
    return gitRefresh
  }
  gitRefresh = (async () => {
    try {
      do {
        gitAgain = false
        let found: KruxGit | null = null
        // Czekamy na wszystkie także po błędzie, żeby kolejny odczyt nie nakładał się na stary.
        const [run, log, check, cachedCheck] = await Promise.all([
          $.process.run(GIT_STATUS, { timeoutMs: 5000 }).catch(() => null),
          $.process.run(GIT_LOG, { timeoutMs: 5000 }).catch(() => null),
          $.process.run(GIT_CHECK, { timeoutMs: 5000 }).catch(() => null),
          $.process.run(GIT_CHECK_CACHED, { timeoutMs: 5000 }).catch(() => null),
        ])
        if (run?.exitCode === 0) {
          const status = gitOf(run.stdout)
          // Bez upstreamu, gdy zniknął (`[gone]`) albo nie dał odczytu, czytamy commity spoza
          // wszystkich zdalnych, zamiast znaczyć `↑` każdy commit nowej gałęzi, także te z origin/main.
          const tracked = status.upstream === null || status.upstreamGone ? null : await revsOf($, GIT_UNPUSHED)
          const local = tracked ?? await revsOf($, GIT_LOCAL)
          found = gitOf(run.stdout, log?.exitCode === 0 ? log.stdout : '', local)
          found.whitespace = check?.exitCode === 2 || cachedCheck?.exitCode === 2 ? false
            : check?.exitCode === 0 && cachedCheck?.exitCode === 0 ? true : null
        }
        const previous = await read($, git)
        if (JSON.stringify(previous) !== JSON.stringify(found)) {
          await update($, git, () => found)
          if (previous !== null && found !== null && found.behind > previous.behind) $.ui.toast(`origin ma ${found.behind} nowych commitów — git pull.`)
        }
      } while (gitAgain)
    } finally {
      // Blokada znika razem z pętlą, zanim następne mikrozadanie poprosi o odczyt.
      gitRefresh = null
    }
  })()
  return gitRefresh
}

// Odczyt repo po narzędziu i turze idzie zegarem: silnik oddaje wynik narzędzia modelowi
// i kończy turę dopiero po hooku, a w dużym repo każda komenda gita to sekundy.
function refreshGitLater($: EngineInterface): void {
  $.clock.after(0, () => refreshGit($).catch(error => $.ui.log(`git: ${String(error)}`, { to: 'debug' })))
}

// Zużycie i repo na starcie i po komendach, które zerują `$.state`. Też zegarem: silnik
// czeka na te hooki przed promptem, a git to do 6 komend po 5 s. `quiet` jak w `refreshUsage`.
function refreshSessionLater($: EngineInterface, quiet = false): void {
  $.clock.after(0, async () => {
    await refreshUsage($, quiet)
    await refreshGit($).catch(error => $.ui.log(`git: ${String(error)}`, { to: 'debug' }))
  })
}

async function shaftShown($: EngineInterface, on: boolean): Promise<boolean> {
  if (!on) return false
  return (await $.ui.panes()).some(pane => pane.id === SHAFT_PANE && pane.isPlaced && pane.isShown)
}

// Raport zadania powłoki też ma task.id. Dopiero apel lub lista potwierdza agenta;
// null oznacza potwierdzonego orka bez imienia, undefined — nieznanego nadawcę.
async function reportMate($: EngineInterface, agentId: string): Promise<AvatarSpeaker | undefined> {
  const run = (await read($, muster)).runs.find(one => one.agentId === agentId)
  if (run !== undefined) return run.mate
  try {
    const agent = (await $.agent.list()).find(one => one.id === agentId)
    return agent === undefined ? undefined : mateOfType(agent.type) ?? mateIn(agent.description, '')
  } catch {
    return undefined
  }
}

// Mina orka przy wiadomości: humor z chwili jej pierwszego rysunku w żywej turze. Historia
// sprzed pierwszej tury (start, `clear/resume/fork`) zostaje spokojna: humor odtworzony z kroniki
// pomalowałby całą dawną rozmowę ostatnim zdarzeniem.
async function moodAt($: EngineInterface, key: string, face: 'Krux' | KruxMate | null): Promise<KruxMood> {
  const known = messageMoods.get(key)
  if (known !== undefined) return known
  const mood = !plates.live || face === null ? 'calm' : (await read($, moods)).faces[face]
  if (!messageMoods.has(key)) {
    messageMoods.set(key, mood)
    trimOldest(messageMoods, MESSAGE_TIMES_LIMIT)
  }
  return messageMoods.get(key) ?? mood
}

// Kreska odpowiedzi w kolorze zdarzenia: zielona po zielonych i commicie, czerwona po smrodzie.
// Funkcja, nie stała modułu: testy skryptów ładują ten plik bez importów, więc kolory wolno
// czytać dopiero w rysunku.
function ruleColor(mood: KruxMood): string {
  return mood === 'proud' ? OK_COLOR : mood === 'grumpy' ? ALARM_COLOR : KRUX_COLOR
}

type MessageInput = RenderInput<'AssistantMessage' | 'UserMessage', 'terminal'>

// Dziś wiadomości nie mają czasu ani bodyColumns w kontrakcie. Przyjmujemy
// timestamp/createdAt (ms lub ISO), jeśli host je poda; inaczej czas pierwszego
// rysunku. Bez pomiaru szerokości zostaje natywna treść, bez zgadywania 80 kolumn.
// `text` zastępuje rysunek silnika gołym tekstem; bez pomiaru wraca rysunek silnika.
async function drawChat($: EngineInterface, e: MessageInput, speaker: AvatarSpeaker, native: () => Promise<RenderElement>, text?: string): Promise<RenderElement> {
  const props = e.props as unknown as Record<string, unknown>
  const columns = props.bodyColumns ?? props.columns ?? e.viewport?.columns
  if (typeof columns !== 'number' || !Number.isFinite(columns) || columns <= 0) return native()
  const content = text ?? await native()
  const key = `${e.component}:${e.requestId}`
  let at = messageTimes.get(key)
  for (const value of [props.timestamp, props.createdAt]) {
    const time = typeof value === 'number' ? value : typeof value === 'string' ? Date.parse(value) : NaN
    if (Number.isFinite(time) && Number.isFinite(new Date(time).getTime())) { at = time; break }
  }
  if (at === undefined) {
    const first = await $.clock.now()
    at = messageTimes.get(key) ?? first
  }
  // Dwa równoległe pierwsze rysunki tego id nie zastępują sobie czasu.
  if (!messageTimes.has(key)) {
    messageTimes.set(key, at)
    trimOldest(messageTimes, MESSAGE_TIMES_LIMIT)
  }
  const date = new Date(at)
  const time = [date.getHours(), date.getMinutes()].map(value => String(value).padStart(2, '0')).join(':')
  const mood = speaker === 'Morra' ? 'calm' : await moodAt($, key, speaker)
  return chatTree($.ui.resolve(e), { speaker, time, content, mood })
}

// Ściana pokoju z kroniki: po padłych zielone przywołuje Skarbnika.
function blessedOf(chronicle: KruxLore): Pick<BandInput, 'blessed'> {
  return { blessed: chronicle.testFails + chronicle.buildFails > 0 }
}

// Płótno na Desktopie: jedno na miejsce rysowania, stan i zegar w module hooków, bo Desktop
// rysuje `Client` tylko divami i spanami. Zegar tyka, póki płótno się rusza i ktoś je rysuje;
// zapis `deskFrame` przerysowuje tylko miejsca, które go czytają.

type Desk = { surface: Headless; timer: Timer | null; drawnAt: number }
const desks = new Map<string, Desk>()

type DeskState = { frame: number; idle: boolean; reduced?: boolean; snoozing?: boolean; wakes?: boolean }

async function deskArt($: EngineInterface, site: string, props: ForgeProps, alt: string): Promise<{ source: string; alt: string }> {
  await read($, deskFrame)
  const desk = desks.get(site) ?? { surface: headless(), timer: null, drawnAt: 0 }
  desks.set(site, desk)
  const tree = drawHeadless(Forge, props, desk.surface)
  const state = desk.surface.state as DeskState
  desk.drawnAt = state.frame
  if (!state.idle && desk.timer === null) {
    desk.timer = $.clock.every(FRAME_MS, () => {
      const now = desk.surface.state as DeskState
      // Płótno w bezruchu (`still`) nie liczy klatek, więc nie zestarzeje się ani nie zaśnie.
      // W spoczynku pokoju (`wakes`) zegar tyka dalej także po drzemce: liczy ciszę do następnego
      // gościa albo obchodu, a zapis klatki idzie dopiero, gdy płótno się obudzi.
      if (now.frame - desk.drawnAt > DESK_STALE || now.reduced === true || (now.idle && now.snoozing === true && now.wakes !== true)) {
        desk.timer?.cancel()
        desk.timer = null
        return
      }
      desk.surface.tick?.()
      if (!desk.surface.written) return
      desk.surface.written = false
      void update($, deskFrame, frame => frame + 1)
    })
  }
  return { source: svgOf(tree, DESK_CELL).source, alt }
}

// Most do Orca (`orca.ts`): w sesji uruchomionej z Orca (`ORCA_APP_VERSION`) plik sceny pod
// katalogiem domowym, który czyta plugin Orca z korzenia repo. `undefined`: jeszcze nie sprawdzone.
// Zapis idzie po zmianie atomów sceny (`state.set`), zebranej w jeden po `ORCA_SCENE_DEBOUNCE` ms,
// i tylko przy innej treści niż ostatnio; poza Orca nic nie pisze.
let orcaFile: string | null | undefined
let orcaWritten = ''
let orcaTimer: Timer | null = null

function orcaReset(): void {
  orcaFile = undefined
  orcaWritten = ''
}

async function orcaTarget($: EngineInterface): Promise<string | null> {
  if (orcaFile === undefined) {
    const inOrca = await $.env.get('ORCA_APP_VERSION')
    const home = await $.env.get('HOME')
    orcaFile = inOrca && home ? orcaSceneFile(home, await $.session.id()) : null
  }
  return orcaFile
}

async function orcaScene($: EngineInterface, ended: boolean): Promise<OrcaScene> {
  const now = await read($, modes)
  const work = await read($, activity)
  const scene = await read($, crew)
  const faces = await read($, moods)
  const red = (await read($, board)).test?.ok === false
  return {
    v: ORCA_SCENE_VERSION,
    session: await $.session.id(),
    root: await $.session.root(),
    orcaSession: (await $.env.get('ORCA_AGENT_SESSION_ID')) ?? null,
    on: now.persona && now.animacje,
    working: work !== null,
    activity: work,
    strikes: await read($, strikes),
    total: await read($, sessionStrikes),
    moods: faces,
    members: await liveMembers($, scene.members),
    held: scene.bubble,
    cues: scene.cues ?? [],
    waiting: (await read($, waiting)) > 0,
    still: await read($, still),
    red,
    ...blessedOf(await read($, lore)),
    backdrop: backdropValues({ working: work !== null, red, mood: faces.faces.Krux }),
    ended,
    at: await $.clock.now(),
  }
}

async function writeOrcaScene($: EngineInterface, ended = false): Promise<void> {
  const file = await orcaTarget($)
  if (file === null) return
  const scene = await orcaScene($, ended)
  const key = orcaSceneKey(scene)
  if (key === orcaWritten) return
  // Klucz stoi tylko za udanym zapisem: w trakcie zapisu i po błędzie treść pliku jest nieznana,
  // więc następna zmiana pisze go od nowa.
  orcaWritten = ''
  await $.fs.write(file, orcaSceneText(scene))
  orcaWritten = key
}

function orcaSoon($: EngineInterface): void {
  if (orcaFile === null || orcaTimer !== null) return
  orcaTimer = $.clock.after(ORCA_SCENE_DEBOUNCE, async () => {
    orcaTimer = null
    await writeOrcaScene($).catch(error => $.ui.log(`most do Orca: ${String(error)}`, { to: 'debug' }))
  })
}

async function journalShown($: EngineInterface, surface: string): Promise<boolean> {
  if (surface !== GRID_SURFACE) return false
  const now = await read($, modes)
  if (!now.czat || !now.sztolnia || (await read($, shaftTab)) !== 'dziennik') return false
  // Zegar już patrzy: każdy wiersz narzędzia bierze jego odczyt, zmianę zgłasza `invalidate`.
  if (journalWatch !== null) {
    journalWatchRequests += 1
    return journalVisible
  }
  const shown = await shaftShown($, true)
  watchJournalVisibility($, shown)
  return shown
}

// ui.panes jest snapshotem, nie zależnością renderu. Zakładki silnika nie mają
// zdarzenia zmiany widoczności: jeden zegar sprawdza ją, póki czat ma Dziennik.
// Nie rysuje co tyk ani nie zapisuje stanu z ui.render; unieważnia tylko zmianę.
function watchJournalVisibility($: EngineInterface, visible: boolean): void {
  journalWatchRequests += 1
  if (journalWatch !== null) return
  journalVisible = visible
  const version = ++journalWatchVersion
  const tick = (delay = 250) => {
    journalWatch = $.clock.after(delay, async () => {
      if (version !== journalWatchVersion) return
      const requested = journalWatchRequests
      try {
        const now = await read($, modes)
        if (version !== journalWatchVersion) return
        const tab = await read($, shaftTab)
        if (version !== journalWatchVersion) return
        if (!now.czat || !now.sztolnia || tab !== 'dziennik') {
          // Aktywny render mógł wrócić, gdy ten tyk czekał na stary odczyt off.
          if (requested !== journalWatchRequests) tick()
          else journalWatch = null
          return
        }
        const shown = await shaftShown($, true)
        if (version !== journalWatchVersion) return
        if (shown !== journalVisible) { journalVisible = shown; $.ui.invalidate('ui.render') }
        tick()
      } catch (error) {
        if (version !== journalWatchVersion) return
        try { $.ui.log(`dziennik: widoczność: ${String(error)}`, { to: 'debug' }) } catch { /* Zegar ma odzyskać odczyt. */ }
        tick(1000)
      }
    })
  }
  tick()
}

// Panel i skrót pasa odświeżają utknięcie przy 15 min, potem na pełnych minutach.
// Nowy plan anuluje poprzedni timer, a numer rewizji odcina odczyt w locie; zegar
// apelu pozostaje wspólną zależnością.
let boardClock = 0
let boardTimer: Timer | null = null

function tickBoard($: EngineInterface, plan: KruxBoard, now: number): void {
  const revision = ++boardClock
  boardTimer?.cancel()
  boardTimer = null
  const starts = plan.tasks.flatMap(task => task.status === 'in_progress' && task.startedAt !== undefined ? [task.startedAt] : [])
  if (starts.length === 0) return
  const at = Math.min(...starts.map(start => start + Math.max(15, Math.floor((now - start) / 60_000) + 1) * 60_000))
  boardTimer = $.clock.after(Math.max(1, at - now), async () => {
    if (revision !== boardClock) return
    const current = await read($, board)
    const time = await $.clock.now()
    if (revision !== boardClock || !current.tasks.some(task => task.status === 'in_progress' && task.startedAt !== undefined)) return
    await update($, musterNow, () => time)
    if (revision === boardClock) tickBoard($, current, time)
  })
}

// Tablica po narzędziu, liczona w środku `update` (równoległe narzędzia nie gubią
// zapisów); bez zmiany bez zapisu, bo zapis przerysowuje Sztolnię. `TodoWrite`
// i przebieg testów dają nowy obiekt także przy tej samej treści.
async function boardStep($: EngineInterface, tool: string, input: Record<string, unknown>, result: unknown, call: BoardCall): Promise<KruxTestRun | null> {
  const now = await $.clock.now()
  const seen = await read($, board)
  const next = boardAfter(seen, tool, input, result, call, now)
  if (next === seen || JSON.stringify(next) === JSON.stringify(seen)) return next.test !== seen.test ? next.test : null
  let run: KruxTestRun | null = null
  let plan = seen
  let tasksChanged = false
  await update($, board, current => {
    const after = boardAfter(current, tool, input, result, call, now)
    if (after.test !== current.test) run = after.test
    tasksChanged = after.tasks !== current.tasks
    plan = after
    return after
  })
  if (tasksChanged) tickBoard($, plan, now)
  return run
}

// Zapełnienie kontekstu, limity i koszt dla Sztolni; bez odczytu zostaje stary.
let usageVersion = 0
// Ostatni stan flagi, o którym ten proces dał toast (pamięć modułu, `/clear` jej nie zeruje).
let announced: boolean | null = null

// Odczyt na starcie; potem liczby pcha silnik w `session.measure` (po każdej turze
// i przy ruchu limitu o pełny punkt), więc mod nie pyta po każdym narzędziu.
// `quiet`: odczyt po /clear, /resume i forku. Flaga w wyzerowanym `$.state` przechodzi
// wtedy z false, choć limit stoi; milczy tylko o stanie, który ten proces już ogłosił,
// bo `source: resume` przychodzi też przy starcie procesu z `--resume`/`--continue`.
async function refreshUsage($: EngineInterface, quiet = false): Promise<void> {
  const version = ++usageVersion
  try {
    await applyUsage($, await $.session.usage(), version, quiet)
  } catch {
    // Brak odczytu to nie powód, by psuć narzędzie czy turę.
  }
}

async function applyUsage($: EngineInterface, raw: Pick<SessionUsage, 'context' | 'rateLimits' | 'cost'>, version = ++usageVersion, quiet = false): Promise<void> {
  const now = usageOf(raw)
  if (version !== usageVersion) return
  // Bez zmiany bez zapisu: zapis przerysowuje Sztolnię.
  // Starszy odczyt nie cofa resetu, także gdy czekał na zapis stanu.
  await update($, usage, current => version !== usageVersion || JSON.stringify(current) === JSON.stringify(now) ? current : now)
  if (version !== usageVersion) return
  const automatic = now.limits.some(limit => limit.percentUsed >= 80)
  // Toast należy do żądania, które było najnowsze w chwili zapisu flagi: nowsze
  // żądanie widzi już zmienioną flagę, więc samo by go nie pokazało.
  let changed = false
  await update($, autoKonkret, current => {
    if (version !== usageVersion) return current
    changed = current !== automatic
    return automatic
  })
  if (!changed || (quiet && announced === automatic)) return
  announced = automatic
  $.ui.toast(automatic ? 'Limit planu 80%: konkret włączony do resetu.' : 'Konkret automatyczny wyłączony: limity planu poniżej 80%.')
}

// Zegar apelu: co sekundę zapis `musterNow`, który przerysowuje Sztolnię,
// póki jakiś ork z apelu biega według zdarzeń i według listy silnika.
function tickMuster($: EngineInterface): void {
  if (ticking) return
  ticking = true
  $.clock.after(1000, async () => {
    ticking = false
    const ids = await runningIds($)
    const runs = (await read($, muster)).runs
    const now = await $.clock.now()
    // Ostatni zapis też przerysowuje: ork zabity bez `turn.complete` traci `●` i schodzi ze sceny.
    await update($, musterNow, () => now)
    // Brak listy kończy tykanie; panel ma wtedy ograniczoną czasem heurystykę.
    if (ids === null) return
    if (anyRunning({ runs: runs.filter(run => ids.has(run.agentId)) })) {
      tickMuster($)
      return
    }
    await crewStep($, { kind: 'running', ids })
  })
}


export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    usageVersion += 1
    await loadSession($)
    texts = {
      persona: await readText($, 'persona'),
      konkret: await readText($, 'konkret'),
      flow: await readText($, 'flow'),
    }
    await warnAboutPlugin($)
    if ((await read($, modes)).sztolnia) await syncShaftPane($, true)
    if ((await read($, modes)).tlo) await syncBackdrop($, true)
    // Reload modułu kasuje zegar apelu; orkowie z `$.state` biegną dalej.
    if (anyRunning(await read($, muster))) tickMuster($)
    tickBoard($, await read($, board), await $.clock.now())
    try {
      await $.tool.register(THREAD_SPEC)
    } catch (error) {
      $.ui.log(`nie zarejestrować narzędzia wątków: ${String(error)}`)
    }
    try {
      await $.command.register({
        name: 'krux',
        description: 'Kuźnia Kruxa: persona, konkret, flow, animacje, kowal, czat, dziennik, horda',
        argumentHint: '[on|off|konkret|flow|animacje|kowal|sztolnia|czat|tlo|dziennik|kopalnia|zapisz <tekst>|raport|status]',
        immediate: true,
      })
    } catch (error) {
      $.ui.log(`nie zarejestrować /krux: ${String(error)}`)
    }
    refreshSessionLater($)
    orcaReset()
    orcaSoon($)
    return next(e)
  })

  // Most do Orca: zmiana atomu sceny zapisuje plik sceny (w sesji spoza Orca nic).
  on('state.set', { plugin: 'krux-mod', key: ['modes', 'activity', 'strikes', 'sessionStrikes', 'still', 'lore', 'mood', 'crew', 'waiting', 'board'] }, async ($, e, next) => {
    const result = await next(e)
    orcaSoon($)
    return result
  })

  // Koniec sesji: plik sceny dostaje `ended`, więc panel Orca ją pomija.
  on('session.end', async ($, e, next) => {
    if (orcaFile !== undefined && orcaFile !== null) await writeOrcaScene($, true).catch(error => $.ui.log(`most do Orca: ${String(error)}`, { to: 'debug' }))
    return next(e)
  })

  // /clear, /resume i /branch zerują $.state, a session.start już nie wraca. Zużycie
  // czytamy od nowa, bo pomiar silnik pcha dopiero po turze: bez odczytu pierwsza tura
  // szłaby bez auto konkretu. Bez toastu: limit się nie ruszył, zniknęła tylko flaga.
  on('classic.SessionStart', { source: ['clear', 'resume', 'fork'] }, async ($, e, next) => {
    usageVersion += 1
    await loadSession($)
    await update($, journal, () => EMPTY_JOURNAL)
    await update($, shaftTab, () => 'stan')
    // Motyw nie wraca sam po wznowieniu ani po rozwidleniu: przy włączonym trybie stawiamy go od nowa.
    if ((await read($, modes)).tlo) await syncBackdrop($, true)
    refreshSessionLater($, true)
    // Nowe id sesji po `clear/resume/fork`: plik sceny liczy się od nowa.
    orcaReset()
    orcaSoon($)
    return next(e)
  })

  // Bramka faktów: odpowiedź, która o testach albo repo twierdzi więcej, niż pokazały narzędzia,
  // wraca do modelu raz, przed końcem tury, zamiast czekać, aż Morra dopyta „na pewno?”.
  // Drugie zatrzymanie w tej samej turze (`stop_hook_active`) już przechodzi: bez pętli.
  // Hook moda zatrzymuje koniec tury polem `block` z powodem (tekst); `decision` to u silnika
  // obiekt zgody na narzędzie, więc `decision: 'block'` z hooków powłoki silnik odrzuca.
  // Tryb `audyt` dokłada po bramce audyt małym modelem: zdania podane jako sprawdzone kontra
  // wyjście narzędzi, także bez persony. Blokada hooka spod spodu (np. lint w ustawieniach Morry)
  // zostaje, a powód moda idzie za nią; zatrzymanie sesji (`preventContinuation`) wygrywa bez bramki.
  on('classic.Stop', async ($, e, next) => {
    const result = await next(e)
    const answer = e.last_assistant_message
    if (e.stop_hook_active || typeof answer !== 'string' || result.preventContinuation === true) return result
    const now = await read($, modes)
    if (!now.persona && !now.audyt) return result
    const facts = await factsOf($)
    const reason = (now.persona ? groundingGate(answer, facts) : null) ?? (now.audyt ? await auditAnswer($, answer, facts) : null)
    if (reason === null) return result
    return { ...result, block: result.block === undefined ? reason : `${result.block}\n\n${reason}` }
  })

  on('prompt.compose', async ($, e, next) => {
    const composed = await next(e)
    const now = await read($, modes)
    const sections = personaSections({ ...now, konkret: now.konkret || await read($, autoKonkret) }, texts)
    if (sections.length === 0) return composed
    return { sections: [...composed.sections, ...sections] }
  })

  on('prompt.submit', async ($, e, next) => {
    const now = await $.clock.now()
    const extra = freshNotes(now).map(note => note.text)
    pendingNotes = []
    await restore($)
    // Echo dotyczy tylko tury z prośbą Morry; raport kumpla czy harmonogram go nie dostają.
    await update($, lastPrompt, () => fromPerson(e.origin) ? echoPrompt(e.text) : null)
    await update($, longAnswer, () => fromPerson(e.origin) && promptKind(e.text) === 'explain')
    if (fromPerson(e.origin)) {
      let returned = false
      await update($, seenAt, previous => { returned = previous !== null && now - previous >= 1_800_000; return now })
      if (returned) {
        const note = returnNote(await read($, board), await read($, threads), await read($, git))
        if (note) $.ui.toast(note)
      }
    }
    const phrase = fromPerson(e.origin) ? parsePhrase(e.text) : null
    // Tura bez notki zeruje kumpla poprzedniej, żeby jej odpowiedź go nie przypisała.
    let noted: KruxMate | null = null
    if (phrase) {
      const { note } = await setModes($, phrase)
      if (note) extra.push(note)
    } else if ((await read($, modes)).persona) {
      const turn = await read($, turns)
      extra.push(anchorFor(turn, await read($, drift)))
      // Raport subagenta czy wiadomość innej sesji to nie prośba Morry: głos tak, format i horda nie.
      if (fromPerson(e.origin)) {
        // Prośba o ruch nieodwracalny: zamiast wstawki o hordzie linia o ostrzeżeniu, na końcu.
        const risk = riskHint(e.text)
        const chronicle = await read($, lore)
        // Decyzja o wydaniu, plan i ruch nieodwracalny idą samymi faktami: tam nastrój
        // przechylał wybór, więc przepada linia nastroju i humor kumpla w notce.
        // Dopytanie o pewność idzie bez notki i bez nastroju: tura sprawdzania nie ma
        // miejsca na fikcję z kuźni. Przegląd i szukanie przyczyny to też ocena, więc bez nastroju.
        const kind = promptKind(e.text)
        const plan = kind === 'plan'
        const verify = kind === 'verify'
        const decides = plan || verify || asksRelease(e.text)
        const judges = decides || kind === 'review' || kind === 'debug'
        // Wspomnienie bierze tylko pierwsza wstawka sesji, a starego wroga czerwony test,
        // więc magazyn czytamy tylko wtedy.
        const failing = await read($, ownRed)
        const recalled = risk === null && !verify && (chronicle.lastMate === null || failing !== null) ? await recallFor($) : null
        // Plan kończy pytanie o zgodę z linii formatu, więc wstawka idzie w środek.
        const aside = { recall: recalled, foe: foeOf(failing, recalled), humor: !decides, middle: plan }
        const life = risk === null && !verify ? hordeNote(chronicle, turn, aside) : null
        if (life) {
          extra.push(life.text)
          noted = life.mate
        }
        // Nastrój z ostatniego zdarzenia, raz na zdarzenie.
        const mood = moodNote(chronicle)
        if (mood) {
          let fresh = false
          await update($, moodSeen, seen => { fresh = seen !== mood.key; return mood.key })
          if (fresh && risk === null && !judges) extra.push(mood.text)
        }
        // Stan testów i repo z narzędzi: model mówi z niego, a nie z pamięci rozmowy. Pogawędka
        // („Hej Krux”, „dzięki”) go nie dostaje: tam stan repo tylko wciągałby robotę do rozmowy.
        const facts = kind === 'chat' ? null : factsLine(await factsOf($))
        if (facts) extra.push(facts)
        const hint = formatHint(e.text)
        if (hint) extra.push(hint)
        if (risk) extra.push(risk)
      }
    }
    await update($, noteMate, () => noted)
    await update($, turns, count => turnsAfter(count, e.text))
    if (extra.length === 0) return next(e)
    return next({ ...e, context: [...(e.context ?? []), ...extra] })
  })

  // Płótno padło (moduł, rysunek albo kod po rysunku): od teraz sam tekst. Silnik
  // po tym hooku rysuje miejsce od nowa, więc render zostawia `Client` poza drzewem.
  on('ui.fault', ($, e, next) => {
    forgeFault = true
    $.ui.log(`płótno ${e.module} (${e.phase}): ${e.reason}`, { to: 'debug' })
    return next(e)
  })

  // Silnik pcha liczby zużycia po każdej turze i przy ruchu limitu: Sztolnia i auto konkret.
  on('session.measure', async ($, e, next) => {
    await applyUsage($, e)
    return next(e)
  })

  // Kompakcja: streszczenie bez klimatu, a następna tura dostaje pełną kotwicę,
  // bo po streszczeniu w historii nie ma już przykładów głosu.
  on('session.compact', async ($, e, next) => {
    if (e.agentId !== undefined || !(await read($, modes)).persona) return next(e)
    const instructions = [e.instructions, COMPACT_NOTE].filter(Boolean).join('\n\n')
    const result = await next({ ...e, instructions })
    if (result.messages !== undefined && e.trigger !== 'precompute') await update($, turns, () => 0)
    return result
  })

  on('command.run', { command: 'krux' }, async ($, e) => {
    const command = parseCommand(e.args)
    if (command.kind === 'status') return { text: statusLine(await read($, modes), await read($, autoKonkret)) }
    if (command.kind === 'help') return { text: `Krux nie znać „${command.unknown}”.\n${HELP}` }
    if (command.kind === 'save') {
      await restore($)
      let id: number | null = null
      await update($, threads, current => {
        const next = saveThread(current, command.text)
        if (next.next > current.next) id = current.next
        return next
      })
      $.ui.toast(id === null ? 'Notatka już w otwartych wątkach.' : `Wątek #${id} zapisany.`)
      return {}
    }
    if (command.kind === 'report') {
      await restore($)
      // Zaraz po `/resume` odczyt repo jeszcze czeka na zegar: raport go nie wyprzedza
      // (`refreshGit` koalescowany, więc w trakcie odczytu czeka na wspólny wynik).
      if ((await read($, git)) === null) await refreshGit($).catch(error => $.ui.log(`git: ${String(error)}`, { to: 'debug' }))
      // Początek sesji (wznowiona: pierwsze uruchomienie, po `/clear` od nowa) odcina starsze commity.
      const since = (await $.session.usage().catch(() => null))?.startedAt ?? null
      return { text: dayReport(await read($, git), await read($, board), await read($, threads), await read($, lore), since) }
    }
    if (command.kind === 'journal' || command.kind === 'mine') {
      await update($, shaftTab, () => (command.kind === 'mine' ? 'kopalnia' : 'dziennik'))
      const opened = (await $.ui.panes()).some(pane => pane.id === SHAFT_PANE)
      if (!(await read($, modes)).sztolnia) await setModes($, { mode: 'sztolnia', on: true })
      // Ponowne open pokazuje także panel czekający na szerokość albo ukrytą kartę.
      if (!opened || !await shaftShown($, true)) await syncShaftPane($, true)
      return {}
    }
    if (command.kind === 'toggle') {
      const { next: now, on: isOn, note } = await setModes($, command.toggle)
      if (command.toggle.mode === 'sztolnia') await syncShaftPane($, isOn)
      if (command.toggle.mode === 'tlo') await syncBackdrop($, isOn)
      const text = `${userLine(command.toggle.mode, isOn)}\n${statusLine(now, await read($, autoKonkret))}`
      return note ? { text, context: [note] } : { text }
    }
    const opened = await $.ui.open({ id: PANE, title: 'Kuźnia Kruxa', focus: true, closeOnEscape: true })
    if (opened.isPlaced) return {}
    return { text: `${statusLine(await read($, modes), await read($, autoKonkret))}\n${HELP}` }
  })

  // Subagent z głównej pętli wchodzi na scenę; kumpla bierze z typu, potem z opisu zadania.
  on('agent.spawn', async ($, e, next) => {
    const result = await next(e)
    if (e.parentAgentId !== undefined || result.agentId === undefined) return result
    const mate = mateOfType(e.subagentType) ?? mateIn(e.description, e.prompt)
    await crewStep($, { kind: 'spawn', member: { agentId: result.agentId, mate, scene: 'hammer', target: '' } })
    const agentId = result.agentId
    const now = await $.clock.now()
    await update($, muster, current => musterSpawn(current, agentId, mate, e.description, now))
    tickMuster($)
    return result
  })

  on('turn.start', async ($, e, next) => {
    if ('agentId' in e && e.agentId !== undefined) return next(e)
    const now = await $.clock.now()
    await update($, turnAt, () => now)
    plates.live = true
    plates.pending = true
    plates.echoed = false
    await update($, strikes, () => 0)
    await update($, activity, () => null)
    await update($, waiting, () => 0)
    return next(e)
  })

  // Obserwacja strumienia nie zmienia ani kawałków, ani wyniku modelu. Jej błąd
  // gubi tylko scenę: strumień silnika zamyka wyłącznie przerwanie konsumenta.
  // Dziś nic jej nie wywraca (silnik sprawdza kawałki między hakami i odpowiedzi
  // `$`), więc `try` to bezpiecznik na przyszły robak w czystym kodzie sceny.
  on('turn.step', async function* ($, e, next) {
    let last = ''
    const stream = next(e)
    let done = false
    try {
      for (;;) {
        const item = await stream.next()
        if (item.done) {
          done = true
          return item.value
        }
        const chunk = item.value
        const phase = chunk.kind === 'thinking' ? 'think' : chunk.kind === 'text' ? 'write' : null
        const kind = phase ?? (chunk.kind === 'tool' ? `tool:${chunk.name}` : '')
        if (kind && kind !== last) {
          last = kind
          const description = phase !== null ? describePhase(phase, e.index) : chunk.kind === 'tool' ? describeToolAhead(chunk.name, e.index) : null
          try {
            await noteStep($, e.agentId, description)
          } catch (error) {
            $.ui.log(`scena strumienia: ${String(error)}`, { to: 'debug' })
          }
        }
        yield chunk
      }
    } finally {
      // Przerwanie konsumenta zamyka także strumień silnika.
      if (!done) await stream.return(undefined as never)
    }
  })

  on('tool.call', async ($, e, next) => {
    const tool = String(e.tool)
    const input = e as unknown as Record<string, unknown>
    const startedAt = await $.clock.now()
    if (e.agentId === undefined) {
      const seed = await read($, sessionStrikes)
      await update($, activity, () => ({ ...describeTool(tool, input, seed), startedAt }))
      await update($, strikes, count => count + 1)
      await update($, sessionStrikes, count => count + 1)
    } else {
      await rejoinMate($, e.agentId)
      await crewStep($, { kind: 'mate-tool', agentId: e.agentId, doing: { ...describeTool(tool, input, 0), startedAt } })
    }
    const awaits = e.agentId === undefined && workOf(tool, input) === 'agent'
    if (awaits) await update($, waiting, count => count + 1)
    let result: Awaited<ReturnType<typeof next>>
    try {
      result = await next(e)
    } finally {
      if (awaits) await update($, waiting, count => Math.max(0, count - 1))
    }
    if (result.deny === undefined) {
      const isError = result.isError === true
      const text = typeof result.text === 'string' ? result.text : ''
      const who = e.agentId === undefined ? 'Krux' : (await read($, muster)).runs.find(one => one.agentId === e.agentId)?.mate ?? 'ork'
      const at = await $.clock.now()
      await update($, journal, current => journalAfter(current, { tool, input, result: result.result, text: result.text, isError, tool_use_id: e.tool_use_id, agentId: e.agentId, who, at }))
      if (e.agentId === undefined) {
        const run = await boardStep($, tool, input, result.result, { text, isError, who: 'Krux' })
        // Własny czerwony test Kruxa: przebieg kumpla nie kasuje starego wroga.
        if (run) await update($, ownRed, () => (run.ok ? null : run.failures[0] ?? null))
        await afterOwnTool($, tool, input, isError, text, run?.failures[0], result.result)
      } else {
        const agentId = e.agentId
        // Z pętli kumpla testy i edycje: jego lista zadań to nie plan Kruxa. Imię z apelu,
        // bo ze sceny kumpel schodzi, gdy pas się zwęża.
        let run: KruxTestRun | null = null
        const work = workOf(tool, input)
        if (work === 'test' || work === 'edit') {
          const mate = (await read($, muster)).runs.find(one => one.agentId === agentId)?.mate
          run = await boardStep($, tool, input, result.result, { text, isError, who: mate ?? 'ork' })
        }
        await update($, muster, current => musterTool(current, agentId, tool, input))
        await afterMateTool($, agentId, tool, input, isError, text, run?.failures[0], result.result)
      }
      if (changesRepo(tool, input)) refreshGitLater($)
    }
    return result
  })

  // Narzędzie wątków: model otwiera i zamyka wątki Sztolni, w odpowiedzi widzi otwarte z id.
  // Literał, nie stała: `claude plugin validate` czyta matcher ze źródła (test pilnuje zgodności z THREAD_TOOL_NAME).
  on('tool.call', { tool: 'mcp__krux-mod__watki' }, async ($, e) => {
    let now = EMPTY_THREADS
    await update($, threads, current => (now = threadsAfter(current, e as unknown as Record<string, unknown>)))
    // Wynik narzędzia moda to tekst: rekord obiektem silnik odrzuca.
    const report = threadsReport(now)
    return { result: report, text: report }
  })

  // Po turze miernik ocenia głos, a kronika notuje, kto z hordy się odezwał.
  on('turn.complete', async ($, e, next) => {
    if (e.agentId !== undefined) {
      await crewStep($, { kind: 'mate-done', agentId: e.agentId })
      $.clock.after(EVENT_HOLD_MS, () => void crewStep($, { kind: 'expire' }))
      const agentId = e.agentId
      const now = await $.clock.now()
      await update($, muster, current => musterDone(current, agentId, now))
      return next(e)
    }
    // Czas tury daje silnik (`durationMs`, zegar ścienny); `turnAt` służy już tylko echu prośby.
    await update($, turnAt, () => null)
    if (e.durationMs >= 300_000) $.ui.toast(`Krux skończyć po ${Math.floor(e.durationMs / 60_000)} min.`)
    await update($, activity, () => null)
    refreshGitLater($)
    if (e.reason === 'answer' && (await read($, modes)).persona) {
      // Poprawka jedzie raz: krótka odpowiedź nie świadczy o dryfie, więc stary werdykt gaśnie.
      const verdict = gauge(e.answer, await read($, longAnswer))
      await update($, drift, () => verdict)
      const noted = await read($, noteMate)
      await update($, lore, now => recordAnswer(now, matesNamed(e.answer), noted))
    }
    await remember($)
    return next(e)
  })

  // Słowo spinnera po orkowemu; to samo słowo przez całą turę.
  on('ui.render', { component: 'Spinner' }, async ($, e, next) => {
    if (!(await read($, modes)).persona || e.props.message !== null) return next(e)
    const scene = (await read($, activity))?.scene
    return next({ ...e, props: { ...e.props, word: spinnerWord(e.props.mode, e.props.word, scene) } })
  })

  // Etykiety trybów w stopce, obok tych, które rysuje Claude Code.
  on('ui.render', { component: 'SessionMode' }, async ($, e, next) => {
    const now = await read($, modes)
    const automatic = await read($, autoKonkret)
    const labels = (['persona', 'konkret', 'flow', 'czat'] as const)
      .filter(mode => now[mode] || (mode === 'konkret' && automatic))
      .map(mode => (mode === 'persona' ? 'krux' : mode === 'konkret' && !now.konkret ? 'konkret (auto)' : mode))
    if (labels.length === 0) return next(e)
    return next({ ...e, props: { ...e.props, modes: [...e.props.modes, ...labels] } })
  })

  // Tabliczki w transkrypcie: kto mówi. Sam rysunek, model ich nie czyta.
  // Silnik stawia pusty wiersz nad wiadomością; tabliczka leży na nim
  // (`absolute`), więc nie dokłada własnego wiersza ani przerwy pod sobą.
  // Każdy blok odpowiedzi stoi przy kresce w kolorze Kruxa (`quote`: krawędź
  // z lewej), więc długa rozmowa dzieli się na bloki; pierwszy dostaje tabliczkę.
  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    if (e.surface !== GRID_SURFACE) return next(e)
    const now = await read($, modes)
    if (now.czat) return drawChat($, e, 'Krux', () => next(e))
    if (!now.persona) return next(e)
    const theirs = await next(e)
    const { Box, Text } = $.ui.resolve(e)
    const block = Box({ borderStyle: 'quote', borderColor: ruleColor(await moodAt($, `${e.component}:${e.requestId}`, 'Krux')), marginBottom: -1, children: [Box({ marginTop: -1, children: [theirs] })] })
    if (!e.props.isFirstOfReply) return block
    // Tabliczka raz na turę; echo prośby otwiera ją ponownie na bloku po długiej robocie.
    const claimed = claimPlate(e.requestId)
    const echo = await echoAt($, e.requestId)
    if (!claimed && echo === null) return block
    const plate = Box({
      key: 'nameplate',
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      flexDirection: 'row',
      children: [
        Text({ bold: true, color: KRUX_COLOR, children: [NAMEPLATE.krux] }),
        ...(echo === null ? [] : [Box({ flexShrink: 1, minWidth: 0, children: [Text({ dimColor: true, wrap: 'truncate-end', children: [` · do prośby: „${echo}”`] })] })]),
      ],
    })
    return Box({ flexDirection: 'column', children: [block, plate] })
  })

  on('ui.render', { component: 'UserMessage' }, async ($, e, next) => {
    if (e.surface !== GRID_SURFACE) return next(e)
    const now = await read($, modes)
    if (now.czat) {
      // task.id łączy raport po tożsamości, from.name samo nie dowodzi subagenta.
      const id = e.props.task?.id
      if (id !== undefined) {
        const mate = await reportMate($, id)
        if (mate !== undefined) return drawChat($, e, mate, () => next(e))
      }
      // Prośba Morry bez tła wiersza silnika; komendy zostają podświetlone.
      if (fromPerson(e.props.origin)) return drawChat($, e, 'Morra', () => next(e), isCommandText(e.props.text) ? undefined : e.props.text)
      return next(e)
    }
    if (!fromPerson(e.props.origin) || !now.persona) return next(e)
    const theirs = await next(e)
    const { Box, Text } = $.ui.resolve(e)
    const plate = Box({ key: 'nameplate', position: 'absolute', top: 0, left: 0, children: [Text({ bold: true, color: MORRA_COLOR, children: [NAMEPLATE.morra] })] })
    return Box({ flexDirection: 'column', children: [theirs, plate] })
  })

  // Złączenie po tool_use_id, nigdy po nazwie narzędzia ani requestId grupy.
  // Bez wpisu (np. narzędzie w toku albo stara historia) pełny wiersz silnika.
  // W czacie wiersze narzędzi stoją pod treścią dymków, nie pod awatarami.
  on('ui.render', { component: ['ToolUse', 'ToolResult', 'ToolGroup'] }, async ($, e, next) => {
    if (e.surface !== GRID_SURFACE || !(await read($, modes)).czat) return next(e)
    const table = $.ui.resolve(e)
    if (e.component === 'ToolGroup') {
      // Id zapisane przed `next`: wiersze grupy rysują się w jego trakcie.
      // Wiersz narysowany samodzielnie, zanim dołączył do grupy, rysuje się
      // od nowa (`invalidate`), żeby nie dostał wcięcia drugi raz.
      let joined = false
      for (const call of e.props.calls) {
        if (call.tool_use_id === undefined || groupedTools.has(call.tool_use_id)) continue
        groupedTools.add(call.tool_use_id)
        joined = true
      }
      trimOldest(groupedTools, GROUPED_TOOLS_LIMIT)
      const content = await next(e)
      if (joined) $.ui.invalidate('ui.render')
      return toolIndent(table, content)
    }
    if (groupedTools.has(e.props.tool_use_id)) return next(e)
    return toolIndent(table, await next(e))
  })

  on('ui.render', { component: ['ToolUse', 'ToolResult', 'ToolGroup'] }, async ($, e, next) => {
    if (!await journalShown($, e.surface)) return next(e)
    const entries = (await read($, journal)).entries
    const calls = e.component === 'ToolGroup' ? e.props.calls : [e.props]
    const matched = calls.map(call => call.tool_use_id === undefined ? undefined : entries.findLast(entry => entry.id === call.tool_use_id))
    // Grupa jest całością: brak choć jednego id nie może zgubić jego wyniku.
    if (matched.length === 0 || matched.some(entry => entry === undefined)) return next(e)
    const columns = e.viewport?.columns
    if (columns === undefined || !Number.isFinite(columns) || columns <= 0) return next(e)
    const table = $.ui.resolve(e)
    // Wiersz narzędzia już niesie linię dziennika; osobny wynik dałby ją drugi raz.
    if (e.component === 'ToolResult') return table.Box({ key: 'journal-result', height: 0 })
    return toolLine(table, matched as NonNullable<typeof matched[number]>[], columns - TOOL_INDENT)
  })

  // Pas nad promptem: podpis z lewej, za nim Krux i wysłani kumple, dymek nad
  // tym, kto ostatnio coś zrobił. Plan liczy `band.ts`; tu tylko stan i elementy.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const desk = e.surface === DESK_SURFACE
    if (e.props.hasSurvey || (e.surface !== GRID_SURFACE && !desk)) return next(e)
    // Zwinięty pas: silnik dalej prosi o drzewo, ale nic z niego nie pokazuje. Bez płótna nie ma
    // zegara klatek ani budzenia pokoju na darmo; starszy silnik pola nie zna i pas rysuje jak dotąd.
    if (e.props.isCollapsed === true) return next(e)
    const now = await read($, modes)
    if (!now.persona || !now.animacje) return next(e)
    const working = e.props.isWorking
    if (!working && !now.kowal) return next(e)
    const table = $.ui.resolve(e)
    const scene = await read($, crew)
    const members = await liveMembers($, scene.members)
    const input: BandInput = {
      working,
      activity: working ? await read($, activity) : null,
      strikes: await read($, strikes),
      total: await read($, sessionStrikes),
      moods: await read($, moods),
      members,
      held: scene.bubble,
      cues: scene.cues ?? [],
      waiting: (await read($, waiting)) > 0,
      still: await read($, still),
      now: await $.clock.now(),
      columns: e.props.bodyColumns,
      rows: e.props.maxRows,
      hasClient: desk || ('Client' in table && !forgeFault),
      // Desktop daje pasowi mało kolumn: z podpisem obok pokój kurczył się do minimum, bez
      // paleniska i z uciętą sztolnią. Podpis idzie nad rysunek, a pokój bierze całą szerokość.
      captionAbove: desk && 'Svg' in table,
      red: (await read($, board)).test?.ok === false,
      ...blessedOf(await read($, lore)),
    }
    const plan = bandPlan(input)
    const theirs = await next(e)
    const { Box, Text } = table
    // Kreska nad pasem oddziela go od odpowiedzi i zabiera jeden wiersz; Desktop oddziela go sam.
    const rule = plan.rule && !desk ? [Text({ dimColor: true, wrap: 'truncate-end', children: ['─'.repeat(Math.max(1, e.props.bodyColumns))] })] : []
    if (plan.stage === null || (!desk && (!('Client' in table) || forgeFault))) {
      const caption = [[plan.verb, plan.target].filter(Boolean).join(' '), plan.tally].filter(Boolean).join(' · ')
      const line = Text({ dimColor: true, wrap: 'truncate-end', children: [`⚒ ${caption}`] })
      return Box({ flexDirection: 'column', children: [...rule, line, theirs] })
    }
    const captionLines = [
      Text({ bold: true, color: KRUX_COLOR, wrap: 'truncate-end', children: [plan.verb] }),
      ...(plan.target ? [Text({ dimColor: true, wrap: 'truncate-middle', children: [plan.target] })] : []),
      ...(plan.tally ? [Text({ dimColor: true, wrap: 'truncate-end', children: [plan.tally] })] : []),
    ]
    if (desk && 'Svg' in table) {
      const art = table.Svg({ ...(await deskArt($, `band:${e.requestId}`, plan.stage.props, [plan.verb, plan.target].filter(Boolean).join(' '))) })
      // Podpis w jednym wierszu nad rysunkiem: czasownik, cel i ukryci kumple obok siebie.
      return Box({ flexDirection: 'column', children: [Box({ flexDirection: 'row', columnGap: CAPTION_GAP, children: captionLines }), art, theirs] })
    }
    const caption = Box({ flexDirection: 'column', width: CAPTION_COLUMNS, children: captionLines })
    const forge = table.Client({ key: 'forge', module: './forge.ts', props: plan.stage.props, width: plan.stage.width, height: plan.stage.height })
    return Box({
      flexDirection: 'column',
      children: [...rule, Box({ flexDirection: 'row', columnGap: CAPTION_GAP, alignItems: 'flex-start', children: [caption, forge] }), theirs],
    })
  })

  // Tło Desktopu: kopalnia za rozmową. Liczby dla shadera to stan sesji; zapis atomów, które
  // hook czyta, sam prosi o nowy rysunek, a aplikacja płynnie dochodzi do nowych liczb.
  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    if (e.props.plugin !== 'krux-mod' || e.props.scene !== BACKDROP_SCENE) return next(e)
    const table = $.ui.resolve(e)
    if (!('Svg' in table)) return next(e)
    const art = table.Svg({ source: backdropSvg(), alt: BACKDROP_ALT })
    if (!('Shader' in table) || await read($, still)) return art
    const values = backdropValues({ working: (await read($, activity)) !== null, red: (await read($, board)).test?.ok === false, mood: (await read($, moods)).faces.Krux })
    return table.Shader({ module: './kopalnia.ts', values, children: [art] })
  })

  // Krzyżyk Morry na Sztolni gasi tryb, żeby panel nie wracał przy następnym starcie.
  on('ui.close', async ($, e, next) => {
    if (e.id === SHAFT_PANE && e.origin.kind === 'person' && (await read($, modes)).sztolnia) {
      await setModes($, { mode: 'sztolnia', on: false })
      $.ui.toast('Sztolnia zamknięta. Wraca przez /krux sztolnia.')
    }
    return next(e)
  })

  // Sztolnia: stan roboty. Plan, ostatni przebieg testów, horda w biegu,
  // kontekst i limity; drzewo buduje `shaft.ts`. Diff i drzewo zmian rysuje silnik (`/diff`).
  on('ui.render', { component: 'Pane', requestId: SHAFT_PANE }, async ($, e) => {
    const table = $.ui.resolve(e)
    const tab = await read($, shaftTab)
    const tabs = shaftTabs(table, tab, async selected => { await update($, shaftTab, () => selected) })
    const now = await $.clock.now()
    if (tab === 'kopalnia') {
      // Żywa kopalnia obok rozmowy: te same liczby co tło Desktopu. Płótno tylko w terminalu;
      // Desktop dostaje nieruchomy rysunek tła, a bez żadnego z nich zostaje jedna linia.
      const values = backdropValues({ working: (await read($, activity)) !== null, red: (await read($, board)).test?.ok === false, mood: (await read($, moods)).faces.Krux })
      const columns = e.props.bodyColumns
      const rows = Math.max(0, e.props.scroll.bodyRows - 1)
      const art = e.surface === GRID_SURFACE && 'Client' in table && columns >= ANNEX_MIN && rows >= ROOM_ROWS / 2
        ? table.Client({ key: 'mine', module: './mine.ts', props: { ...values, columns, rows, still: (await read($, still)) || !(await read($, modes)).animacje }, width: columns, height: rows })
        : e.surface === DESK_SURFACE && 'Svg' in table
          ? table.Svg({ source: backdropSvg(), alt: BACKDROP_ALT })
          : table.Text({ dimColor: true, wrap: 'truncate-end', children: ['Kopalnia potrzebować szerszego panelu.'] })
      return table.Box({ flexDirection: 'column', children: [tabs, art] })
    }
    if (tab === 'dziennik') return table.Box({ flexDirection: 'column', children: [tabs, journalTree(table, await read($, journal), e.props.bodyColumns, now)] })
    const plan = await read($, board)
    // Odczyt tyknięcia apelu zapisuje panel na przerysowanie co 1 s: czas orków płynie.
    await read($, musterNow)
    const ids = await runningIds($)
    const horde = musterRows(await read($, muster), now, ids, 6)
    const content = shaftTree(table, { board: plan, horde, usage: await read($, usage), git: await read($, git), threads: await read($, threads), moods: (await read($, moods)).faces, now, columns: e.props.bodyColumns, rows: Math.max(0, e.props.scroll.bodyRows - 1), fill: e.props.placement !== 'inline' })
    return table.Box({ flexDirection: 'column', children: [tabs, content] })
  })

  // Panel /krux: kuźnia, tryby pod klawiszami 1–7, horda.
  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const now = await read($, modes)
    const isStill = (await read($, still)) || !now.animacje
    const mood = await read($, moods)
    const table = $.ui.resolve(e)
    const { Box, Text, Button } = table
    const toggleButton = (mode: KruxMode, hotkey: string) =>
      Button({
        key: `toggle-${mode}`,
        label: `${mode}: ${now[mode] ? 'on' : 'off'}`,
        hotkey,
        plain: true,
        dimColor: !now[mode],
        onPress: async () => {
          const { on: isOn, note } = await setModes($, { mode, on: 'flip' })
          if (mode === 'sztolnia') await syncShaftPane($, isOn)
          if (note) {
            const at = await $.clock.now()
            pendingNotes = [...freshNotes(at), { text: note, at }].slice(-NOTES_LIMIT)
          }
          $.ui.toast(userLine(mode, isOn))
        },
      })
    const scale = e.props.bodyColumns >= forgeColumns('pane', 2) + 2 ? 2 : 1
    // Ogień czuje robotę: pełny w turze, żar w spoczynku, dym, gdy Krux zły po smrodzie.
    const heat = mood.faces.Krux === 'grumpy' ? 'smoke' : (await read($, turnAt)) !== null ? 'blaze' : 'ember'
    const smithy: ForgeProps = { variant: 'pane', scale, still: isStill, rest: false, slots: 1, heat, bubbleRows: false, orcs: [{ key: 'krux', face: 'Krux', scene: 'hammer', mood: mood.faces.Krux }], bubble: null }
    const art =
      e.surface === DESK_SURFACE && 'Svg' in table
        ? [table.Svg({ ...(await deskArt($, `pane:${e.requestId}`, { ...smithy, scale: 1 }, 'Krux kuć przy palenisku')) })]
        : e.surface === GRID_SURFACE && 'Client' in table && !forgeFault && e.props.bodyColumns >= forgeColumns('pane', 1)
          ? [
              table.Client({
                key: `forge-pane-${scale}-${isStill ? 'still' : 'live'}`,
                module: './forge.ts',
                props: smithy,
                width: forgeColumns('pane', scale),
                height: 3 * scale,
              }),
            ]
          : []
    return Box({
      flexDirection: 'column',
      gap: 1,
      children: [
        ...art,
        Box({
          flexDirection: 'column',
          children: [
            Text({ bold: true, children: ['Tryby'] }),
            // Przyciski zawijają się do szerokości panelu w równych komórkach.
            Box({
              flexDirection: 'row',
              flexWrap: 'wrap',
              columnGap: 1,
              children: MODES.map((mode, index) => Box({ key: `cell-${mode}`, width: MODE_CELL, children: [toggleButton(mode, String(index + 1))] })),
            }),
          ],
        }),
        Box({
          flexDirection: 'column',
          children: [
            Text({ bold: true, children: ['Horda'] }),
            ...MATES.map(mate =>
              Box({
                key: `orc-${mate}`,
                flexDirection: 'row',
                columnGap: 1,
                children: [Text({ color: ORC_COLOR, bold: true, children: [mate.padEnd(6)] }), Text({ dimColor: true, children: [ROSTER[mate].trade] })],
              }),
            ),
          ],
        }),
        Text({ dimColor: true, children: ['1–7 przełączają · Esc zamyka · skill hordy: /krux-mod:krux-horda'] }),
      ],
    })
  })
}
