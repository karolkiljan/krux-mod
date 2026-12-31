import { atom, read, update } from 'claude-code'
import type { AgentStatus, ClientElements, EngineInterface, Register, RenderElement, Timer } from 'claude-code'

import type { KruxActivity, KruxLore, KruxMate, KruxMode, KruxModes, KruxMood, KruxScene } from '../types'
import { BACKDROP_ALT, BACKDROP_GLASS, BACKDROP_SCENE, backdropSvg, backdropValues } from './backdrop'
import type { BackdropValues } from './backdrop'
import { CAPTION_COLUMNS, CAPTION_GAP, bandPlan } from './band'
import { EMPTY_CREW, crewAfter, cuesOf, staysAt } from './crew'
import type { CrewEvent } from './crew'
import { fineFrame, headRows, LINE_HEAD } from './fine'
import type { Head } from './fine'
import { FINE_COLORS } from './fine-scene'
import { FINE_ORC_W } from './fine-walk'
import Forge from './forge'
import type { ForgeProps } from './forge'
import { EMPTY_LORE, recordTool, type Recorded } from './lore'
import { MATE_VOICE } from './mate-voice'
import Mine, { MINE_MAX_COLUMNS, MINE_MAX_ROWS } from './mine'
import { CALM, EVENT_HOLD_MS, mateIn, mateMoodAfter, mateOfType, moodsAfter, moodsTick } from './mood'
import { CELL_H, octantRuns } from './octant'
import { MORRA_COLOR } from './palette'
import { MODE_CELL, NAME_COLUMNS, PAIR_GAP, PANE_HELP, TRADE_COLUMNS, panePlan } from './pane'
import { MATES, ROSTER } from './roster'
import { ALARM_COLOR, ANNEX_MIN, FRAME_MS, OK_COLOR, PALETTE, ROOM_ROWS, SPEAKER_COLOR, forgeColumns, runsOf, walkerRows } from './sprites'
import type { Run } from './sprites'
import type { ShaftProps } from './shaft'
import { SHAFT_MAX_COLUMNS, SHAFT_MIN } from './shaft'
import { SPACER_MIN } from './spacer'
import type { SpacerProps } from './spacer'
import { STAND } from './stage'
import { drawsOctants } from './terminal'
import { terminalText } from './terminal-text'
import { FORGE_SOUND } from './sound'
import { drawHeadless, headless, svgOf } from './vector'
import type { Headless } from './vector'
import { ORCA_SCENE_DEBOUNCE, ORCA_SCENE_VERSION, orcaSceneFile, orcaSceneKey, orcaSceneText } from './orca'
import type { OrcaScene } from './orca'
import { UNDERLAY_MAX_COLUMNS, UNDERLAY_MAX_ROWS } from './underlay'
import {
  COMPACT_NOTE,
  DEFAULT_MODES,
  HELP,
  MODES,
  NAMEPLATE,
  applyToggle,
  describePhase,
  describeTool,
  describeToolAhead,
  fromPerson,
  modelNote,
  parseCommand,
  parsePhrase,
  placeholderLine,
  spinnerWord,
  statusLine,
  stripFrontmatter,
  turnWord,
  userLine,
  workOf,
} from './voice'
import type { Toggle } from './voice'

const PANE = 'krux'
const MINE_PANE = 'kopalnia'
const MINE_COLUMNS = 56
// Kopalnia na Desktopie: tyle komórek mieści panel bez zmniejszania pikseli.
const MINE_DESK = { columns: 80, rows: 30 }
// O tyle wierszy panel `/krux` prosi silnik; bez tego pod rozmową dostaje jedną trzecią wysokości,
// czyli sam rysunek.
const PANE_ROWS = 21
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
// Tura od tylu milisekund kończy się powiadomieniem albo toastem.
const LONG_TURN_MS = 300_000
// Dół okna terminala bez kopalni: kreska i pas (6 wierszy), pole wpisywania, stopka. Bez pasa
// zostają samo pole i stopka.
const FOOT_WITH_BAND = 14
const FOOT_BARE = 7
// Tryb `czat`: okienko zostawia wolną co szóstą kolumnę okna po stronie drugiego mówcy. Głowa Kruxa
// z odstępem ma `CHAT_HEAD` kolumn i w węższym oknie znika, bo zabierałaby miejsce tekstowi.
const CHAT_HEAD = 8
// Drobna głowa jest szersza o uszy; odstęp ma tylko od kreski.
const CHAT_FINE_HEAD = 9
const CHAT_FACE: Head = { look: 'mid', eye: 'r', frown: false, mouth: 'shut', face: 'Krux' }
const ASKING_FACE: Head = { ...CHAT_FACE, mouth: 'open' }
const CHAT_HEAD_COLUMNS = 100
const chatGap = (columns: number) => Math.floor(columns / 6)
// Szyb stoi w tym odstępie, przy prawej krawędzi rozmowy.
const shaftLane = (columns: number) => Math.min(SHAFT_MAX_COLUMNS, chatGap(columns))
// Kolumny kreski (`quote` ma pustą kolumnę także z prawej) i tabliczki przy odpowiedzi.
const RULE = 2
const PLATE = 7
// Węższe okno zostawia logo silnikowi.
const WELCOME_COLUMNS = 40
// Co tyle sprawdzamy, czy wysłani kumple jeszcze żyją. Czekający na własnego agenta albo robotę
// w tle żyje i zaraz wróci do pracy, więc zostaje.
const CREW_CHECK_MS = 2000
const ALIVE: ReadonlySet<AgentStatus> = new Set(['pending', 'running', 'waiting'])
// Tyle Krux duma albo pisze przy stanowisku ostatniego narzędzia. Dłuższa faza ma własny sprzęt;
// krótsza kazałaby mu przez całą turę chodzić od ściany do ściany.
const PHASE_SETTLE_MS = 8000

const modes = atom({ plugin: 'krux-mod', key: 'modes' } as const, DEFAULT_MODES)
const still = atom({ plugin: 'krux-mod', key: 'still' } as const, false)
const working = atom({ plugin: 'krux-mod', key: 'working' } as const, false)
const activity = atom({ plugin: 'krux-mod', key: 'activity' } as const, null)
const strikes = atom({ plugin: 'krux-mod', key: 'strikes' } as const, 0)
const sessionStrikes = atom({ plugin: 'krux-mod', key: 'sessionStrikes' } as const, 0)
const lore = atom({ plugin: 'krux-mod', key: 'lore' } as const, EMPTY_LORE)
const red = atom({ plugin: 'krux-mod', key: 'red' } as const, false)
const moods = atom({ plugin: 'krux-mod', key: 'mood' } as const, CALM)
const crew = atom({ plugin: 'krux-mod', key: 'crew' } as const, EMPTY_CREW)
const waiting = atom({ plugin: 'krux-mod', key: 'waiting' } as const, 0)
const light = atom({ plugin: 'krux-mod', key: 'light' } as const, false)
const deskFrame = atom({ plugin: 'krux-mod', key: 'deskFrame' } as const, 0)

// Pamięć modułu: reload zaczyna ją od nowa.
// Tekst persony czyta session.start.
let persona = ''
// Notka dla modelu po przełączeniu persony z panelu: dojedzie z następnym promptem.
let pendingNote: string | null = null
// Płótna `Client`, które w tej sesji padły: ich miejsca rysują sam tekst.
const faulted = new Set<string>()
// Powierzchnie, na których system prosi o mniej ruchu. Wie to tylko płótno `Client`, więc mówi o tym
// `spacer.ts`; ustawienie Claude Code siedzi osobno, w `still`. Pamięć modułu przeżywa `/clear`.
const calmSurfaces = new Set<string>()
// Powierzchnie, na których Krux jest w kuźni: tak mówi jej płótno. Na rozmowie staje dopiero, gdy go
// tam nie ma, bo dwóch naraz nie ma.
const inForge = new Set<string>()
// Powierzchnie, na których stoi szyb (`shaft.ts`): Krux na spacerze chodzi wtedy po nim, a nie po dole
// rozmowy. Czy silnik rysuje tę warstwę, wie tylko płótno, więc samo mówi, że stoi, w każdej turze od
// nowa: gdy silnik zdejmie ją po cichu, Krux wraca na dół rozmowy, zamiast zniknąć.
const shafts = new Set<string>()
// Powierzchnie, które oddały szybowi prawy pas rozmowy. `shafts` pustoszeje co turę, a wiadomości Morry
// mają przez to nie skakać, więc pas zostaje zajęty, póki szyb ma gdzie stać.
const lanes = new Set<string>()
// Kto przyszedł na scenę pod tym `agentId`: wznowiony kumpel wraca pod swoim imieniem.
const known = new Map<string, KruxMate | null>()
// Mina mówcy z pierwszego rysunku wiadomości: przerysowany dawny blok jej nie zmienia.
const messageRules = new Map<string, KruxMood>()

// Trwające wywołania Kruxa i kumpli (po `agentId`): przy równoległych scena wraca do tego, które
// jeszcze trwa, zamiast zostać przy skończonym.
const underway = new Map<string | undefined, KruxActivity[]>()
// W tej turze coś się stało: miny z niej przeżyją początek następnej, starsze gasną.
let isEventful = false
// Tury od początku sesji: po każdej Krux wychodzi na spacer inną drogą.
let turns = 0

// Najstarsze wpisy wypadają pierwsze (kolejność wstawiania Map i Set). Limity z dużym zapasem,
// żeby przerysowana dawna wiadomość nic nie zgubiła, a długa sesja nie rosła bez końca.
const SEEN_LIMIT = 2000
const KNOWN_LIMIT = 100

function trimOldest(entries: Map<string, unknown> | Set<string>, limit: number): void {
  for (const key of entries.keys()) {
    if (entries.size <= limit) return
    entries.delete(key)
  }
}

function debug($: EngineInterface, what: string, error: unknown): void {
  $.ui.log(`${what}: ${error instanceof Error ? error.message : String(error)}`, { to: 'debug' })
}

// Tryby żyją w `$.store` pod `mode.<tryb>`; `modes` to jeden obiekt starych wersji.
async function savedModes($: EngineInterface): Promise<KruxModes> {
  const old = (await $.store.get('modes')) as Partial<Record<KruxMode, unknown>> | null | undefined
  const loaded: KruxModes = { ...DEFAULT_MODES }
  for (const mode of MODES) {
    const value = (await $.store.get(`mode.${mode}`)) ?? old?.[mode]
    if (typeof value === 'boolean') loaded[mode] = value
  }
  return loaded
}

// Logo i podpowiedź w pustym polu silnik rysuje, zanim `session.start` wczyta tryby: wtedy mówi
// magazyn. Atom czytamy zawsze, bo jego zapis prosi o nowy rysunek.
let hasModes = false
async function modesNow($: EngineInterface): Promise<KruxModes> {
  const now = await read($, modes)
  return hasModes ? now : savedModes($)
}

// Klucze wersji sprzed 0.28.0, których nikt już nie czyta: pamięć hordy na katalog i zniesione tryby.
async function sweepStore($: EngineInterface): Promise<void> {
  const live = new Set<string>(MODES.map(mode => `mode.${mode}`))
  for (const key of await $.store.keys()) {
    if (key.startsWith('memory.') || (key.startsWith('mode.') && !live.has(key))) await $.store.delete(key)
  }
}

// Przełącznik bez `on`/`off` odwraca to, co pokazuje ta sesja, nie wpis innej sesji w `$.store`.
async function setMode($: EngineInterface, toggle: Toggle): Promise<{ next: KruxModes; on: boolean; note: string | null }> {
  let next = applyToggle(await read($, modes), toggle)
  const on = next[toggle.mode]
  await $.store.set(`mode.${toggle.mode}`, on)
  await update($, modes, current => {
    next = { ...current, [toggle.mode]: on }
    return next
  })
  if (toggle.mode === 'tlo' || (toggle.mode === 'dzwiek' && next.tlo)) await syncBackdrop($, next)
  return { next, on, note: modelNote(toggle.mode, on) }
}

// Motyw Desktopu (tryb `tlo`): scena za rozmową i dźwięk kuźni (`dzwiek`). Motyw sesji jest jeden
// i wygrywa ostatni ustawiony, więc stawiamy go tylko przy włączonym trybie, a zdejmujemy tylko na
// prośbę Morry (`/krux tlo off`). Powierzchnia bez tła (terminal) odmawia: to nie błąd, tryb
// zostaje na następny Desktop. Silnik, który nie zna `sound`, odrzuca cały motyw: wtedy samo tło.
// Kopalnia jest ciemna, więc aplikacja pisze na niej jasnym tekstem także w trybie jasnym.
async function syncBackdrop($: EngineInterface, now: KruxModes): Promise<void> {
  const look = { backdrop: { scene: BACKDROP_SCENE, glass: BACKDROP_GLASS }, overrideColorScheme: 'dark' as const }
  try {
    if (!now.tlo) {
      await $.theme.clear()
      return
    }
    const silent = () => $.theme.set(look)
    const result = now.dzwiek
      ? await $.theme.set({ ...look, sound: FORGE_SOUND }).catch(error => {
        debug($, 'dźwięk', error)
        return silent()
      })
      : await silent()
    if (!result.isDrawn) $.ui.log(`tło: ${JSON.stringify(result)}`, { to: 'debug' })
  } catch (error) {
    debug($, 'tło', error)
  }
}

// Tryby i ruch od nowa: na starcie i po komendach, które zerują `$.state`.
async function loadSession($: EngineInterface): Promise<void> {
  messageRules.clear()
  known.clear()
  underway.clear()
  resetPlates()
  const loaded = await savedModes($)
  await update($, modes, () => loaded)
  hasModes = true
  const settings = (await $.settings.read().catch(() => ({}))) as Record<string, unknown>
  await update($, still, () => settings.prefersReducedMotion === true)
  await update($, light, () => typeof settings.theme === 'string' && settings.theme.includes('light'))
  if (loaded.tlo) await syncBackdrop($, loaded)
}

// Koniec długiej tury. Terminal, który mówi, że stoi w tle, dostaje powiadomienie systemowe; aplikacja
// Desktop ma własne banery, a kto patrzy na okno albo sam przerwał turę, temu wystarczy toast.
async function tellDone($: EngineInterface, text: string, isAborted: boolean): Promise<void> {
  const focus = (await $.state.get({ plugin: 'engine', key: 'focus' })).value
  if (!isAborted && focus === 'blurred' && (await $.session.surfaces()).includes(GRID_SURFACE)) {
    const sent = await $.ui.notify(text, { title: 'Krux' }).catch(() => ({ isSent: false }))
    if (sent.isSent) return
  }
  $.ui.toast(text)
}

// Plugin Krux i ten mod naraz to podwójna persona.
async function warnAboutPlugin($: EngineInterface): Promise<void> {
  const commands = await $.command.list().catch(() => [])
  if (commands.some(command => command.plugin === 'krux' || command.name.startsWith('krux:'))) {
    $.ui.toast('Plugin krux też aktywny: persona podwójna. Wyłącz go: claude plugin disable krux@krux-marketplace')
  }
}

// Jedno przejście sceny; bez zapisu, gdy nic się nie zmienia.
async function crewStep($: EngineInterface, event: CrewEvent): Promise<void> {
  const now = await $.clock.now()
  const seen = await read($, crew)
  if (crewAfter(seen, event, now) === seen) return
  await update($, crew, current => crewAfter(current, event, now))
}

// Czynność na scenie: Krux w pasie albo kumpel na płótnie, od chwili, gdy się zaczęła.
async function noteStep($: EngineInterface, agentId: string | undefined, description: KruxActivity | null): Promise<KruxActivity | null> {
  if (description === null) return null
  const doing = { ...description, startedAt: await $.clock.now() }
  await showStep($, agentId, doing)
  return doing
}

async function showStep($: EngineInterface, agentId: string | undefined, doing: KruxActivity): Promise<void> {
  if (agentId !== undefined) return crewStep($, { kind: 'mate-tool', agentId, doing })
  let isStaying = false
  await update($, activity, before => {
    const station = stationAfter(before, doing.scene)
    isStaying = station !== undefined
    return isStaying ? { ...doing, station } : doing
  })
  if (isStaying) $.clock.after(PHASE_SETTLE_MS, () => settle($, doing.startedAt))
}

// Stanowisko, przy którym Krux zostaje na czas dumania i pisania.
function stationAfter(before: KruxActivity | null, scene: KruxScene): KruxScene | undefined {
  const last = before?.station ?? before?.scene
  return last !== undefined && staysAt(last, scene) ? last : undefined
}

// Ta sama faza trwa dalej: Krux odnosi sprzęt i bierze się do dumania albo pisania.
async function settle($: EngineInterface, startedAt: number | undefined): Promise<void> {
  const now = await read($, activity)
  if (now?.station === undefined || now.startedAt !== startedAt) return
  const { station: _left, ...rest } = now
  await update($, activity, current => (current?.startedAt === startedAt ? rest : current))
}

// Subagent wchodzi na scenę: po `agent.spawn` albo znowu, gdy `SendMessage` go wznowi. Agent
// w tle kończy się poza turą, a zabity nie daje `turn.complete`, więc póki ktoś stoi na scenie,
// co chwilę schodzą ci, których silnik nie widzi już przy życiu (`ALIVE`).
async function enter($: EngineInterface, agentId: string, mate: KruxMate | null): Promise<void> {
  known.set(agentId, mate)
  trimOldest(known, KNOWN_LIMIT)
  await crewStep($, { kind: 'spawn', member: { agentId, mate, scene: 'hammer', target: '' } })
  watchCrew($)
}

// Koniec jednego z równoległych wywołań: gdy to ono było na scenie, wraca to, które jeszcze trwa.
// Strumień mógł już zapowiedzieć następne narzędzie: wtedy scena zostaje przy nim.
async function stepDone($: EngineInterface, agentId: string | undefined, others: KruxActivity[], doing: KruxActivity): Promise<void> {
  const onStage = agentId === undefined ? await read($, activity) : (await read($, crew)).members.find(one => one.agentId === agentId)
  const wasShown = others.at(-1) === doing && onStage?.startedAt === doing.startedAt
  others.splice(others.indexOf(doing), 1)
  const still = others.at(-1)
  if (still === undefined) {
    if (underway.get(agentId) === others) underway.delete(agentId)
  } else if (wasShown && underway.get(agentId) === others) await showStep($, agentId, still)
}

let watching = false
function watchCrew($: EngineInterface): void {
  if (watching) return
  watching = true
  $.clock.after(CREW_CHECK_MS, async () => {
    watching = false
    // Kto wejdzie, zanim przyjdzie lista, tego na niej nie ma, a żyje: schodzą tylko ci, o których pytamy.
    const asked = (await read($, crew)).members.map(member => member.agentId)
    // Bez listy zegar staje, a scena zostaje: ruszy go następny kumpel.
    const agents = await $.agent.list().catch(() => null)
    if (agents === null) return
    const alive = new Set(agents.filter(agent => ALIVE.has(agent.status)).map(agent => agent.id))
    await crewStep($, { kind: 'gone', ids: new Set(asked.filter(id => !alive.has(id))) })
    if ((await read($, crew)).members.length > 0) watchCrew($)
  })
}

// Wynik narzędzia na scenie: zdarzenie zmienia miny i daje orkowi znak do ruchu, a niepewny wynik
// (`unclear`) zdejmuje ślad po dawnym. Kronika liczy tylko robotę Kruxa; wynik kumpla rusza jego minę
// i jego samego.
async function afterTool($: EngineInterface, agentId: string | undefined, tool: string, input: Record<string, unknown>, isError: boolean, text: string, result: unknown, isReadOnly: boolean): Promise<void> {
  let seen: Recorded = { lore: EMPTY_LORE, event: null }
  const record = (before: KruxLore) => (seen = recordTool(before, tool, input, isError, text, result, isReadOnly)).lore
  // Kronika liczona w środku `update`: równoległe narzędzia nie gubią sobie zapisów.
  if (agentId === undefined) await update($, lore, record)
  else record(EMPTY_LORE)
  const { event, unclear, lore: after } = seen
  if (agentId === undefined) {
    await update($, moods, now => (event !== null ? moodsAfter(event, after) : unclear === undefined ? moodsTick(now) : CALM))
    if (event !== null) isEventful = true
    await crewStep($, { kind: 'own-tool', event })
  } else {
    const mate = (await read($, crew)).members.find(one => one.agentId === agentId)?.mate
    if (mate && (event !== null || unclear !== undefined)) await update($, moods, now => mateMoodAfter(now, mate, event))
    if (event !== null && mate !== undefined) {
      isEventful = true
      await crewStep($, { kind: 'mate-event', agentId, event })
    }
  }
  if (event === 'test-pass' || event === 'test-fail' || unclear === 'test') await update($, red, () => event === 'test-fail')
  if (event !== null) $.clock.after(EVENT_HOLD_MS, () => void crewStep($, { kind: 'expire' }))
}

// Tabliczka raz na turę. Silnik stawia kropkę (`isFirstOfReply`) na każdym bloku po grupie
// narzędzi, a stanu w trakcie rysowania zapisać nie wolno: `turn.start` zaznacza turę, pierwszy
// nowy blok z kropką zabiera tabliczkę po `requestId` (przerysowanie go nie gubi). Historia sprzed
// pierwszej żywej tury (start, `/clear`, `/resume`, fork) dostaje tabliczkę na każdej kropce.
const plates = { live: false, pending: false, owners: new Set<string>(), seen: new Set<string>() }

function resetPlates(): void {
  plates.live = false
  plates.pending = false
  plates.owners.clear()
  plates.seen.clear()
}

function claimPlate(id: string): boolean {
  if (plates.owners.has(id)) return true
  // Znany blok bez tabliczki to dawny blok przerysowany (resize, ctrl+o): nie zabiera cudzej.
  const claims = !plates.live || (plates.pending && !plates.seen.has(id))
  plates.seen.add(id)
  trimOldest(plates.seen, SEEN_LIMIT)
  if (!claims) return false
  if (plates.live) plates.pending = false
  plates.owners.add(id)
  trimOldest(plates.owners, SEEN_LIMIT)
  return true
}

// Kolor kreski przy bloku: wynik roboty z chwili jego pierwszego rysunku w żywej turze. Historia zostaje
// spokojna, inaczej ostatnie zdarzenie pomalowałoby całą dawną rozmowę.
async function ruleAt($: EngineInterface, id: string): Promise<KruxMood> {
  const mood = messageRules.get(id) ?? (plates.live ? (await read($, moods)).rule : 'calm')
  if (!messageRules.has(id)) {
    messageRules.set(id, mood)
    trimOldest(messageRules, SEEN_LIMIT)
  }
  return mood
}

const KRUX_COLOR = SPEAKER_COLOR.Krux
// Kreska odpowiedzi: zielona po zielonych testach, budowaniu i commicie, czerwona po smrodzie.
const RULE_COLOR: Record<KruxMood, string> = { calm: KRUX_COLOR, proud: OK_COLOR, grumpy: ALARM_COLOR }

// Płótno na Desktopie: jedno na miejsce rysowania, stan i zegar w module hooków, bo Desktop
// rysuje `Client` tylko divami i spanami. Zegar tyka, póki płótno się rusza i ktoś je rysuje;
// zapis `deskFrame` przerysowuje tylko miejsca, które go czytają.
type Desk = { surface: Headless; timer: Timer | null; drawnAt: number }
type DeskState = { frame: number; idle?: boolean; reduced?: boolean; still?: boolean; snoozing?: boolean; wakes?: boolean }
const desks = new Map<string, Desk>()

// Płótno w bezruchu: kuźnia zapisuje go jako `reduced`, kopalnia jako `still`.
function isHeld(state: DeskState): boolean {
  return state.reduced === true || state.still === true
}

const DESKS_LIMIT = 4

function dropDesk(site: string): void {
  desks.get(site)?.timer?.cancel()
  desks.delete(site)
}

async function deskArt<P>($: EngineInterface, site: string, module: (props: P, surface: never) => unknown, props: P, alt: string): Promise<{ source: string; alt: string }> {
  await read($, deskFrame)
  const desk = desks.get(site) ?? { surface: headless(), timer: null, drawnAt: 0 }
  desks.set(site, desk)
  for (const old of desks.keys()) {
    if (desks.size <= DESKS_LIMIT) break
    dropDesk(old)
  }
  const tree = drawHeadless(module, props, desk.surface)
  const state = desk.surface.state as DeskState
  desk.drawnAt = state.frame
  // Pokój w spoczynku stoi od pierwszej klatki, ale i on potrzebuje zegara: ten liczy ciszę do gościa.
  if ((!state.idle || state.wakes === true) && !isHeld(state) && desk.timer === null) {
    desk.timer = $.clock.every(FRAME_MS, () => {
      const now = desk.surface.state as DeskState
      // Płótno w bezruchu (`still`) nie liczy klatek, więc nie zestarzeje się ani nie zaśnie.
      // W spoczynku pokoju (`wakes`) zegar tyka dalej także po drzemce: liczy ciszę do następnego
      // gościa albo obchodu, a zapis klatki idzie dopiero, gdy płótno się obudzi.
      if (now.frame - desk.drawnAt > DESK_STALE || isHeld(now) || (now.idle && now.snoozing === true && now.wakes !== true)) {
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

// Stan sesji w liczbach dla tła i Kopalni.
async function mineValues($: EngineInterface): Promise<BackdropValues> {
  return backdropValues({ working: await read($, working), red: await read($, red), mood: (await read($, moods)).faces.Krux })
}

// Most do Orca (`orca.ts`): w sesji uruchomionej z Orca (`ORCA_APP_VERSION`) plik sceny pod
// katalogiem domowym, który czyta plugin Orca z korzenia repo. `undefined`: jeszcze nie sprawdzone.
// Zapis idzie po zmianie atomów sceny (`state.set`), zebranej w jeden po `ORCA_SCENE_DEBOUNCE` ms,
// i tylko przy innej treści niż ostatnio; poza Orca nic nie pisze.
let orcaFile: string | null | undefined
let orcaWritten = ''
let orcaTimer: Timer | null = null

function hostReset(): void {
  orcaFile = undefined
  orcaWritten = ''
  octants = undefined
}

async function orcaTarget($: EngineInterface): Promise<string | null> {
  if (orcaFile === undefined) {
    const inOrca = await $.env.get('ORCA_APP_VERSION')
    const home = await $.env.get('HOME')
    orcaFile = inOrca && home ? orcaSceneFile(home, await $.session.id()) : null
  }
  return orcaFile
}

// Czy terminal sam rysuje oktanty: pytamy raz na start sesji, nie przy każdym rysunku.
let octants: boolean | undefined

async function isFine($: EngineInterface): Promise<boolean> {
  octants ??= drawsOctants({ program: await $.env.get('TERM_PROGRAM'), version: await $.env.get('TERM_PROGRAM_VERSION'), orca: await $.env.get('ORCA_APP_VERSION') })
  return octants
}

async function orcaScene($: EngineInterface, ended: boolean): Promise<OrcaScene> {
  const now = await read($, modes)
  const isWorking = await read($, working)
  const scene = await read($, crew)
  const chronicle = await read($, lore)
  return {
    v: ORCA_SCENE_VERSION,
    session: await $.session.id(),
    root: await $.session.root(),
    orcaSession: (await $.env.get('ORCA_AGENT_SESSION_ID')) ?? null,
    on: now.persona && now.animacje,
    working: isWorking,
    activity: isWorking ? await read($, activity) : null,
    strikes: await read($, strikes),
    total: await read($, sessionStrikes),
    moods: await read($, moods),
    members: scene.members,
    held: scene.bubble,
    cues: scene.cues ?? [],
    waiting: (await read($, waiting)) > 0,
    still: await read($, still),
    red: await read($, red),
    blessed: chronicle.testFails + chronicle.buildFails > 0,
    backdrop: await mineValues($),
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

// Koniec sesji w pliku. Zapis, który czekał na zegar, już nie idzie: zdjąłby z pliku `ended` i panel Orca
// trzymałby się skończonej sesji.
async function closeOrca($: EngineInterface): Promise<void> {
  if (orcaFile === undefined || orcaFile === null) return
  orcaTimer?.cancel()
  orcaTimer = null
  await writeOrcaScene($, true).catch(error => debug($, 'most do Orca', error))
  orcaFile = null
}

function orcaSoon($: EngineInterface): void {
  if (orcaFile === null || orcaTimer !== null) return
  orcaTimer = $.clock.after(ORCA_SCENE_DEBOUNCE, async () => {
    orcaTimer = null
    await writeOrcaScene($).catch(error => debug($, 'most do Orca', error))
  })
}

// Kuźnia ma co pokazać: Claude robi swoje, kuje jeszcze kumpel w tle albo Krux odbiera od niego zwój
// i cieszy się z ostatniego wyniku.
async function isForgeBusy($: EngineInterface, isWorking: boolean): Promise<boolean> {
  const scene = await read($, crew)
  if (isWorking || scene.members.length > 0) return true
  const now = await $.clock.now()
  return cuesOf(scene).some(cue => cue.until > now)
}

type Site = { surface: string; viewport?: { isFullscreen?: boolean } }

// Czy Krux chodzi po rozmowie zamiast stać w kuźni: tryb `spacer` w spoczynku, tam, gdzie silnik daje
// pływające płótno (w terminalu tylko na pełnym ekranie). Przy robocie stoi w kuźni, bo tylko tam widać,
// co się robi. W bezruchu nie ma spaceru.
async function canStroll($: EngineInterface, e: Site, now: KruxModes, isWorking: boolean): Promise<boolean> {
  if (!now.spacer || !now.persona || !now.animacje || faulted.has('spacer.ts')) return false
  if (e.surface !== DESK_SURFACE && !(e.surface === GRID_SURFACE && e.viewport?.isFullscreen === true)) return false
  return !(await read($, still)) && !(await isForgeBusy($, isWorking))
}

// Nieruchomy Krux poza płótnem: logo nowej sesji i głowa w trybie `czat`.
function pixelRows(lines: readonly Run[][], Box: ClientElements['Box'], Text: ClientElements['Text']): RenderElement[] {
  return lines.map((runs, y) => Box({ key: `krux-${y}`, flexDirection: 'row', children: runs.map(run => Text({ ...(run.color === undefined ? {} : { color: run.color }), ...(run.backgroundColor === undefined ? {} : { backgroundColor: run.backgroundColor }), children: [run.text] })) }))
}

// Krux wygląda znad okna, w którym Claude pyta albo prosi o zgodę: pasa nad promptem silnik wtedy nie rysuje.
async function askingHead($: EngineInterface, e: { surface: string }, elements: Pick<ClientElements, 'Box' | 'Text'>): Promise<RenderElement[]> {
  const { persona, animacje } = await read($, modes)
  if (e.surface !== GRID_SURFACE || !persona || !animacje) return []
  const lines = (await isFine($)) ? octantRuns(headRows(ASKING_FACE).slice(0, 2 * CELL_H), FINE_COLORS) : runsOf(walkerRows(0, 'Krux').slice(0, 4), 1)
  return pixelRows(lines, elements.Box, elements.Text)
}

// Gdzie jest Krux i czy ma się ruszać. Meldunek o ruchu z systemu liczy się tylko, póki stoi płótno
// spaceru: bez niego nikt by go nie odwołał, a kuźnia sama pyta swoją powierzchnię.
async function strollOn($: EngineInterface, e: Site, now: KruxModes, isWorking: boolean): Promise<{ isStill: boolean; isOut: boolean }> {
  const strolls = await canStroll($, e, now, isWorking)
  const isCalm = strolls && calmSurfaces.has(e.surface)
  return { isStill: (await read($, still)) || isCalm, isOut: strolls && !isCalm }
}

// Meldunek kuźni, czy jest w niej Krux. Bez płótna (zwinięty pas, `kowal off`, ciasne okno, awaria) nie
// ma go tam na pewno. Gdy wyszedł, rozmowa rysuje się od nowa: z zegara, bo melduje też rysunek pasa.
function markForge($: EngineInterface, surface: string, now: KruxModes, data: unknown): void {
  const isIn = (data as { isKruxIn?: unknown } | null | undefined)?.isKruxIn === true
  if (isIn === inForge.has(surface)) return
  if (isIn) inForge.add(surface)
  else inForge.delete(surface)
  if (!isIn && now.spacer) $.clock.after(0, () => $.ui.invalidate('ui.render'))
}

// Szyb stanął albo zniknął: Krux na spacerze zmienia miejsce, więc rysują się oba płótna, a wiadomości
// Morry schodzą z pasa albo na niego wracają.
function markShaft($: EngineInterface, surface: string, isUp: boolean): void {
  if (isUp === shafts.has(surface) && isUp === lanes.has(surface)) return
  for (const marked of [shafts, lanes]) {
    if (isUp) marked.add(surface)
    else marked.delete(surface)
  }
  $.clock.after(0, () => $.ui.invalidate('ui.render'))
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await loadSession($)
    persona = stripFrontmatter(await $.fs.read(`${$.plugin.root}/voice/persona.md`).catch(() => ''))
    if (persona === '') $.ui.log('brak voice/persona.md: persona nie trafi do promptu')
    await warnAboutPlugin($)
    // Reload modułu kasuje zegar sceny; kumple z `$.state` biegną dalej.
    if ((await read($, crew)).members.length > 0) watchCrew($)
    try {
      await $.command.register({
        name: 'krux',
        description: 'Kuźnia Kruxa: persona, animacje, kowal, tło i kopalnia',
        argumentHint: '[on|off|animacje|kowal|spacer|tlo|dzwiek|czat|kopalnia|status]',
        immediate: true,
      })
    } catch (error) {
      $.ui.log(`nie zarejestrować /krux: ${String(error)}`)
    }
    $.clock.after(0, () => sweepStore($).catch(error => debug($, 'porządki w magazynie', error)))
    hostReset()
    orcaSoon($)
    return next(e)
  })

  // Most do Orca: zmiana atomu sceny zapisuje plik sceny (w sesji spoza Orca nic).
  on('state.set', { plugin: 'krux-mod', key: ['modes', 'working', 'activity', 'strikes', 'sessionStrikes', 'still', 'lore', 'red', 'mood', 'crew', 'waiting'] }, async ($, e, next) => {
    const result = await next(e)
    orcaSoon($)
    return result
  })

  // Koniec sesji: plik sceny dostaje `ended`, więc panel Orca ją pomija.
  on('session.end', async ($, e, next) => {
    await closeOrca($)
    return next(e)
  })

  // /clear, /resume i /branch zerują $.state, a session.start już nie wraca.
  on('classic.SessionStart', { source: ['clear', 'resume', 'fork'] }, async ($, e, next) => {
    // Nowe id sesji: dawny plik sceny się kończy, a nowy liczy od nowa, zanim `loadSession` ruszy atomy i zapis.
    await closeOrca($)
    hostReset()
    await loadSession($)
    orcaSoon($)
    return next(e)
  })

  on('prompt.compose', async ($, e, next) => {
    const composed = await next(e)
    if (persona === '' || !(await read($, modes)).persona) return composed
    return { sections: [...composed.sections, { id: 'krux-mod:persona', text: persona, scope: 'session' as const }] }
  })

  // Prompt idzie do modelu taki, jaki napisał Morra. Mod dokłada tylko jedną linię, gdy persona
  // właśnie się włączyła albo zgasła.
  on('prompt.submit', async ($, e, next) => {
    const phrase = fromPerson(e.origin) ? parsePhrase(e.text) : null
    const note = phrase ? (await setMode($, phrase)).note : pendingNote
    pendingNote = null
    return next(note === null ? e : { ...e, context: [...(e.context ?? []), note] })
  })

  on('session.compact', async ($, e, next) => {
    if (e.agentId !== undefined || !(await read($, modes)).persona) return next(e)
    return next({ ...e, instructions: [e.instructions, COMPACT_NOTE].filter(Boolean).join('\n\n') })
  })

  on('command.run', { command: 'krux' }, async ($, e) => {
    const command = parseCommand(e.args)
    switch (command.kind) {
      case 'status':
        return { text: statusLine(await read($, modes)) }
      case 'help':
        return { text: `Krux nie znać „${command.unknown}”.\n${HELP}` }
      case 'mine': {
        const opened = await $.ui.open({ id: MINE_PANE, title: 'Kopalnia', columns: MINE_COLUMNS })
        return opened.isPlaced ? {} : { text: 'Kopalnia czekać na szerszy terminal.' }
      }
      case 'toggle': {
        const { next, on: isOn, note } = await setMode($, command.toggle)
        // Ta notka idzie z komendą, więc starsza, z panelu, już kłamie.
        if (note !== null) pendingNote = null
        const text = `${userLine(command.toggle.mode, isOn)}\n${statusLine(next)}`
        return note ? { text, context: [note] } : { text }
      }
      case 'open': {
        const opened = await $.ui.open({ id: PANE, title: 'Kuźnia Kruxa', rows: PANE_ROWS, focus: true, closeOnEscape: true })
        return opened.isPlaced ? {} : { text: `${statusLine(await read($, modes))}\n${HELP}` }
      }
    }
  })

  // Subagent z głównej pętli wchodzi na scenę; kumpla bierze z typu, potem z opisu zadania.
  on('agent.spawn', async ($, e, next) => {
    const result = await next(e)
    if (e.parentAgentId !== undefined || result.agentId === undefined) return result
    await enter($, result.agentId, mateOfType(e.subagentType) ?? mateIn(e.description, e.prompt))
    return result
  })

  on('turn.start', async ($, e, next) => {
    if ('agentId' in e && e.agentId !== undefined) return next(e)
    plates.live = true
    plates.pending = true
    // Mina mówi o ostatniej robocie. Po całej turze bez zdarzeń nie barwi już odpowiedzi o czymś innym.
    if (!isEventful && (await read($, moods)).fade > 0) await update($, moods, () => CALM)
    isEventful = false
    turns += 1
    // Szyb, który przez całą turę się nie zameldował, zszedł z ekranu po cichu: pas wraca do wiadomości.
    for (const surface of lanes) if (!shafts.has(surface)) lanes.delete(surface)
    shafts.clear()
    underway.delete(undefined)
    await update($, working, () => true)
    await update($, strikes, () => 0)
    await update($, activity, () => null)
    await update($, waiting, () => 0)
    return next(e)
  })

  // Obserwacja strumienia nie zmienia ani kawałków, ani wyniku modelu. Jej błąd
  // gubi tylko scenę: strumień silnika zamyka wyłącznie przerwanie konsumenta.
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
            debug($, 'scena strumienia', error)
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
    const { agentId } = e
    let doing: KruxActivity | null
    if (agentId === undefined) {
      let seed = 0
      await update($, sessionStrikes, count => { seed = count; return count + 1 })
      await update($, strikes, count => count + 1)
      doing = await noteStep($, undefined, describeTool(tool, input, seed))
    } else {
      const mate = known.get(agentId)
      if (mate !== undefined && !(await read($, crew)).members.some(one => one.agentId === agentId)) await enter($, agentId, mate)
      doing = await noteStep($, agentId, describeTool(tool, input))
    }
    const awaits = agentId === undefined && workOf(tool, input) === 'agent'
    if (awaits) await update($, waiting, count => count + 1)
    const others = underway.get(agentId) ?? []
    if (doing !== null) {
      others.push(doing)
      underway.set(agentId, others)
    }
    let result: Awaited<ReturnType<typeof next>>
    try {
      result = await next(e)
    } finally {
      if (doing !== null) await stepDone($, agentId, others, doing)
      if (awaits) await update($, waiting, count => Math.max(0, count - 1))
    }
    if (result.deny === undefined) await afterTool($, agentId, tool, input, result.isError === true, typeof result.text === 'string' ? result.text : '', result.result, result.isReadOnly === true)
    return result
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId !== undefined) {
      await crewStep($, { kind: 'mate-done', agentId: e.agentId })
      $.clock.after(EVENT_HOLD_MS, () => void crewStep($, { kind: 'expire' }))
      return next(e)
    }
    await update($, working, () => false)
    await update($, activity, () => null)
    if (e.durationMs >= LONG_TURN_MS && (await read($, modes)).persona) {
      const text = `Krux skończyć po ${Math.floor(e.durationMs / 60_000)} min.`
      // Z zegara: powiadomienie puszcza hooki `Notification` człowieka, a koniec tury na nie nie czeka.
      $.clock.after(0, () => tellDone($, text, e.isAborted).catch(error => debug($, 'powiadomienie', error)))
    }
    return next(e)
  })

  // Płótno padło (moduł, rysunek albo kod po rysunku): od teraz w tym miejscu sam tekst. Silnik
  // po tym hooku rysuje miejsce od nowa, więc render zostawia `Client` poza drzewem.
  on('ui.fault', ($, e, next) => {
    faulted.add(e.module.replace(/^.*\//u, ''))
    $.ui.log(`płótno ${e.module} (${e.phase}): ${e.reason}`, { to: 'debug' })
    // Silnik odświeża tylko miejsce awarii, a Krux ze spaceru ma wrócić do kuźni w pasie.
    if (/(?:spacer|shaft)\.ts$/u.test(e.module)) $.ui.invalidate('ui.render')
    return next(e)
  })

  // Meldunki płócien. Kuźnia mówi, czy jest w niej Krux. Spacer mówi, czy system ogranicza ruch: wtedy
  // zostaje pusty, a Krux wraca do kuźni w pasie; samo płótno stoi dalej, bo tylko ono powie, że ruch
  // znów wolno.
  on('ui.message', async ($, e, next) => {
    const { surface } = e
    if (e.component === 'AbovePrompt' && e.element === 'forge') markForge($, surface, await read($, modes), e.data)
    if (e.component === 'Underlay' && e.module.endsWith('shaft.ts')) markShaft($, surface, true)
    if (e.component === 'BesidePrompt' && e.element === 'spacer') {
      const isReduced = (e.data as { isMotionReduced?: unknown } | null)?.isMotionReduced === true
      if (isReduced !== calmSurfaces.has(surface)) {
        if (isReduced) calmSurfaces.add(surface)
        else calmSurfaces.delete(surface)
        $.ui.invalidate('ui.render')
      }
    }
    return next(e)
  })

  // Słowo spinnera po orkowemu; to samo słowo przez całą turę.
  // Sam rysunek nad oknem: treść, odpowiedzi i zgoda należą do silnika.
  on('ui.render', { component: 'Ask' }, async ($, e, next) => {
    const theirs = await next(e)
    const { Box, Text } = $.ui.resolve(e)
    const head = await askingHead($, e, { Box, Text })
    return head.length === 0 ? theirs : Box({ key: 'asking', flexDirection: 'column', children: [...head, theirs] })
  })

  on('ui.render', { component: 'AskUserQuestion' }, async ($, e, next) => {
    const theirs = await next(e)
    const { Box, Text } = $.ui.resolve(e)
    const head = await askingHead($, e, { Box, Text })
    return head.length === 0 ? theirs : Box({ key: 'asking', flexDirection: 'column', children: [...head, theirs] })
  })

  on('ui.render', { component: 'Spinner' }, async ($, e, next) => {
    if (!(await read($, modes)).persona || e.props.message !== null) return next(e)
    return next({ ...e, props: { ...e.props, word: spinnerWord(e.props.mode, e.props.word, (await read($, activity))?.scene) } })
  })

  // Linia, która zamyka turę: samo słowo po orkowemu, czas i resztę pisze silnik. Linia o
  // czekaniu na agentów słowa nie ma, więc zostaje cała silnika.
  on('ui.render', { component: 'TurnDuration' }, async ($, e, next) => {
    if (e.props.waitingFor !== undefined || !(await read($, modes)).persona) return next(e)
    return next({ ...e, props: { ...e.props, word: turnWord(e.props.word) } })
  })

  // Podpowiedź w pustym polu nowej sesji: sam przykład, Enter i Tab go nie wysyłają.
  on('ui.render', { component: 'Placeholder' }, async ($, e, next) => {
    if (!(await modesNow($)).persona) return next(e)
    return next({ ...e, props: { ...e.props, text: placeholderLine(e.props.sessionId, e.props.file) } })
  })

  // Logo nowej sesji: Krux zamiast maskotki, obok te same dane, które pisze silnik.
  on('ui.render', { component: 'Welcome' }, async ($, e, next) => {
    if ((e.viewport?.columns ?? 0) < WELCOME_COLUMNS || !(await modesNow($)).persona) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    const { version, model, plan, cwd, agent } = e.props
    // Obie wersje mają trzy wiersze, tyle co tekst obok.
    const logo = e.surface === GRID_SURFACE && (await isFine($)) ? octantRuns(fineFrame(STAND, 'Krux', true)!.map(row => row.slice(0, FINE_ORC_W)), FINE_COLORS) : runsOf(walkerRows(0, 'Krux'), 1)
    // W wąskim oknie katalog traci środek, nie koniec: nazwa projektu zostaje.
    const dim = (wrap: 'truncate-end' | 'truncate-middle', parts: readonly (string | null)[]) => Text({ dimColor: true, wrap, children: [parts.filter(Boolean).join(' · ')] })
    return Box({
      flexDirection: 'row',
      columnGap: 2,
      children: [
        Box({ flexDirection: 'column', flexShrink: 0, children: pixelRows(logo, Box, Text) }),
        Box({
          flexDirection: 'column',
          children: [
            Box({ flexDirection: 'row', columnGap: 1, children: [Text({ bold: true, children: ['Claude Code'] }), Text({ dimColor: true, children: [`v${version}`] })] }),
            dim('truncate-end', [model, plan]),
            dim('truncate-middle', [agent === null ? null : `@${agent}`, cwd]),
          ],
        }),
      ],
    })
  })

  // Etykieta w stopce, obok tych, które rysuje Claude Code.
  on('ui.render', { component: 'SessionMode' }, async ($, e, next) => {
    if (!(await read($, modes)).persona) return next(e)
    return next({ ...e, props: { ...e.props, modes: [...e.props.modes, 'krux'] } })
  })

  // Tabliczki w transkrypcie: kto mówi. Sam rysunek, model ich nie czyta. Bez `absolute`: silnik trzyma
  // taki element na ekranie, więc przy odpowiedzi wyższej niż ekran tabliczka zjadała początek pierwszego
  // widocznego wiersza.
  // Każdy blok odpowiedzi stoi przy kresce w kolorze Kruxa (`quote`: krawędź z lewej), więc długa rozmowa
  // dzieli się na bloki. Pierwszy dostaje tabliczkę na pustym wierszu, który silnik stawia nad wiadomością.
  // W widoku ctrl+o tego wiersza nie ma, bo stoi tam godzina i model, a hook nie wie, który widok rysuje.
  // Dlatego odpowiedź silnika stoi nietknięta, a kreska, tabliczka i głowa wiszą obok, na szynie. Jej początek
  // odmierza `gauge`: odpowiedź na jeden znak ma nad sobą to samo co prawdziwa, a znak zasłania kreska.
  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    if (e.surface !== GRID_SURFACE) return next(e)
    const { persona, czat } = await read($, modes)
    if (!persona) return next(e)
    const gauge = await next({ ...e, props: { ...e.props, text: '▎', isFirstOfReply: false } })
    const theirs = await next(e)
    const { Box, Text } = $.ui.resolve(e)
    const opens = e.props.isFirstOfReply && claimPlate(e.requestId)
    // Tryb `czat` jest bez ramek, tabliczki i znaków z prawej: silnik nie kopiuje tylko tła i tego, co stoi
    // w wierszu na lewo od treści. Zwęża margines, nie `width`: szerokość nad treścią silnika odrzuca drzewo.
    const columns = e.viewport?.columns ?? 0
    const gap = czat ? chatGap(columns) : 0
    const hasRoom = czat && columns >= CHAT_HEAD_COLUMNS
    const isDrawnFine = hasRoom && (await isFine($))
    const indent = isDrawnFine ? CHAT_FINE_HEAD : CHAT_HEAD
    const head = hasRoom && opens ? indent : 0
    const hasPlate = opens && !czat
    // Ramka ma pusty wiersz także pod spodem: ten wystaje poza blok (margines `-1`).
    const rail = [Box({ key: 'rule', width: RULE, flexShrink: 0, marginBottom: -1, borderStyle: 'quote', borderColor: RULE_COLOR[await ruleAt($, e.requestId)] })]
    if (head > 0) {
      // Głowa stoi obok wierszy tekstu. Przy odpowiedzi na jeden wiersz głowa też ma jeden: drugi wiersz
      // głowy wystawałby pod tekst i trafiał do schowka.
      const text = e.props.text.trim()
      const room = columns - gap - indent - 6
      const isLine = !text.includes('\n') && terminalText(text, room + 1).columns <= room
      const rows = walkerRows(0, 'Krux')
      const lines = isDrawnFine ? octantRuns(isLine ? LINE_HEAD : headRows(CHAT_FACE).slice(0, 2 * CELL_H), FINE_COLORS) : runsOf(isLine ? rows.slice(1, 3) : rows.slice(0, 4), 1)
      rail.unshift(Box({ key: 'head', flexDirection: 'column', flexShrink: 0, width: indent, marginTop: 1, paddingLeft: isDrawnFine ? 0 : 1, children: pixelRows(lines, Box, Text) }))
    } else if (hasPlate) {
      // Po kresce, bo jej pusty wiersz zamalowałby tabliczkę.
      rail.push(Box({ key: 'nameplate', height: 1, width: PLATE, flexShrink: 0, marginLeft: -RULE, children: [Text({ bold: true, color: KRUX_COLOR, children: [NAMEPLATE.krux] })] }))
    }
    // Rysunek silnika, także miarka, chce całej szerokości, a obie nie zmieszczą się w wierszu. Kurczy się szyna,
    // do swojego `paddingRight`, i oddaje go ujemnym marginesem, więc odpowiedzi zostaje wszystko za kreską.
    const wide = hasPlate ? PLATE : head + RULE
    return Box({
      key: 'reply',
      flexDirection: 'row',
      marginLeft: hasRoom && !opens ? indent : 0,
      marginRight: gap,
      children: [
        Box({
          flexDirection: 'column',
          flexShrink: 1000,
          paddingRight: wide,
          marginRight: -wide,
          children: [
            Box({ flexDirection: 'column', marginLeft: head, marginRight: -wide, marginBottom: -2, children: [gauge] }),
            Box({ flexDirection: 'row', flexGrow: 1, marginRight: -wide, children: rail }),
          ],
        }),
        Box({ flexDirection: 'column', flexGrow: 1, flexShrink: 1, marginLeft: head + 1, marginRight: 1, children: [theirs] }),
      ],
    })
  })

  on('ui.render', { component: 'UserMessage' }, async ($, e, next) => {
    if (e.surface !== GRID_SURFACE || !fromPerson(e.props.origin) || !(await read($, modes)).persona) return next(e)
    const theirs = await next(e)
    const { Box, Text } = $.ui.resolve(e)
    const { czat, spacer, animacje } = await read($, modes)
    if (czat) {
      const columns = e.viewport?.columns ?? 0
      // Tekst zasłania szyb, a ta wiadomość stoi z prawej, więc zostawia mu jego pas. Poza pełnym ekranem szybu nie
      // ma, a jego płótna silnik już nie pyta, więc samo tego nie powie.
      const lane = spacer && animacje && lanes.has(e.surface) && e.viewport?.isFullscreen !== false ? shaftLane(columns) : 0
      return Box({ flexDirection: 'column', children: [Box({ key: 'bubble', alignSelf: 'flex-end', marginTop: 1, marginLeft: chatGap(columns), marginRight: lane, paddingX: 1, backgroundColor: 'userMessageBackground', children: [Box({ marginTop: -1, children: [theirs] })] })] })
    }
    const plate = Box({ key: 'nameplate', height: 1, marginBottom: -1, children: [Text({ bold: true, color: MORRA_COLOR, children: [NAMEPLATE.morra] })] })
    return Box({ flexDirection: 'column-reverse', children: [theirs, plate] })
  })

  // Pas nad promptem: podpis z lewej, za nim Krux i wysłani kumple, dymek nad
  // tym, kto ostatnio coś zrobił. Plan liczy `band.ts`; tu tylko stan i elementy.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const desk = e.surface === DESK_SURFACE
    const now = await read($, modes)
    const { isWorking } = e.props
    // Zwinięty pas: silnik dalej prosi o drzewo, ale nic z niego nie pokazuje.
    const isHidden = e.props.hasSurvey || e.props.isCollapsed === true || (e.surface !== GRID_SURFACE && !desk)
    const site = `band:${e.requestId}`
    // Pas bez płótna: Kruxa w kuźni nie ma, a płótno zaczyna potem od nowa, jak `Client` w terminalu. Inaczej
    // Krux, który po ankiecie był już na rozmowie, kończyłby jeszcze w kuźni przerwane wyjście. O ten sam
    // pas pyta też telefon z tą samą rozmową, więc płótna Desktopu nie rusza nikt poza Desktopem.
    const closeForge = () => {
      if (desk) dropDesk(site)
      markForge($, e.surface, now, null)
    }
    if (isHidden || !now.persona || !now.animacje || (!isWorking && !now.kowal)) {
      closeForge()
      return next(e)
    }
    const table = $.ui.resolve(e)
    const hasClient = 'Client' in table && !faulted.has('forge.ts')
    // Krux na spacerze: dwóch naraz nie ma, więc kuźnia stoi bez niego, a pas trzyma wysokość.
    const { isStill, isOut } = await strollOn($, e, now, isWorking)
    const scene = await read($, crew)
    const chronicle = await read($, lore)
    const plan = bandPlan({
      working: isWorking,
      activity: isWorking ? await read($, activity) : null,
      strikes: await read($, strikes),
      total: await read($, sessionStrikes),
      moods: await read($, moods),
      members: scene.members,
      held: scene.bubble,
      cues: scene.cues,
      waiting: (await read($, waiting)) > 0,
      away: isOut,
      still: isStill,
      // Desktop maluje piksele sam (`svgOf`), więc drobny rysunek ma zawsze.
      fine: desk || await isFine($),
      now: await $.clock.now(),
      columns: e.props.bodyColumns,
      rows: e.props.maxRows,
      hasClient: desk || hasClient,
      // Desktop daje pasowi mało kolumn: z podpisem obok pokój kurczył się do minimum, bez
      // paleniska i z uciętą sztolnią. Podpis idzie nad rysunek, a pokój bierze całą szerokość.
      captionAbove: desk && 'Svg' in table,
      red: await read($, red),
      // Po padłych zielone przywołuje Skarbnika.
      blessed: chronicle.testFails + chronicle.buildFails > 0,
    })
    const theirs = await next(e)
    const { Box, Text } = table
    // Kreska nad pasem oddziela go od odpowiedzi i zabiera jeden wiersz; Desktop oddziela go sam.
    const rule = plan.rule && !desk ? [Text({ dimColor: true, wrap: 'truncate-end', children: ['─'.repeat(Math.max(1, e.props.bodyColumns))] })] : []
    if (plan.stage === null || !(desk || hasClient)) {
      closeForge()
      const caption = [[plan.verb, plan.target].filter(Boolean).join(' '), plan.tally].filter(Boolean).join(' · ')
      return Box({ flexDirection: 'column', children: [...rule, Text({ dimColor: true, wrap: 'truncate-end', children: [`⚒ ${caption}`] }), theirs] })
    }
    const verb = Text({ bold: true, color: KRUX_COLOR, wrap: 'truncate-end', children: [plan.verb] })
    const targets = plan.targetRows.filter(Boolean).map(row => Text({ dimColor: true, wrap: 'truncate-middle', children: [row] }))
    const tally = plan.tally ? [Text({ dimColor: true, wrap: 'truncate-end', children: [plan.tally] })] : []
    // Podpis w jednym wierszu nad rysunkiem: ścieśnia się sam cel, czasownik i ukryci kumple stoją cali.
    const whole = (line: RenderElement) => Box({ flexShrink: 0, children: [line] })
    const captionRow = () => Box({ flexDirection: 'row', columnGap: CAPTION_GAP, ...(desk ? {} : { height: 1 }), children: [whole(verb), ...targets, ...tally.map(whole)] })
    if (desk && 'Svg' in table) {
      const art = table.Svg({ ...(await deskArt($, site, Forge, plan.stage.props, [plan.verb, plan.target].filter(Boolean).join(' '))) })
      markForge($, e.surface, now, desks.get(site)?.surface.posted)
      return Box({ flexDirection: 'column', children: [captionRow(), art, theirs] })
    }
    const forge = table.Client({ key: 'forge', module: './forge.ts', props: plan.stage.props, width: plan.stage.width, height: plan.stage.height })
    if (plan.above) return Box({ flexDirection: 'column', children: [...rule, captionRow(), forge, theirs] })
    const caption = Box({ flexDirection: 'column', width: CAPTION_COLUMNS, children: [verb, ...targets, ...tally] })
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
    if (!('Shader' in table) || await read($, still) || !(await read($, modes)).animacje) return art
    return table.Shader({ module: './kopalnia.ts', values: await mineValues($), children: [art] })
  })

  // Krux na spacerze po dole rozmowy: komórka bez szerokości obok pola wpisywania, a z niej płótno,
  // które pływa nad tekstem. Rozmiar pływania podaje silnik. Przy robocie nic nad rozmową nie wisi.
  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    const now = await read($, modes)
    const table = $.ui.resolve(e)
    const { floatColumns, floatRows, isWorking } = e.props
    if (!('Client' in table) || floatColumns < SPACER_MIN.columns || floatRows < SPACER_MIN.rows || !(await canStroll($, e, now, isWorking))) return next(e)
    const props: SpacerProps = { mood: (await read($, moods)).faces.Krux, outing: turns, blocks: e.surface === DESK_SURFACE, fine: e.surface === DESK_SURFACE || await isFine($), waits: inForge.has(e.surface) || shafts.has(e.surface) }
    const art = table.Client({ key: 'spacer', module: './spacer.ts', props, width: floatColumns, height: floatRows })
    return table.Box({ width: 0, height: 1, children: [table.Box({ position: 'absolute', anchor: 'above', right: 0, children: [art] })] })
  })

  // Warstwa pod terminalem: silnik pokazuje ją tylko na pełnym ekranie i tylko w pustych komórkach, więc
  // tekstu nie zasłania. Leży w niej kopalnia, ten sam tryb i te same liczby co tło Desktopu, a na niej
  // szyb: w trybach `spacer` i `czat` stoi w wolnym pasie obok odpowiedzi. `viewport` to szerokość
  // rozmowy, bez panelu obok.
  on('ui.render', { component: 'Underlay' }, async ($, e, next) => {
    const now = await read($, modes)
    const table = $.ui.resolve(e)
    if (!('Client' in table)) return next(e)
    const { isStill, isOut } = await strollOn($, e, now, e.props.isWorking)
    const foot = now.persona && now.animacje && (now.kowal || e.props.isWorking) ? FOOT_WITH_BAND : FOOT_BARE
    const height = Math.min(UNDERLAY_MAX_ROWS, e.props.rows - foot)
    const talk = e.viewport?.columns ?? e.props.columns
    const lane = shaftLane(talk)
    // Zawsze z miejscem na pas: przy `kowal off` pas staje i znika co turę, a pomosty mają stać.
    const tall = Math.min(UNDERLAY_MAX_ROWS, e.props.rows - FOOT_WITH_BAND)
    const hasShaft = now.persona && now.animacje && now.spacer && now.czat && lane >= SHAFT_MIN.columns && tall >= SHAFT_MIN.rows && !faulted.has('shaft.ts')
    if (!hasShaft) markShaft($, e.surface, false)
    const layers: RenderElement[] = []
    if (now.tlo && height >= 1 && !faulted.has('underlay.ts')) {
      const props = { ...(await mineValues($)), columns: e.props.columns, rows: e.props.rows, foot, light: await read($, light), still: isStill || !now.animacje }
      layers.push(table.Client({ key: 'underlay', module: './underlay.ts', props, width: Math.min(UNDERLAY_MAX_COLUMNS, e.props.columns), height }))
    }
    if (hasShaft) {
      const props: ShaftProps = { columns: lane, rows: tall, mood: (await read($, moods)).faces.Krux, light: await read($, light), octants: await isFine($), outing: turns, waits: !isOut || inForge.has(e.surface) || !shafts.has(e.surface) }
      const art = table.Client({ key: `shaft-${lane}x${tall}`, module: './shaft.ts', props, width: lane, height: tall })
      layers.push(table.Box({ position: 'absolute', top: e.props.rows - FOOT_WITH_BAND - tall, left: talk - lane, children: [art] }))
    }
    return layers.length === 0 ? next(e) : layers.length === 1 ? layers[0]! : table.Box({ children: layers })
  })

  // Kopalnia obok rozmowy: te same liczby co tło Desktopu. Terminal rysuje ją płótnem, Desktop
  // tym samym płótnem jako `Svg`, a bez żadnego z nich zostaje jedna linia.
  on('ui.render', { component: 'Pane', requestId: MINE_PANE }, async ($, e) => {
    const table = $.ui.resolve(e)
    const columns = Math.min(MINE_MAX_COLUMNS, e.props.bodyColumns)
    const rows = Math.min(MINE_MAX_ROWS, Math.max(0, e.props.scroll.bodyRows))
    const isStill = (await read($, still)) || !(await read($, modes)).animacje
    if (e.surface === GRID_SURFACE && 'Client' in table && !faulted.has('mine.ts') && columns >= ANNEX_MIN && rows >= ROOM_ROWS / 2) {
      return table.Client({ key: 'mine', module: './mine.ts', props: { ...(await mineValues($)), columns, rows, still: isStill }, width: columns, height: rows })
    }
    if (e.surface === DESK_SURFACE && 'Svg' in table) return table.Svg({ ...(await deskArt($, `mine:${e.requestId}`, Mine, { ...(await mineValues($)), ...MINE_DESK, still: isStill }, BACKDROP_ALT)) })
    return table.Text({ dimColor: true, wrap: 'truncate-end', children: ['Kopalnia potrzebować większego panelu.'] })
  })

  // Panel /krux: kuźnia, tryby pod klawiszami i horda.
  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const now = await read($, modes)
    const isStill = (await read($, still)) || !now.animacje
    const mood = (await read($, moods)).faces.Krux
    const isWorking = await read($, working)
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
          const { on: isOn, note } = await setMode($, { mode, on: 'flip' })
          // Drugie przełączenie przed następnym promptem wraca do tego, co model już wie.
          if (note !== null) pendingNote = pendingNote === null ? note : null
          $.ui.toast(userLine(mode, isOn))
        },
      })
    const plan = panePlan(e.props.bodyColumns, e.props.scroll.bodyRows)
    const scale = plan.scale === 2 ? 2 : 1
    // Ogień czuje robotę: pełny w turze, żar w spoczynku, dym, gdy Krux zły po smrodzie.
    const heat = mood === 'grumpy' ? 'smoke' : isWorking ? 'blaze' : 'ember'
    const smithy: ForgeProps = { variant: 'pane', scale, still: isStill, rest: false, slots: 1, heat, bubbleRows: false, orcs: [{ key: 'krux', face: 'Krux', scene: 'hammer', mood }], bubble: null }
    const art =
      e.surface === DESK_SURFACE && 'Svg' in table
        ? [table.Svg({ ...(await deskArt($, `pane:${e.requestId}`, Forge, { ...smithy, scale: 1 }, 'Krux kuć przy palenisku')) })]
        : e.surface === GRID_SURFACE && 'Client' in table && !faulted.has('forge.ts') && plan.scale > 0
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
            Box({
              flexDirection: plan.isPaired ? 'row' : 'column',
              ...(plan.isPaired ? { flexWrap: 'wrap' as const, columnGap: PAIR_GAP } : {}),
              children: MATES.map(mate => {
                const trade = Text({ dimColor: true, wrap: 'truncate-end', children: [ROSTER[mate].trade.padEnd(plan.motto === 'beside' ? TRADE_COLUMNS : 0)] })
                const motto = Text({ wrap: 'truncate-end', children: [MATE_VOICE[mate].motto] })
                return Box({
                  key: `orc-${mate}`,
                  flexDirection: 'row',
                  columnGap: 1,
                  ...(plan.isPaired ? { width: plan.cell } : {}),
                  children: [
                    Text({ color: PALETTE.g!, bold: true, children: [mate.padEnd(NAME_COLUMNS)] }),
                    ...(plan.motto === 'beside' ? [trade, motto] : plan.motto === 'below' ? [Box({ flexDirection: 'column', children: [trade, motto] })] : [trade]),
                  ],
                })
              }),
            }),
          ],
        }),
        Text({ dimColor: true, children: [PANE_HELP] }),
      ],
    })
  })
}
