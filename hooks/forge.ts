import type { ClientModule } from 'claude-code'

import type { KruxCue, KruxEvent, KruxMate, KruxMood, KruxSpeaker } from '../types'
import { CATCH_X, CHEER_FROM, CHEER_TO, CHORES, CUE_FRAMES, DUET_GAP, EMOTE_ROWS, FRAME_MS, GOSSIP_RETURN, MUGS, ORC_GAP, ORC_WIDTH, RISE_FRAMES, SILL_LIFT, SPEAKER_COLOR, TALKING_DUETS, TOAST_HELD, TOAST_RETURN, ANNEX_MIN, WALL_MIN, annexGrid, bandColumns, cartHome, cartPush, cartReach, behind, bubbleAt, canvasColumns, carried, catchStep, caughtScroll, cheerSide, cheers, choreSpot, depthSpot, duetFrames, emoteRows, dayPhase, doorX, dress, duetPose, episodeKit, errandEnd, errandLegs, errandPose, errandSwap, farMugs, farPose, floorHomes, floorStart, frameGrid, hasHearth, headX, hearthProp, kitAt, kitReach, nextEpisode, paint, paneHeat, quartersDoor, roomGrid, runsOf, sameStation, sliceRuns, slotX, stageGrid, stationX, tossFlight, tossFrames, tossGrid, tossScroll, trackArrive, trackBare, trackCold, trackDozing, trackDue, trackFace, trackGrid, trackKit, trackLooping, trackOff, trackOut, trackResume, trackStart, trackTo, withCatch, withCue, withEffort, withGaze, withNap, withRegard, withTalk } from './sprites'
import type { Chore, DuetKind, Emote, Episode, Face, Far, FloorOrc, Heat, Placed, RoomState, Run, StageScene, Track } from './sprites'
import { FINE_COLORS, SKULL_ROW, fineBubble, fineFloor, fineScene, skullCells } from './fine-scene'
import type { Sign, Standing } from './fine-scene'
import { gossipAt } from './gossip'
import { octantRuns } from './octant'
import { calmed, draw, walker } from './stage'
import type { Frame } from './stage'
import { MATES, ROSTER } from './roster'
import { graphemes } from './terminal-text'

// Moduł powierzchni: rysuje Kruxa, kumpli i dymek na wątku rysującym, z własnym
// zegarem klatek. Hooks module podaje tylko, kto stoi, w jakiej scenie i humorze;
// podłogi, marszów między stanowiskami, drogi po rekwizyty i do kwater pilnuje płótno.

export type ForgeOrc = { key: string; face: Face; scene: StageScene; mood: KruxMood; workAt?: number }

export type ForgeProps = {
  variant: 'band' | 'pane'
  scale: 1 | 2
  // Ograniczony ruch: nic się nie rusza, kumple wchodzą i znikają bez marszu.
  still: boolean
  // Spoczynek bez roboty na scenie: płótno zamiera, ale dopiero gdy nikt nie schodzi.
  rest: boolean
  // Ilu orków naraz mieści płótno; Krux zawsze w slocie 0.
  slots: number
  // Szerokość wspólnej podłogi w kolumnach; bez niej tyle, ile zajmują orkowie.
  floor?: number
  // Stan roboty na ścianie: czerwone testy szarzą kanarka; `blessed`: w sesji coś już padło,
  // więc zielone przywołuje Skarbnika.
  red?: boolean
  blessed?: boolean
  // Ogień paleniska w panelu `/krux`: pełny przy robocie, żar w spoczynku, dym po smrodzie.
  heat?: Heat
  // Kolumny chodnika kopalni za pokojem, na oknie szerszym niż pokój; tylko z pokojem.
  annex?: number
  // Trzy wiersze nad sceną na dymek, puste, gdy nikt nie mówi: wysokość stoi.
  bubbleRows: boolean
  // Terminal sam rysuje oktanty: pas w drobnych znakach.
  fine?: boolean
  orcs: ForgeOrc[]
  bubble: { key: string; text: string; speaker: KruxSpeaker } | null
  cues?: readonly KruxCue[]
  now?: number
}

// Wyprawa do ściany od klatki `at`: z kolumny `from` do `spot`, z powrotem od `back`. `took`
// odnosi (sprzęt sceny `of`), `brings` przynosi; `episode` rusza po powrocie, bez niego ork
// idzie dalej bez rekwizytu.
// `start`, `lead`: z drzwi kwater idzie do sprzętu wzdłuż ściany, `lead` klatek, i dopiero z nim schodzi.
// `lead`, `trail` bez `start`: droga w głąb i z powrotem dłuższa niż zwykle, bo sprzęt stoi daleko.
type Errand = { at: number; from: number; spot: number; back: number; took?: Frame; of?: StageScene; brings?: Frame; episode?: Episode; start?: number; lead?: number; trail?: number }

// Ork na płótnie: `slot` to miejsce w składzie, `home` kolumna na podłodze. Marsz
// to `from` → `home` od klatki `enter`; `pending` to scena, która ruszy po dojściu.
// `leftAt` to klatka, w której rusza do kwater (do niej odkłada robotę), a bez pokoju
// za prawą krawędź. Co i od kiedy gra, trzyma oś czynności `track`.
type Actor = {
  face: Face
  mood: KruxMood
  track: Track
  slot: number
  home: number
  enter: number
  from: number
  pending?: StageScene
  arrived: number
  // Scena, przy której ork naprawdę stał: z niej bierze ładunek na marsz.
  worked: StageScene
  errand?: Errand
  leftAt: number | null
  // Dokąd idzie po robocie (drzwi kwater albo sztolnia); głębia, z której rusza, gdy kończy jeszcze w drodze.
  door?: number
  sink?: number
  // Marsz z głębi: tyle głębi na starcie, 1 to drzwi.
  rise?: number
  // Rekwizyt został na ziemi, bo ork poszedł na scenkę.
  left?: { rows: Frame; x: number }
  // Gość z kwater niesie kufle: przynosi je na scenkę i z nimi wraca.
  mugs?: true
  // Wezwany razem z innymi czeka za drzwiami na swoją kolej: staje w progu dopiero od tej klatki.
  queued?: number
  handoff?: { at: number; flight: number }
  // Tempo marszu z chwili planu odejścia (kolumny na klatkę).
  pace?: number
  // `held`: zdarzenie przyszło w drodze albo w głębi; reakcja rusza dopiero na stanowisku.
  cue?: { id: string; kind: KruxEvent; at: number; held?: true }
  workAt?: number
  effortAt?: number
}

// Scenka: gość idzie do gospodarza, potem grają razem od klatki `at`. `at` null: gość w drodze.
// `meet`: gospodarz odkłada robotę i podchodzi tu, za swój rekwizyt; gość staje `DUET_GAP` dalej.
// `ground`: podłoga, na której zaczęły się odwiedziny; inna szerokość albo palenisko je kończy.
// `line`: która pogaducha gościa, wybrana, gdy wychodzi z kwater, żeby nie zmieniła się w pół zdania.
type Duet = { host: string; guest: string; kind: DuetKind; at: number | null; meet?: number; ground?: string; line?: number }

// Odwiedziny: `visit` to klucz kumpla, który wpadł z kwater do Kruxa; `visitDue` klatka, od której
// może wpaść następny; `visitor` ostatni gość, a `visited` ostatnia zabawa, żeby ten sam nie wpadał
// dwa razy z rzędu i nie z tym samym.
// `ground`: podłoga z ostatniego zapisu; gdy się zmieni, odchodzący dostają nowe drzwi.
// Obchód: `stroll` to kumpel z kwater, który idzie wzdłuż ściany coś zrobić; `strollDue` klatka, od
// której może wyjść następny; `stroller` ostatni, żeby ten sam nie chodził dwa razy z rzędu.
// `wakes`: płótno stoi w spoczynku pokoju, więc zegar budzi je co jakiś czas do życia hordy.
type ForgeState = { frame: number; actors: Record<string, Actor>; idle: boolean; ground?: string; reduced?: boolean; snoozing?: boolean; said?: { id: string; at: number }; laidAt?: number; duet?: Duet; duetAt?: number; visit?: string; visitDue?: number; visitor?: KruxMate; visited?: DuetKind; stroll?: Stroll; strollDue?: number; stroller?: KruxMate; wakes?: boolean }

// Obchód od klatki `at`: z drzwi `door` do miejsca `spot` przy ścianie i z powrotem. `peek`: po
// drodze schodzi w pół głębi za plecy orka `key` i zagaduje go. `back`: wezwany do roboty albo
// spłoszony zawraca do drzwi z miejsca, w którym stoi. `ground`: podłoga, na której wyszedł.
// `deep`: głębia w miejscu obchodu; bez niej ściana. Do wózka w chodniku ork schodzi prawie na spąg.
type Stroll = { face: KruxMate; at: number; door: number; spot: number; chore: Chore; deep?: number; peek?: { key: string; x: number; off: number }; ground: string; back?: { at: number; x: number; depth: number } }

// Wiersz pikseli pokoju, od którego zaczyna się podłoga z orkami: nad nim ściana.
const H_FLOOR = 6

// Kolumny na klatkę w marszu: szybciej na szerokiej podłodze, ale najwyżej 4, żeby kolejne
// sylwetki (6 pikseli) na siebie zachodziły i ork szedł, zamiast przeskakiwać własną szerokość.
const WALK_SPEED = 3
const WALK_FRAMES = 20
const WALK_MAX = 4

function walkSpeed(stage: number): number {
  return Math.min(WALK_MAX, Math.max(WALK_SPEED, Math.ceil(stage / WALK_FRAMES)))
}

// Droga między ścianą a podłogą trwa co najmniej tyle klatek, nawet gdy drzwi stoją tuż za orkiem.
const DEPTH_FRAMES = 8

function depthSpan(from: number, to: number, speed: number): number {
  return Math.max(DEPTH_FRAMES, Math.ceil(Math.abs(to - from) / speed))
}

// Po dojściu ork robi swoje co najmniej 3 s: szybkie Read, Bash, Read nie mogą gonić go po podłodze.
const STAY_FRAMES = 20

// Scenka najwyżej co 12 s i dopiero, gdy obaj 6 s stoją przy swojej robocie.
const DUET_EVERY = 80
const DUET_SETTLED = 40

// Odwiedziny liczą się w klatkach zegara, czyli w czasie, w którym płótno żyje: pierwsze po 30 s,
// potem co 90–180 s. Gość wpada tylko do Kruxa, który sam stoi przy robocie albo przy ogniu.
const VISIT = 'visit:'
const VISIT_FIRST = 200
const VISIT_EVERY = 600
const VISIT_SPREAD = 600

// Obchód: pierwszy po 13 s życia płótna, potem co 36–72 s. Włóczęga idzie 2 kolumny na klatkę,
// bo mała sylwetka przy ścianie nie może przelatywać pokoju.
const STROLL_FIRST = 90
const STROLL_EVERY = 240
const STROLL_SPREAD = 240
const STROLL_PACE = 2
const PEEK_FRAMES = 20
const CHORE_FRAMES = 18
// Zagaduje z pół głębi pokoju, o tyle kolumn na lewo od orka: zza jego ramienia, nie zza rekwizytu.
const PEEK_DEPTH = 0.5
const PEEK_BACK = 5
// Gdy za lewym ramieniem stoi palenisko, zagaduje z prawej, o szerokość stanowiska dalej: zza
// rekwizytu, gdzie widać go całego.
const PEEK_FRONT = ORC_WIDTH
// Znak włóczęgi i odpowiedź zagadniętego: klatki zagadywania od–do.
const PEEK_SAYS = [2, 11] as const
const PEEK_REPLY = [10, 19] as const
// Przy wózku ork stoi prawie na spągu chodnika: duża sylwetka, stopy przy torach.
const CART_DEPTH = 0.15
const CART_GRIP = 5
// Znak przy kanarku: klatki obchodu od–do.
const CANARY_SAYS = [3, 15] as const

// Spoczynek pokoju: zegar stoi, ale co jakiś czas budzi płótno, żeby ktoś wpadł albo przeszedł
// obchód. Pierwszy raz po 7 s ciszy, potem co 18–42 s; liczone w tyknięciach zegara.
const REST_FIRST = 50
const REST_EVERY = 120
const REST_SPREAD = 160

// Widz wodzi wzrokiem za orkiem, który przechodzi obok, najdalej z tylu kolumn.
const PASS_REACH = 18
// Tyle klatek po wyjściu z drzwi nowy ork ściąga spojrzenia.
const NEWCOMER_FRAMES = 8

type Stride = { x: number; depth: number; phase: 'sill' | 'walk' | 'peek' | 'chore'; t: number }

function strollSpan(from: number, to: number): number {
  return Math.max(6, Math.ceil(Math.abs(to - from) / STROLL_PACE))
}

// Gdzie włóczęga jest w tej klatce; `null`, gdy wszedł z powrotem do kwater.
function strollAt(stroll: Stroll, frame: number): Stride | null {
  if (stroll.back !== undefined) {
    const { at, x, depth } = stroll.back
    const t = (frame - at) / strollSpan(x, stroll.door)
    return t > 1 ? null : { x: Math.round(x + (stroll.door - x) * t), depth: depth + (1 - depth) * t, phase: 'walk', t: frame - at }
  }
  let t = frame - stroll.at
  if (t < RISE_FRAMES) return { x: stroll.door, depth: 1, phase: 'sill', t }
  t -= RISE_FRAMES
  const stops = [
    ...(stroll.peek === undefined ? [] : [{ x: stroll.peek.x, depth: PEEK_DEPTH, hold: PEEK_FRAMES, phase: 'peek' as const }]),
    { x: stroll.spot, depth: stroll.deep ?? 1, hold: CHORE_FRAMES, phase: 'chore' as const },
    { x: stroll.door, depth: 1, hold: 0, phase: 'walk' as const },
  ]
  let from = { x: stroll.door, depth: 1 }
  for (const stop of stops) {
    const span = strollSpan(from.x, stop.x)
    if (t < span) return { x: Math.round(from.x + (stop.x - from.x) * t / span), depth: from.depth + (stop.depth - from.depth) * t / span, phase: 'walk', t }
    t -= span
    if (t < stop.hold) return { x: stop.x, depth: stop.depth, phase: stop.phase, t }
    t -= stop.hold
    from = stop
  }
  // Ostatni krok staje w samych drzwiach, więc otwierają się przed nim; klatkę później znika.
  return t === 0 ? { x: stroll.door, depth: 1, phase: 'walk', t } : null
}

// Czym włóczęga zagaduje i co słyszy: zły ork odburkuje, dumny się cieszy, spokojny odpowiada.
const PEEK_SIGNS: readonly Emote[] = ['ask', 'talk', 'bang']
const CALM_REPLIES: readonly Emote[] = ['talk', 'bang', 'note']

function replySign(mood: KruxMood, seed: number): Emote {
  return mood === 'grumpy' ? 'huff' : mood === 'proud' ? 'heart' : CALM_REPLIES[seed % CALM_REPLIES.length]!
}

function hashOf(frame: number, salt: number): number {
  return (Math.imul(frame + 1, 2654435761) ^ Math.imul(salt + 7, 40503)) >>> 0
}

// Los do wyboru z krótkiej listy: `hashOf` domieszany, bo jego bity idą równo z numerem klatki
// i terminy co kilkaset klatek wybierałyby z listy czterech rzeczy wciąż tę samą.
function roll(frame: number, salt: number): number {
  let n = hashOf(frame, salt)
  n = Math.imul(n ^ (n >>> 15), 2246822519) >>> 0
  n = Math.imul(n ^ (n >>> 13), 3266489917) >>> 0
  return (n ^ (n >>> 16)) >>> 0
}

// Kto wpada: los z klatki, nigdy ten sam dwa razy z rzędu.
function visitorOf(frame: number, last: KruxMate | undefined, out?: KruxMate): KruxMate {
  const pool = MATES.filter(mate => mate !== last && mate !== out)
  return pool[hashOf(frame, 1) % pool.length]!
}

// Gość przychodzi z kuflami albo przybija piątkę, a do Kruxa przy ogniu czasem z opowieścią. Nic nie
// pojawia się w dłoniach samo: kufle gość przynosi z kwater, do piątki i opowieści rekwizytu nie trzeba.
// W spoczynku gość przysiada przy ogniu na posiady, na pogaduchy przy kuflu, z opowieścią albo z kośćmi;
// do Kruxa przy robocie wpada zagadać, co kuje. Pogaduchy, jedyna zabawa ze słowami, wypadają mniej
// więcej co czwarte odwiedziny.
// Po zielonych gość przybija piątkę; w spoczynku duma Kruxa trwa do następnej roboty, więc po piątce
// przychodzi czas na resztę. Do złego Kruxa nikt nie przychodzi się bawić: kufel bez słowa albo pytanie.
const FIRESIDE_VISITS: readonly DuetKind[] = ['chat', 'gossip', 'chat', 'tale', 'gossip', 'dice', 'highfive']
const WORK_VISITS: readonly DuetKind[] = ['peek', 'toast', 'highfive', 'peek', 'dice', 'toast']
const GRIM_VISITS: readonly DuetKind[] = ['toast', 'peek']

function visitKind(krux: Actor, rest: boolean, seed: number, last?: DuetKind): DuetKind {
  if (krux.mood === 'proud' && !(rest && last === 'highfive')) return 'highfive'
  const pool = (krux.mood === 'grumpy' ? GRIM_VISITS : rest ? FIRESIDE_VISITS : WORK_VISITS).filter(kind => kind !== last)
  return pool[roll(seed, 2) % pool.length]!
}

// Od tej klatki scenki Krux oddaje gościowi kufel.
const MUG_RETURN: Partial<Record<DuetKind, number>> = { toast: TOAST_RETURN, gossip: GOSSIP_RETURN }

// Dymek pogaduch: kto mówi, co i od której klatki. Wszystko ze scenki, bez zapisu stanu; poza
// zdaniami `null`.
function gossipOf(duet: Duet | undefined, guest: KruxMate | undefined, frame: number): { bubble: NonNullable<ForgeProps['bubble']>; at: number } | null {
  if (duet?.kind !== 'gossip' || duet.at === null || guest === undefined) return null
  const saying = gossipAt(guest, duet.line ?? 0, frame - duet.at)
  if (saying === null) return null
  const [key, speaker] = saying.who === 'host' ? [duet.host, 'Krux' as const] : [duet.guest, guest]
  return { bubble: { key, text: saying.text, speaker }, at: frame - saying.t }
}

// Para ze sporu walczy, kłóci się albo dyskutuje, po zielonych przybija piątkę. Przy stole (czytanie,
// plan, dumanie, pisanie, pytanie) orkowie naradzają się nad mapą albo dyskutują; reszta podaje
// sobie sprzęt, szermuje, opowiada, dyskutuje albo pokazuje sztabkę.
const RIVAL_DUETS: readonly DuetKind[] = ['fence', 'argue', 'debate']
const DESK_DUETS: readonly DuetKind[] = ['council', 'debate', 'council', 'tale', 'peek']
const FLOOR_DUETS: readonly DuetKind[] = ['fence', 'pass', 'tale', 'debate', 'show', 'dice', 'peek']
// Po smrodzie nikt nie gra w kości: zły ork kłóci się, dyskutuje albo dopytuje, co poszło nie tak.
const GRIM_DUETS: readonly DuetKind[] = ['argue', 'debate', 'peek']

function duetKind(host: Actor, guest: Actor, seed: number): DuetKind {
  if (host.mood === 'proud' || guest.mood === 'proud') return 'highfive'
  const rivals = host.face !== 'Krux' && host.face !== null && ROSTER[host.face].spar === guest.face
  const desk = [host, guest].some(actor => sameStation(actor.worked, 'read'))
  const grim = host.mood === 'grumpy' || guest.mood === 'grumpy'
  const pool = rivals ? RIVAL_DUETS : grim ? GRIM_DUETS : desk ? DESK_DUETS : FLOOR_DUETS
  return pool[seed % pool.length]!
}

// Scenki, w których orkowie gadają znakami nad głową.
const SIGN_DUETS: ReadonlySet<DuetKind> = new Set<DuetKind>(['chat', 'dice', 'peek'])

// Słuchacz zerka na mówcę klatkę po nowej linii i patrzy 1,5 s, ale tylko przy co drugiej linii
// (los z linii i klucza widza): orkowie mają swoją robotę i nie gapią się na każde słowo.
const LISTEN_DELAY = 1
const LISTEN_FRAMES = 10

function listens(line: string, key: string): boolean {
  let hash = 7
  for (const char of `${line}\u0000${key}`) hash = (Math.imul(hash, 31) + char.codePointAt(0)!) >>> 0
  return (hash >>> 3) % 2 === 0
}

// Mówca rusza szczęką, póki dymek odsłania tekst; `talks` liczy klatki od początku linii.
function withTalking(rows: string[], talks: number | undefined): string[] {
  return talks === undefined ? rows : withTalk(rows, talks)
}

// Kumpel dalej niż tyle kolumn od Kruxa podchodzi ze zwojem, zamiast rzucać przez cały pas.
const TOSS_REACH = 2 * (ORC_WIDTH + ORC_GAP)
// Gdzie staje kumpel, który podszedł: na prawo od dłoni Kruxa.
const HANDOFF_GAP = 12

// Gdzie stoi ork w danej klatce; `null`, gdy już wszedł do kwater albo zszedł za prawą krawędź.
function placeOf(actor: Actor, frame: number, stage: number): { x: number; walking: boolean; depth: number } | null {
  const { home, from } = actor
  // Odchodzący idzie tempem z planu (`pace`): plan i rysunek liczą tę samą drogę, choć podłoga się zmieni.
  const speed = actor.pace ?? walkSpeed(stage)
  if (actor.leftAt !== null && frame >= actor.leftAt) {
    if (actor.door === undefined) {
      const x = home + speed * (frame - actor.leftAt)
      return x >= stage ? null : { x, walking: true, depth: 0 }
    }
    // Ostatni krok staje w samych drzwiach (`t` = 1), więc otwierają się przed nim; klatkę później znika.
    const t = (frame - actor.leftAt) / depthSpan(home, actor.door, speed)
    const sink = actor.sink ?? 0
    return t > 1 ? null : { x: Math.round(home + (actor.door - home) * t), walking: true, depth: sink + (1 - sink) * t }
  }
  if (actor.rise !== undefined) {
    const t = Math.min(1, Math.max(0, frame - actor.enter) / depthSpan(from, home, speed))
    return { x: Math.round(from + (home - from) * t), walking: frame >= actor.enter && t < 1, depth: actor.rise * (1 - t) }
  }
  const gone = speed * Math.max(0, frame - actor.enter)
  const x = from < home ? Math.min(home, from + gone) : Math.max(home, from - gone)
  return { x, walking: frame >= actor.enter && x !== home, depth: 0 }
}

// Slot zwalnia się, gdy ork rusza w marsz; póki schodzi do stójki, stoi w nim dalej.
function freeSlot(actors: Record<string, Actor>, slots: number, frame: number): number | null {
  const taken = new Set(Object.values(actors).filter(actor => actor.leftAt === null || frame < actor.leftAt).map(actor => actor.slot))
  for (let slot = 1; slot < slots; slot += 1) if (!taken.has(slot)) return slot
  return null
}

// Oddanie zwoju od klatki `at`: blisko Kruxa rzut, dalej kumpel najpierw podchodzi.
// Lot zależy od odległości od dłoni Kruxa, marsz do kwater rusza po nim. Kumpel, który
// już idzie po rekwizyt zostawiony przy scence (`walks`), rzuca stamtąd, bez drugiego marszu.
function tossFrom(actor: Actor, at: number, kruxX: number, stage: number, walks = false): Pick<Actor, 'handoff' | 'leftAt'> & Partial<Pick<Actor, 'home' | 'from' | 'enter' | 'pace'>> {
  if (walks) {
    const flight = tossFlight(actor.home - kruxX)
    return { handoff: { at, flight }, leftAt: at + tossFrames(flight) }
  }
  const gap = actor.home - kruxX
  const near = gap >= HANDOFF_GAP && gap <= TOSS_REACH
  const home = near ? actor.home : kruxX + HANDOFF_GAP
  const pace = actor.pace ?? walkSpeed(stage)
  const walk = Math.ceil(Math.abs(actor.home - home) / pace)
  const flight = tossFlight(home - kruxX)
  return { home, from: actor.home, enter: at, handoff: { at: at + walk, flight }, leftAt: at + walk + tossFrames(flight), pace }
}

// Ork przerwał wyprawę, bo skończył robotę: nowego rekwizytu już nie bierze. Gdy niósł go
// w drodze powrotnej, zawraca z tej samej głębi i odnosi.
function recall(errand: Errand, frame: number): Errand {
  const t = frame - errand.at
  const { brings, episode, ...kept } = errand
  if (t < errandSwap(errand) || brings === undefined) return { ...kept, back: errand.spot }
  // Z tej samej głębi: droga do `back` i z powrotem trwa tyle, ile powrót, z którego zawraca.
  const legs = errand.trail === undefined ? {} : { lead: errand.trail, trail: errand.trail }
  return { at: frame - Math.max(0, errandEnd(errand) - t), from: errand.from, spot: errand.back, back: errand.back, took: brings, ...legs, ...(episode === undefined ? {} : { of: episode.scene }) }
}

// Ork kończy: odkłada robotę, odnosi rekwizyt, potem idzie do kwater; w bezruchu znika od razu.
// Bez pokoju schodzi w prawo. Kończy tam, gdzie akurat stoi, więc marsz nie skacze do starego domu.
function depart(actor: Actor, frame: number, still: boolean, handoff: boolean, stage: number, kruxX: number, hearth: boolean, room: boolean): Actor | null {
  // Kto jeszcze czeka za drzwiami, z nich nie wychodzi: nikt go nie widział.
  if (still || waiting(actor, frame)) return null
  // Zwój oddaje się na nogach: kumpel w drodze z kwater najpierw dochodzi, potem rzuca.
  if (handoff && actor.rise !== undefined) {
    // Z drzwi szedł wzdłuż ściany po sprzęt: dochodzi, zawraca z pustymi rękami i rzuca z podłogi.
    const { pending: _cut, ...walking } = actor
    const pace = walkSpeed(stage)
    const errand = actor.errand === undefined ? undefined : recall(actor.errand, frame)
    const at = errand === undefined ? actor.enter + depthSpan(actor.from, actor.home, pace) : errand.at + errandEnd(errand)
    const stopped: Actor = { ...walking, pace, ...(errand === undefined ? {} : { errand }), ...(room ? { door: doorX(actor.face, stage, hearth) } : {}) }
    return { ...stopped, ...tossFrom(stopped, at, kruxX, stage, true) }
  }
  // Jeszcze idzie z drzwi wzdłuż ściany: zawraca tą samą głębią do drzwi, bez sprzętu.
  const along = actor.errand?.start !== undefined && frame - actor.errand.at < (actor.errand.lead ?? 0) ? actor.errand : undefined
  if (room && along !== undefined) {
    const { pending: _cut, rise: _up, errand: _gone, ...rest } = actor
    const x = Math.round(along.start! + (along.spot - along.start!) * Math.max(0, frame - along.at) / along.lead!)
    return { ...rest, track: trackOff(actor.track, frame, room), home: x, from: x, pace: walkSpeed(stage), door: doorX(actor.face, stage, hearth), sink: 1, leftAt: frame }
  }
  // Z wyprawy ork wraca tam, skąd na nią wyszedł; idący z drzwi stoi już tam w rysunku, nie w marszu.
  const place = actor.errand !== undefined ? { x: actor.errand.from, depth: 0 } : placeOf(actor, frame, stage)
  const x = place?.x ?? actor.home
  const track = trackOff(actor.track, frame, room)
  const { pending: _cut, rise: _up, errand: _gone, ...rest } = actor
  const pace = walkSpeed(stage)
  const stopped: Actor = { ...rest, track, home: x, from: x, pace, ...(room ? { door: doorX(actor.face, stage, hearth) } : {}), ...(place !== null && place.depth > 0 ? { sink: place.depth } : {}) }
  // Z pustymi rękami i bez zejścia nie ma na co czekać: `since` to już nieaktualny plan marszu.
  let at = track.stops === 'bare' && track.leaving === null ? frame : Math.max(frame, track.since)
  if (actor.errand !== undefined) {
    // Ork w głębi najpierw wraca z wyprawy: skok z małej pozy byłby widać.
    const errand = recall(actor.errand, frame)
    stopped.errand = errand
    at = Math.max(at, errand.at + errandEnd(errand))
  } else if (room) {
    const kit = actor.left?.rows ?? trackKit(track)
    // Ze scenki przy Kruxie zwój leci od razu, z miejsca: dopiero potem ork wraca po swój rekwizyt.
    // Inaczej odchodziłby od odbiorcy z przesyłką i rzucał ją przez cały pokój.
    const gap = x - kruxX
    if (handoff && actor.left !== undefined && gap >= HANDOFF_GAP && gap <= TOSS_REACH) {
      const flight = tossFlight(gap)
      stopped.handoff = { at, flight }
      at += tossFrames(flight)
    }
    if (kit !== undefined) {
      // Rekwizyt został na ziemi przy scence: najpierw do niego, potem z nim na ścianę.
      const home = actor.left?.x ?? x
      const spot = depthSpot(track.scene, stage, hearth)
      const walk = Math.ceil(Math.abs(home - x) / pace)
      stopped.home = home
      stopped.enter = at
      stopped.errand = { at: at + walk, from: home, spot, back: spot, took: kit, of: track.scene, ...errandLegs(home, spot, spot, pace) }
      at += walk + errandEnd(stopped.errand)
    }
  }
  return { ...stopped, leftAt: at, ...(handoff && stopped.handoff === undefined ? tossFrom(stopped, at, kruxX, stage, actor.left !== undefined) : {}) }
}

// Zdarzenie wstrzymane w drodze rusza w klatce, w której ork staje na stanowisku: w marszu
// i w głębi reakcji nie widać, więc bez tego przepadała, zanim ork doszedł.
function released(actor: Actor, frame: number): Pick<Actor, 'cue'> {
  return actor.cue?.held === true ? { cue: { id: actor.cue.id, kind: actor.cue.kind, at: frame } } : {}
}

// Odchodzący do tych samych drzwi nie idą jedną zlepioną sylwetką i nie mijają się w progu:
// późniejszy postoi, aż poprzedni odejdzie o szerokość orka w marszu (`APART`), najdłużej
// `APART_MAX` klatek. Włóczęgę na obchodzie przepuszcza tak samo, ale tylko w tej samej głębi:
// ork na podłodze przechodzi przed tym przy ścianie.
const APART = 7
const APART_MAX = 40
const APART_DEEP = 0.35

// Droga kogoś, kto już idzie: gdzie jest w klatce `f`; `null`, gdy go nie ma. `deep`: liczy się tylko w tej samej głębi.
type Path = { at: (f: number) => { x: number; depth: number } | null; deep?: true }

function glued(actor: Actor, ahead: readonly Path[], stage: number): boolean {
  for (let f = actor.leftAt!; f < actor.leftAt! + 240; f += 1) {
    const at = placeOf(actor, f, stage)
    if (at === null) return false
    for (const other of ahead) {
      const there = other.at(f)
      if (there !== null && Math.abs(at.x - there.x) < APART && (other.deep === undefined || Math.abs(at.depth - there.depth) < APART_DEEP)) return true
    }
  }
  return false
}

function apart(actor: Actor, others: readonly Actor[], stroll: Stroll | undefined, stage: number): Actor {
  if (actor.leftAt === null) return actor
  const ahead: Path[] = others.filter(other => other !== actor && other.leftAt !== null && other.door === actor.door).map(other => ({ at: f => (f >= other.leftAt! ? placeOf(other, f, stage) : null) }))
  if (stroll !== undefined && actor.door !== undefined) ahead.push({ at: f => strollAt(stroll, f), deep: true })
  if (ahead.length === 0) return actor
  for (let delay = 0; delay <= APART_MAX; delay += 1) {
    const later = { ...actor, leftAt: actor.leftAt + delay }
    if (!glued(later, ahead, stage)) return later
  }
  return actor
}

// Kumpel w kolejce za drzwiami: jeszcze go nie widać, w progu stoi ten przed nim.
function waiting(actor: Actor, frame: number): boolean {
  return actor.queued !== undefined && actor.rise !== undefined && actor.leftAt === null && frame < actor.queued
}

// Wezwany z kwater albo z nory stoi w otworze na progu, potem schodzi w pokój piksel na klatkę.
function sillLift(actor: Actor, frame: number): number {
  return actor.rise === 1 && actor.leftAt === null ? Math.max(0, Math.min(SILL_LIFT, actor.enter + SILL_LIFT - 1 - frame)) : 0
}

// Krok chwytu Kruxa, gdy któryś kumpel właśnie rzuca mu zwój; `null`, gdy nikt.
function catchOf(actors: Record<string, Actor>, frame: number): number | null {
  for (const actor of Object.values(actors)) {
    const step = actor.handoff === undefined ? null : catchStep(frame - actor.handoff.at, actor.handoff.flight)
    if (step !== null) return step
  }
  return null
}

// Wyprawa po dojściu: odnosi rekwizyt spod nóg i bierze następny; `null`, gdy nic nie trzeba nosić.
// Inne stanowisko to dwa kursy: tu tylko odnosi, po nowy sprzęt pójdzie na miejscu.
function errandOf(actor: Actor, scene: StageScene, key: string, frame: number, stage: number, hearth: boolean): Errand | null {
  const episode = nextEpisode(actor.track, scene, key, frame)
  const took = actor.left?.rows ?? trackKit(actor.track)
  const kit = episodeKit(episode, actor.face)
  if (took === undefined && kit === undefined) return null
  const stays = took === undefined || sameStation(actor.track.scene, scene)
  const spot = depthSpot(took === undefined ? scene : actor.track.scene, stage, hearth)
  const back = stays ? depthSpot(scene, stage, hearth) : spot
  return { at: frame, from: actor.home, spot, back, ...errandLegs(actor.home, spot, back, walkSpeed(stage)), ...(took === undefined ? {} : { took, of: actor.track.scene }), ...(stays ? { episode, ...(kit === undefined ? {} : { brings: kit }) } : {}) }
}

const Forge: ClientModule<ForgeProps, ForgeState> = (given, surface) => {
  const props = calmed(given, surface)
  const first = surface.state === undefined
  const state = surface.state ?? { frame: 0, actors: {}, idle: props.still || props.rest }
  const frame = state.frame
  const slots = props.variant === 'pane' ? 1 : Math.max(1, props.slots)
  const stage = Math.max(bandColumns(slots), props.variant === 'band' ? (props.floor ?? 0) : 0)
  // W bezruchu orkowie stoją w slotach od lewej krawędzi, więc palenisko nie ma gdzie stanąć.
  const hearth = props.variant === 'band' && !props.still && hasHearth(stage, slots)
  // Pokój stoi tam, gdzie pas ma wiersze na dymek: dymek kładzie się na ścianie. `bandPlan` daje
  // je tylko płótnu, które mieści dymek (`canvasColumns`), a takie nie jest węższe od `WALL_MIN`;
  // węższa podłoga z dymkiem (props spoza planu) zostaje płaska, bo meble weszłyby na siebie.
  const room = props.variant === 'band' && props.bubbleRows && stage >= WALL_MIN
  // Druga izba: chodnik za sztolnią dokleja się z prawej, orkowie i dymek zostają w pokoju.
  const annex = room ? Math.max(0, props.annex ?? 0) : 0
  const width = Math.max(canvasColumns(slots, true), stage)
  // Tam, gdzie jest pokój, sprzęt chodzi przez ściany i drzwi, a nie przez płótno.
  const fetching = room && !props.still
  // Podłoga, od której zależą stanowiska: szerokość i palenisko.
  const ground = `${stage}:${hearth}`
  // Kumpel, który kończy w spoczynku, najpierw idzie do kwater; do tego czasu płótno żyje.
  // Krux w spoczynku odnosi robotę i podchodzi do paleniska: zegar staje, gdy gra już jego pętlę.
  const keys = new Set(props.orcs.map(orc => orc.key))
  const leaving = Object.entries(state.actors).some(([key, actor]) => actor.leftAt !== null || !keys.has(key))
  // Bez paleniska Krux nie grzeje dłoni do pustej krawędzi: czynności przy ogniu wypadają z trasy.
  // Gdy palenisko staje albo znika, ork schodzi ze starej trasy, zanim płótno sprawdzi, czy stoi.
  const fireless = props.variant === 'band' && !hearth
  const calm = props.still || (!fetching && props.rest && !leaving)
  const cooled = Object.fromEntries(Object.entries(state.actors).map(([key, actor]) => {
    const track = trackCold(actor.track, fireless, frame, calm)
    return [key, track === actor.track ? actor : { ...actor, track }]
  }))
  const watching = props.orcs.find(orc => orc.key === 'krux')?.scene
  const settled = (actor: Actor | undefined) => actor !== undefined && actor.pending === undefined && actor.errand === undefined && actor.leftAt === null && actor.rise === undefined && actor.track.scene === watching && trackLooping(actor.track, frame)
  // Krux na spacerze (nie ma go w składzie): kuźnia stoi pusta i nie ma na kogo czekać.
  const tucked = !fetching || first || (watching === undefined ? cooled.krux === undefined : settled(cooled.krux))
  // Domy przestawiamy raz na klatkę: silnik odpina płótno po 3 zapisach stanu bez tyknięcia.
  const layout = state.laidAt !== frame
  // Kumpel wpada do Kruxa, który sam stoi przy robocie od 6 s; w spoczynku, gdy już grzeje dłonie
  // przy ogniu, bo zaraz potem zegar staje. Odwiedziny trzymają płótno przy życiu, aż gość wyjdzie.
  const visitDue = state.visitDue ?? frame + VISIT_FIRST
  // Krux sprzed tego rysunku: tylko on może przyjąć gościa.
  const kruxBefore = cooled.krux
  const ready = kruxBefore !== undefined && kruxBefore.pending === undefined && kruxBefore.errand === undefined && kruxBefore.leftAt === null && kruxBefore.rise === undefined && kruxBefore.left === undefined && frame >= kruxBefore.track.since && (props.rest ? settled(kruxBefore) : frame - kruxBefore.arrived >= DUET_SETTLED)
  // Gość staje za rekwizytem, który Krux odkłada w tej samej klatce, nie na nim. Bez miejsca na
  // prawo od Kruxa nikt nie wpada, a termin zostaje na następną okazję.
  const visitKit = kruxBefore === undefined ? undefined : kitAt(kruxBefore.track, frame)
  const meetAt = kruxBefore === undefined ? 0 : kruxBefore.home + (visitKit === undefined ? 0 : kitReach(visitKit))
  // Krux, który woła hordę albo czeka na nią, nie przyjmuje gości: kumpel jest wtedy w robocie,
  // choćby poza płótnem, i nie może wpaść drugi raz z kwater.
  const hosting = watching !== 'lounge' && watching !== 'horn'
  const calling = fetching && !first && layout && hosting && state.duet === undefined && state.visit === undefined && frame >= visitDue && props.orcs.length === 1 && Object.keys(state.actors).length === 1 && ready && meetAt + DUET_GAP <= stage - ORC_WIDTH
  // Obchód: kumpel bez roboty wychodzi z kwater, gdy minął termin; w spoczynku termin daje zegar.
  const strollDue = state.strollDue ?? frame + STROLL_FIRST
  const roaming = fetching && !first && layout && state.stroll === undefined && frame >= strollDue && !calling && (!props.rest || tucked)
  const frozen = props.still || (props.rest && !leaving && tucked && !calling && !roaming && state.stroll === undefined)
  const actors: Record<string, Actor> = { ...cooled }
  // Podłoga zmieniła się pod odchodzącymi: drzwi kwater stoją gdzie indziej. Kto jeszcze nie ruszył,
  // dostaje nowe drzwi; kto już idzie w głąb, rusza do nich od nowa z miejsca, w którym stoi, bez skoku.
  const regrounded = !first && room && state.ground !== undefined && state.ground !== ground
  if (regrounded) {
    for (const [key, actor] of Object.entries(actors)) {
      if (actor.leftAt === null || actor.door === undefined) continue
      const door = doorX(actor.face, stage, hearth)
      const place = frame >= actor.leftAt ? placeOf(actor, frame, stage) : null
      actors[key] = place === null ? { ...actor, door } : { ...actor, home: place.x, from: place.x, leftAt: frame, door, sink: place.depth }
    }
  }
  const kruxAt = () => (actors.krux === undefined ? 0 : (placeOf(actors.krux, frame, stage)?.x ?? actors.krux.home))
  let changed = first || regrounded || Object.entries(cooled).some(([key, actor]) => actor !== state.actors[key])
  const present = new Set<string>()
  const born = new Set<string>()
  let duet = state.duet
  let duetAt = state.duetAt
  const inDuet = (key: string) => duet !== undefined && (duet.host === key || duet.guest === key)
  let visit = state.visit
  let nextVisit = visitDue
  let visitor = state.visitor
  let visited = state.visited
  const visiting = (key: string) => key.startsWith(VISIT)
  let stroll = state.stroll
  let nextStroll = strollDue
  let stroller = state.stroller
  // Włóczęga nie zostaje na płaskim pasie, w bezruchu ani na innej podłodze: znika od razu.
  if (stroll !== undefined && (!fetching || stroll.ground !== `${ground}:${annex}`)) {
    stroll = undefined
    changed = true
  }
  // Wezwany do roboty zawraca do drzwi z miejsca, w którym stoi; do roboty wyjdzie, gdy wejdzie.
  const strollHome = (now: Stroll): Stroll => {
    const stride = strollAt(now, frame)
    return now.back !== undefined || stride === null ? now : { ...now, back: { at: frame, x: stride.x, depth: stride.depth } }
  }
  // Gość nie zostaje na płaskim pasie ani w bezruchu: znika od razu, scenka się rozpada.
  if (visit !== undefined && !fetching) {
    delete actors[visit]
    visit = undefined
    changed = true
  }
  let laid = false
  // Kto zszedł ze sceny, zaczyna schodzić przed rozdaniem slotów, więc czekający widzi, że slot się zwolni.
  const leave = (key: string, actor: Actor) => {
    const next = depart(actor, frame, props.still, props.variant === 'band' && (props.cues ?? []).some(cue => cue.key === key && cue.kind === 'handoff'), stage, kruxAt(), hearth, room)
    if (next === null) delete actors[key]
    else actors[key] = apart(next, Object.entries(actors).filter(([other]) => other !== key).map(([, other]) => other), stroll, stage)
    changed = true
  }
  // Gość z kwater nie jest w propsach: wychodzi sam, po scence.
  const dismiss = (key: string) => {
    const actor = actors[key]
    if (actor !== undefined && !keys.has(key) && !visiting(key) && (actor.leftAt === null || props.still)) leave(key, actor)
  }
  for (const key of Object.keys(actors)) if (key !== 'krux') dismiss(key)
  // Kumpel jeszcze odkłada robotę albo rzuca zwój: Krux stoi i czeka, żeby go złapać. Na spacer też
  // wychodzi dopiero potem.
  const expecting = Object.entries(actors).some(([key, actor]) => key !== 'krux' && actor.leftAt !== null && frame < actor.leftAt)
  if (expecting) present.add('krux')
  else dismiss('krux')
  for (const orc of props.orcs) {
    const prior = actors[orc.key]
    // Po zwężeniu płótna kumpel za ostatnim slotem bierze wolny slot i robi dalej; bez wolnego schodzi.
    let was = prior
    const outside = prior !== undefined && orc.key !== 'krux' && prior.slot >= slots
    const spare = outside ? freeSlot(actors, slots, frame) : null
    if (prior !== undefined && spare !== null) {
      was = { ...prior, slot: spare }
      changed = true
    }
    const lost = outside && spare === null
    // Wraca, zanim ruszył w marsz: zostaje w swoim slocie i wraca do roboty.
    if (prior !== undefined && prior.leftAt !== null && frame < prior.leftAt && !lost) {
      const { handoff: _kept, door: _none, sink: _deep, pace: _plan, ...returned } = was!
      const x = placeOf(prior, frame, stage)?.x ?? prior.home
      was = { ...returned, leftAt: null, ...(fetching ? { pending: orc.scene, from: x, enter: Math.max(frame, prior.track.since) } : {}) }
    }
    // Ten sam kumpel jeszcze wraca z odwiedzin: do roboty wyjdzie, gdy wejdzie do kwater. Dwóch
    // identycznych orków naraz na płótnie nie ma.
    if (prior === undefined && visit !== undefined && actors[visit]?.face === orc.face) continue
    // Tak samo włóczęga: wezwany wraca z obchodu do kwater i dopiero stamtąd wychodzi do roboty.
    if (prior === undefined && stroll !== undefined && stroll.face === orc.face) {
      const home = strollHome(stroll)
      if (home !== stroll) {
        stroll = home
        changed = true
      }
      continue
    }
    if (was === undefined || was.leftAt !== null || lost) {
      const slot = orc.key === 'krux' ? 0 : freeSlot(actors, slots, frame)
      if (slot === null) {
        // Slot zwolni się, gdy ork, który w nim schodzi do stójki, ruszy w marsz: kumpel za krawędzią czeka.
        const settling = Object.values(actors).some(actor => actor.leftAt !== null && frame < actor.leftAt && actor.slot < slots)
        if (was !== undefined && settling) present.add(orc.key)
        continue
      }
      // Na starcie płótna i w bezruchu ork stoi od razu w slocie. W pokoju wychodzi z kwater albo
      // zawraca z drogi do nich; bez pokoju wbiega z prawej.
      const there = prior === undefined ? null : placeOf(prior, frame, stage)
      const rises = fetching && !first
      const door = doorX(orc.face, stage, hearth)
      const from = first || props.still ? slotX(slot) : rises ? (there?.x ?? door) : stage
      const fresh = rises && there === null && orc.face !== null
      // Kilku wezwanych naraz wychodzi z tych samych drzwi po kolei: w progu stoi jeden, następny
      // wychodzi, gdy poprzedni z niego zejdzie. Inaczej szliby wzdłuż ściany jedną zlepioną sylwetką.
      const ahead = rises && there === null ? Object.values(actors).filter(other => other.rise !== undefined && other.leftAt === null && other.from === from && other.enter >= frame).map(other => other.enter + RISE_FRAMES + 1) : []
      const enter = Math.max(frame + (fresh ? RISE_FRAMES : 0), ...ahead)
      const queued = enter - RISE_FRAMES > frame ? { queued: enter - RISE_FRAMES } : {}
      // Scena rusza dopiero w slocie: marsz kończy się stójką, z niej wchodzi czynność.
      // Na starcie płótna ork już jest w pętli roboty.
      const track = trackStart(orc.scene, orc.key, enter, first ? 'in-loop' : Math.ceil((from - slotX(slot)) / WALK_SPEED), orc.face)
      // Wiek roboty przy montowaniu płótna: ork, który kuje od dawna, poci się od razu.
      const worked = orc.workAt === undefined ? null : Math.max(0, Math.floor(((props.now ?? orc.workAt) - orc.workAt) / FRAME_MS))
      actors[orc.key] = { face: orc.face, mood: orc.mood, track, slot, home: slotX(slot), enter, from, arrived: enter, worked: orc.scene, leftAt: null, workAt: orc.workAt, ...(worked === null ? {} : { effortAt: frame - worked }), ...(rises ? { rise: there?.depth ?? 1 } : {}), ...queued }
      born.add(orc.key)
      changed = true
    } else {
      let next = was
      // W drodze na stanowisko scena czeka na dojście; oś rusza dopiero tam.
      if (inDuet(orc.key)) {
        // Scenka trzyma orka: nowa scena rusza po niej.
      } else if (was.pending !== undefined) {
        const track = trackFace(was.track, orc.face, orc.key, frame, true)
        if (was.pending !== orc.scene || track !== was.track) next = { ...next, pending: orc.scene, track }
      } else if (fetching) {
        // Nowa scena albo koniec czynności: rekwizyt zostaje na ziemi, ork go odniesie.
        // Na zwój kumpla Krux czeka tam, gdzie stoi.
        const stale = orc.scene !== was.track.scene || orc.face !== was.track.face || trackDue(was.track, frame)
        const free = !(orc.key === 'krux' && expecting)
        if (stale && free && frame >= was.track.since && frame - was.arrived >= STAY_FRAMES) {
          const track = trackOff(was.track, frame, true)
          next = { ...next, track, pending: orc.scene, from: was.home, enter: Math.max(frame, track.since) }
        }
      } else {
        // Oś stoi przy rekwizycie, gdy pas spłaszczył się w trakcie wyprawy: robota rusza dalej.
        const steady = was.track.stops === undefined ? was.track : trackResume(was.track, frame)
        // Kumpel, który dostał imię, gra odtąd czynności swojego fachu.
        const track = trackFace(trackTo(steady, orc.scene, orc.key, frame, frozen), orc.face, orc.key, frame, frozen)
        if (track !== was.track) next = { ...next, track }
      }
      if (orc.mood !== was.mood || orc.face !== was.face) next = { ...next, mood: orc.mood, face: orc.face }
      if (orc.workAt !== was.workAt) next = { ...next, workAt: orc.workAt, effortAt: frame }
      if (next !== prior) {
        actors[orc.key] = next
        changed = true
      }
    }
    present.add(orc.key)
  }
  // Domy na podłodze. Spoczynek i świeżo przybyły ork stoją, gdzie stoją; w bezruchu każdy w swoim slocie.
  const scenes = new Map(props.orcs.map(orc => [orc.key, orc.scene]))
  const standing = Object.entries(actors).filter(([key, actor]) => actor.leftAt === null && scenes.has(key))
  // W pokoju ork nie rusza się spod swojego rekwizytu: najpierw musi go odnieść.
  const pinned = (actor: Actor) => frozen || actor.errand !== undefined || actor.left !== undefined || trackKit(actor.track) !== undefined || (duet !== undefined && (actors[duet.host] === actor || actors[duet.guest] === actor)) || (actor.pending === undefined && (fetching || frame - actor.arrived < STAY_FRAMES))
  const bounds = [floorStart(hearth), stage - ORC_WIDTH] as const
  const onFloor = (x: number) => Math.max(bounds[0], Math.min(bounds[1], x))
  // Przypięty ork i rekwizyt zostawiony przy scence stoją, więc dla reszty są przeszkodą: inaczej
  // dom sąsiada liczyłby się tak, jakby przypięty ustąpił, i sąsiad stanąłby na nim.
  const homes = floorHomes(
    [
      ...standing.map(([key, actor]): FloorOrc => {
        if (props.still) return { key, slot: actor.slot, want: slotX(actor.slot) }
        if (born.has(key)) return { key, slot: actor.slot, want: stationX(scenes.get(key)!, stage, hearth) }
        return pinned(actor) ? { key, slot: actor.slot, want: onFloor(actor.home), fixed: true } : { key, slot: actor.slot, want: stationX(scenes.get(key)!, stage, hearth), stay: onFloor(actor.home) }
      }),
      ...(props.still ? [] : standing.flatMap(([key, actor]): FloorOrc[] => (actor.left === undefined || actor.left.x === actor.home ? [] : [{ key: `${key}#left`, slot: actor.slot, want: onFloor(actor.left.x), fixed: true }]))),
    ],
    stage,
    floorStart(hearth),
  )
  for (const [key, actor] of standing) {
    const home = homes[key]!
    if (born.has(key)) {
      const rising = actor.rise !== undefined
      const from = rising ? actor.from : actor.from === stage ? stage : home
      const track = first ? actor.track : trackStart(scenes.get(key)!, key, actor.enter, Math.ceil(Math.abs(from - home) / walkSpeed(stage)), actor.face)
      // Z kwater idzie po sprzęt, jak każdy po marszu: najpierw ściana, potem robota. Pamięć epizodów zostaje z nim.
      const bare = rising ? trackBare({ ...track, memory: actor.track.memory }) : track
      // Z drzwi prosto do sprzętu wzdłuż ściany, potem z nim raz na podłogę: bez zejścia i powrotu w głąb.
      const scene = scenes.get(key)!
      const episode = rising && fetching && actor.rise === 1 ? nextEpisode(bare, scene, key, actor.enter) : undefined
      const kit = episode === undefined ? undefined : episodeKit(episode, actor.face)
      const spot = depthSpot(scene, stage, hearth)
      const { trail } = errandLegs(home, spot, spot, walkSpeed(stage))
      const errand: Errand | undefined = episode === undefined || kit === undefined ? undefined : { at: actor.enter, from: home, start: actor.from, lead: depthSpan(actor.from, spot, walkSpeed(stage)), ...(trail === undefined ? {} : { trail }), spot, back: spot, brings: kit, episode }
      actors[key] = { ...actor, home, from, track: bare, ...(errand !== undefined ? { errand } : rising ? { pending: scene } : {}) }
    } else if (props.still) {
      // Bezruch włączony w drodze: zegar stoi, więc marsz i wyprawa nie skończą się same.
      if (home !== actor.home || actor.from !== home || actor.pending !== undefined || actor.errand !== undefined || actor.rise !== undefined || actor.left !== undefined) {
        const { pending, errand: _stopped, rise: _up, left: _gone, queued: _next, ...rest } = actor
        // Wstrzymana reakcja przepada jak każda w bezruchu: nie zagra przy dojściu, gdy ruch wróci.
        const quiet = actor.cue?.held === true ? { cue: { id: actor.cue.id, kind: actor.cue.kind, at: frame - CUE_FRAMES } } : {}
        actors[key] = { ...rest, ...quiet, home, from: home, enter: frame, ...(pending === undefined ? {} : { track: trackArrive(actor.track, nextEpisode(actor.track, pending, key, frame), frame), worked: pending }) }
        changed = true
      }
    } else if (layout && home !== actor.home && (!pinned(actor) || onFloor(actor.home) !== actor.home) && !(actor.errand !== undefined && actor.errand.episode === undefined)) {
      // Odniesienie rekwizytu (wyprawa bez epizodu) ork dogrywa: przestawi się, gdy wróci z pustymi rękami.
      laid = true
      // Przypięty ork nie ustępuje sąsiadowi, chyba że stoi poza podłogą albo na palenisku:
      // inaczej dom skakałby między rysunkami bez jednego tyknięcia zegara.
      const place = placeOf(actor, frame, stage)
      const x = place?.x ?? actor.home
      // Ork za nową prawą krawędzią wchodzi od niej, jak kumpel wbiegający z prawej, a nie zza płótna.
      const start = place !== null && place.depth > 0 ? x : Math.min(x, stage)
      const track = fetching ? trackOff(actor.track, frame, true) : actor.track
      const kit = fetching && actor.pending === undefined && x < stage ? trackKit(track) : undefined
      if (actor.pending !== undefined || (fetching && kit === undefined)) {
        // Podłoga zwęziła się w trakcie wyprawy: ork wraca z głębi od razu i idzie na nowe miejsce.
        // Za krawędzią rekwizytu i tak nie widać: ork zostawia go i idzie z pustymi rękami.
        const { errand: _cut, left: _gone, rise: _up, ...rest } = actor
        actors[key] = { ...rest, home, from: start, enter: Math.max(frame, actor.pending === undefined && x < stage ? track.since : actor.enter), pending: actor.pending ?? scenes.get(key)!, track: fetching && track.stops !== undefined ? trackBare(track) : actor.track, ...(place !== null && place.depth > 0 ? { rise: place.depth } : {}) }
      } else if (fetching) {
        // Rekwizyt zostaje na ziemi i ork od razu go odnosi, z miejsca, w którym stoi; potem rusza.
        const spot = depthSpot(track.scene, stage, hearth)
        actors[key] = { ...actor, track, pending: scenes.get(key)!, from: x, enter: Math.max(frame, track.since), errand: { at: Math.max(frame, track.since), from: actor.home, spot, back: spot, took: kit!, of: track.scene, ...errandLegs(actor.home, spot, spot, walkSpeed(stage)) } }
      } else {
        // Rekwizyt najpierw odjeżdża do stójki, dopiero potem ork rusza; zza nowej krawędzi wchodzi od niej.
        const track = trackOff(actor.track, frame)
        actors[key] = { ...actor, track, home, from: start, enter: Math.max(frame, track.since), pending: scenes.get(key)! }
      }
      changed = true
    }
  }
  // Rekwizyt, który zostaje na ziemi, gdy ork idzie na scenkę.
  const groundKit = (actor: Actor, track: Track): Pick<Actor, 'left'> => {
    const kit = trackKit(track)
    return kit === undefined ? {} : { left: { rows: kit, x: actor.home } }
  }
  // Scenka: koniec albo rozpad wraca orków do roboty, gość odchodzi na swoje stanowisko.
  if (duet !== undefined) {
    const { host: hostKey, guest: guestKey } = duet
    const host = actors[hostKey]
    const guest = actors[guestKey]
    const done = duet.at !== null && frame - duet.at >= duetFrames(duet.kind)
    // Kumpel wezwany do roboty przerywa odwiedziny: gość wraca do siebie. Pogaduchy, zabawę tylko na
    // spoczynek, przerywa też robota samego Kruxa. Gdy Krux trzyma już kufel, scenka przeskakuje do
    // oddania i dogrywa je, żeby kufel nie przeskoczył do gościa.
    const summoned = visiting(guestKey) && (props.orcs.length > 1 || (duet.kind === 'gossip' && !props.rest))
    const returns = MUG_RETURN[duet.kind]
    const drinking = returns !== undefined && duet.at !== null && frame - duet.at >= TOAST_HELD
    const called = summoned && !drinking
    if (summoned && drinking && frame - duet.at! < returns!) {
      duet = { ...duet, at: frame - returns! }
      changed = true
    }
    // Inna szerokość podłogi przestawia stanowiska: odwiedziny się kończą, zamiast walczyć z podłogą.
    const moved = visiting(guestKey) && duet.ground !== ground
    // Gość idzie za rekwizyt gospodarza (`meet`); gdy w tym czasie gospodarzowi zmieni się czynność,
    // rekwizyt na ziemi byłby inny i gość stanąłby w nim: scenka przepada, gospodarz robi dalej.
    const planned = fetching && host !== undefined && host.left === undefined && !visiting(guestKey) && duet.at === null
    const reach = planned ? kitAt(host.track, frame) : undefined
    const drifted = planned && host.home + (reach === undefined ? 0 : kitReach(reach)) !== (duet.meet ?? host.home)
    if (done || called || moved || drifted || props.still || host === undefined || guest === undefined || host.leftAt !== null || guest.leftAt !== null) {
      if (host !== undefined && host.leftAt === null && host.left !== undefined && host.left.x !== host.home) {
        // Gospodarz podszedł do gościa: wraca do rekwizytu, który został na ziemi, i robi dalej.
        // Krux, któremu gość rzuca zwój z miejsca scenki, najpierw go łapie.
        const x = placeOf(host, frame, stage)?.x ?? host.home
        const caught = hostKey === 'krux' ? Math.max(frame, ...Object.values(actors).map(actor => (actor.handoff === undefined ? frame : actor.handoff.at + tossFrames(actor.handoff.flight)))) : frame
        actors[hostKey] = { ...host, home: host.left.x, from: x, enter: caught, pending: scenes.get(hostKey) ?? host.track.scene }
      } else if (host !== undefined && host.leftAt === null && (duet.at !== null || visiting(guestKey))) {
        // Koniec przy rekwizycie: gospodarz robi dalej tam, gdzie odłożył robotę. Zwykła scenka
        // odwołana, zanim gość doszedł, nie rusza gospodarza: nawet nie odłożył narzędzia.
        const { left: _gone, ...rest } = host
        const scene = scenes.get(hostKey) ?? host.track.scene
        actors[hostKey] = { ...rest, track: host.track.stops === undefined ? trackArrive(host.track, nextEpisode(host.track, scene, hostKey, frame), frame) : trackResume(host.track, frame), arrived: frame }
      }
      if (guest !== undefined && guest.leftAt === null && visiting(guestKey)) {
        // Gość wraca tą samą drogą, do drzwi kwater albo do nory, z miejsca, w którym stoi.
        const place = placeOf(guest, frame, stage)
        const x = place?.x ?? guest.home
        const { rise: _up, pending: _none, ...rest } = guest
        actors[guestKey] = { ...rest, home: x, from: x, leftAt: frame, door: doorX(guest.face, stage, hearth), ...(place !== null && place.depth > 0 ? { sink: place.depth } : {}) }
      } else if (guest !== undefined && guest.leftAt === null) {
        const scene = scenes.get(guestKey) ?? guest.track.scene
        const home = guest.left?.x ?? onFloor(stationX(scene, stage, hearth))
        const x = placeOf(guest, frame, stage)?.x ?? guest.home
        const { left: _gone, ...rest } = guest
        actors[guestKey] = props.still ? { ...rest, track: trackArrive(guest.track, nextEpisode(guest.track, scene, guestKey, frame), frame), home: x, from: x, arrived: frame } : { ...guest, home, from: x, enter: frame, pending: scene }
      }
      duet = undefined
      duetAt = frame
      changed = true
    } else if (duet.at === null && frame >= guest.enter && !placeOf(guest, frame, stage)?.walking) {
      if (visiting(guestKey)) {
        // Odwiedziny: Krux odłożył robotę, gdy gość wyszedł z kwater, i idzie mu naprzeciw;
        // scenka rusza, gdy obaj stoją.
        if (frame >= host.enter && frame >= host.track.since && !placeOf(host, frame, stage)?.walking) {
          duet = { ...duet, at: frame }
          changed = true
        }
      } else if (duet.meet !== undefined && host.left !== undefined) {
        // Gospodarz wyszedł zza rekwizytu: scenka rusza, gdy stanie.
        if (frame >= host.enter && frame >= host.track.since && !placeOf(host, frame, stage)?.walking) {
          duet = { ...duet, at: frame }
          changed = true
        }
      } else {
        // Gość doszedł: gospodarz odkłada robotę. Gdy rekwizyt stoi między nimi, wychodzi zza niego
        // jak przy odwiedzinach; scenka rusza, gdy obaj stoją.
        const track = trackOff(host.track, frame, fetching)
        const kit = groundKit(host, track)
        const walks = duet.meet !== undefined && kit.left !== undefined
        actors[hostKey] = { ...host, track, ...kit, ...(walks ? { home: duet.meet!, from: host.home, enter: Math.max(frame, track.since) } : {}) }
        duet = { ...duet, at: walks ? null : Math.max(frame, track.since) }
        changed = true
      }
    }
  } else if (layout && !frozen && !props.still && frame - (duetAt ?? -DUET_EVERY) >= DUET_EVERY) {
    const free = standing.map(([key]) => key).filter(key => {
      const actor = actors[key]
      return actor !== undefined && !born.has(key) && actor.leftAt === null && actor.pending === undefined && actor.errand === undefined && frame - actor.arrived >= DUET_SETTLED
    })
    // Para to sąsiedzi na podłodze: gość idzie w lewo do gospodarza i staje za jego rekwizytem
    // (`meet`), na wolnej podłodze przed swoim, jak przy odwiedzinach. Bez wolnej podłogi scenki nie ma.
    const line = standing.map(([key]) => key).sort((a, b) => actors[a]!.home - actors[b]!.home)
    let hostKey: string | undefined
    let guestKey: string | undefined
    let meet = 0
    for (let i = 0; i + 1 < line.length && hostKey === undefined; i += 1) {
      const [h, g] = [line[i]!, line[i + 1]!]
      if (!free.includes(h) || !free.includes(g)) continue
      const kit = fetching ? kitAt(actors[h]!.track, frame) : undefined
      const at = actors[h]!.home + (kit === undefined ? 0 : kitReach(kit))
      if (at + DUET_GAP <= actors[g]!.home && at + DUET_GAP <= stage - ORC_WIDTH) [hostKey, guestKey, meet] = [h, g, at]
    }
    const host = hostKey === undefined ? undefined : actors[hostKey]
    const guest = guestKey === undefined ? undefined : actors[guestKey]
    if (host !== undefined && guest !== undefined) {
      const track = trackOff(guest.track, frame, fetching)
      const x = placeOf(guest, frame, stage)?.x ?? guest.home
      actors[guestKey!] = { ...guest, ...groundKit(guest, track), track, home: meet + DUET_GAP, from: x, enter: Math.max(frame, track.since) }
      duet = { host: hostKey!, guest: guestKey!, kind: duetKind(host, guest, frame), at: null, ...(meet !== host.home ? { meet } : {}) }
      laid = true
      changed = true
    }
  }
  // Odwiedziny: kumpel wychodzi z kwater (zwiad z nory), idzie do Kruxa i bawią się jak w scence.
  // Bez imienia na scenie i bez słowa o robocie: to zabawa hordy, nikt mu niczego nie zlecił.
  // Krux stoi, gdzie stał: ten sam aktor co na początku rysunku, więc podłoga go nie ruszyła.
  const kruxNow = actors.krux
  if (calling && duet === undefined && kruxNow !== undefined && kruxNow === kruxBefore) {
    // Los z klatki i z chwili ostatniego rysunku pasa: bez niej każda nowa sesja zaczynałaby spoczynek
    // od tego samego gościa z tym samym zdaniem.
    const seed = frame + Math.floor((props.now ?? 0) / 1000)
    const face = visitorOf(seed, visitor, stroll?.face)
    const key = `${VISIT}${face}`
    const kind = visitKind(kruxNow, props.rest, seed, visited)
    // Krux widzi gościa w drzwiach: odkłada robotę teraz, więc na ziemi zostaje ten sam rekwizyt,
    // za który stanie gość, i idzie mu naprzeciw. Przy ogniu tylko wstaje.
    const track = trackOff(kruxNow.track, frame, true)
    const walks = meetAt !== kruxNow.home
    actors.krux = { ...kruxNow, track, ...groundKit(kruxNow, track), ...(walks ? { home: meetAt, from: kruxNow.home, enter: Math.max(frame, track.since) } : {}) }
    actors[key] = { face, mood: 'calm', track: trackBare(trackStart('watch', key, frame, 0, face)), slot: -1, home: meetAt + DUET_GAP, enter: frame + RISE_FRAMES, from: doorX(face, stage, hearth), arrived: frame, worked: 'watch', leftAt: null, rise: 1, ...(MUG_RETURN[kind] === undefined ? {} : { mugs: true as const }) }
    duet = { host: 'krux', guest: key, kind, at: null, ground, ...(walks ? { meet: meetAt } : {}), ...(kind === 'gossip' ? { line: roll(seed, 10) } : {}) }
    visit = key
    visitor = face
    visited = kind
    // Następne odwiedziny dopiero po odstępie.
    nextVisit = frame + VISIT_EVERY + (hashOf(frame, 3) % VISIT_SPREAD)
    laid = true
    changed = true
  }
  // Identyfikator zdarzenia pozostaje po zakończeniu reakcji: render jej nie powtarza.
  const cuedKeys = new Set<string>()
  for (const cue of [...(props.cues ?? [])].reverse()) {
    if (cue.kind === 'handoff') {
      const actor = actors[cue.key]
      if (!props.still && props.variant === 'band' && actor !== undefined && actor.leftAt !== null && frame < actor.leftAt && actor.handoff === undefined) {
        // Znak przyszedł, gdy ork już schodził: rzuca w klatce, w której miał ruszyć w marsz.
        actors[cue.key] = { ...actor, ...tossFrom(actor, actor.leftAt, kruxAt(), stage) }
        changed = true
      }
      continue
    }
    if (cuedKeys.has(cue.key)) continue
    cuedKeys.add(cue.key)
    const actor = actors[cue.key]
    const id = `${cue.kind}:${cue.until}`
    if (actor !== undefined && actor.cue?.id !== id) {
      const busy = !props.still && (actor.pending !== undefined || actor.errand !== undefined)
      actors[cue.key] = { ...actor, cue: { id, kind: cue.kind, at: props.still ? frame - CUE_FRAMES : frame, ...(busy ? { held: true as const } : {}) } }
      changed = true
    }
  }
  // Bez slotu i bez widoków na wolny: schodzi.
  for (const [key, actor] of Object.entries(actors)) if (!present.has(key) && !visiting(key) && (actor.leftAt === null || props.still)) leave(key, actor)
  // Nowa oś (ork wszedł albo przyszedł gość) dostaje trasę podłogi od razu: jeszcze nic nie grała.
  for (const [key, actor] of Object.entries(actors)) {
    if ((actor.track.cold === true) === fireless) continue
    actors[key] = { ...actor, track: trackCold(actor.track, fireless, frame, true) }
    changed = true
  }
  // Dymek odsłania tekst od klatki, w której zmienił się mówca albo tekst.
  const saidId = props.bubble === null ? '' : `${props.bubble.key}:${props.bubble.text}`
  const speech = state.said?.id === saidId ? state.said : { id: saidId, at: frame }
  // W spoczynku mówi tylko para przy kuflu i milknie, gdy tylko ruszy robota: słowa sesji są ważniejsze.
  const gossip = props.rest && props.bubble === null ? gossipOf(duet, visitor, frame) : null
  const words = gossip?.bubble ?? props.bubble
  const wordsAt = gossip?.at ?? speech.at
  const typing = words !== null && (frame - wordsAt + 1) * 3 < Math.min(40, graphemes(words.text).length)
  // Horda się widzi i gada: mówca rusza szczęką, póki dymek odsłania tekst; widz zerka na orka
  // w reakcji i wtóruje mu, Krux patrzy na kumpla, który rzuca mu zwój, a co druga nowa linia
  // ściąga na chwilę wzrok słuchacza. Wszystko z tej klatki, bez zapisu stanu; w bezruchu nic.
  const shown = (key: string): number | null => {
    const actor = actors[key]
    const at = actor === undefined ? null : placeOf(actor, frame, stage)
    if (actor === undefined || at === null || at.depth > 0 || at.walking || waiting(actor, frame) || (actor.errand !== undefined && frame >= actor.errand.at)) return null
    return at.x
  }
  // Obchód rusza: kumpel, którego nie ma na scenie ani w gościach, wychodzi z kwater (zwiad z nory),
  // po drodze zagaduje orka przy robocie i idzie do swojego miejsca przy ścianie.
  if (roaming && stroll === undefined) {
    const busy = new Set<Face>([...props.orcs.map(orc => orc.face), ...Object.values(actors).map(actor => actor.face)])
    const pool = MATES.filter(mate => !busy.has(mate) && mate !== stroller)
    // Z chodnikiem dochodzi wózek: ork idzie do niego przez pokój i przetacza go po torach.
    const carting = annex >= ANNEX_MIN && cartReach(annex) > 0
    const chores: Chore[] = [...CHORES.filter(chore => choreSpot(chore, stage, hearth) !== null), ...(carting ? ['cart' as const, 'cart' as const] : [])]
    if (pool.length > 0 && chores.length > 0) {
      const face = pool[roll(frame, 4) % pool.length]!
      const chore = chores[roll(frame, 5) % chores.length]!
      const spot = chore === 'cart' ? width + cartHome() - CART_GRIP : choreSpot(chore, stage, hearth)!
      // Za lewym ramieniem musi być wolna podłoga: zza paleniska widać by było parę pikseli i znak
      // znikąd. Orka tuż przy palenisku (Krux przy kuźni i przy ogniu) zagaduje więc z prawej.
      const peekOff = (key: string) => (shown(key)! - PEEK_BACK >= floorStart(hearth) ? -PEEK_BACK : PEEK_FRONT)
      const targets = Object.keys(actors).filter(key => !visiting(key) && !inDuet(key) && actors[key]!.leftAt === null && shown(key) !== null && shown(key)! + peekOff(key) + ORC_WIDTH <= stage)
      const key = roll(frame, 6) % 4 === 0 || targets.length === 0 ? undefined : targets[roll(frame, 7) % targets.length]!
      stroll = { face, at: frame, door: doorX(face, stage, hearth), spot, chore, ground: `${ground}:${annex}`, ...(chore === 'cart' ? { deep: CART_DEPTH } : {}), ...(key === undefined ? {} : { peek: { key, x: shown(key)! + peekOff(key), off: peekOff(key) } }) }
      stroller = face
    }
    // Bez wolnego kumpla termin czeka do następnego odstępu, jak po obchodzie.
    nextStroll = frame + STROLL_EVERY + (roll(frame, 8) % STROLL_SPREAD)
    changed = true
  }
  let stride = stroll === undefined ? null : strollAt(stroll, frame)
  if (stroll !== undefined && stride === null) {
    // Wszedł z powrotem do kwater: obchód skończony.
    stroll = undefined
    changed = true
  }
  // Zagadnięty odwraca wzrok do włóczęgi, gdy ten skończy pytać; odpowiada, póki stoi przy robocie.
  const peeked = stroll?.peek !== undefined && stride?.phase === 'peek' && stride.t >= PEEK_SAYS[1] - 3 && Math.abs((shown(stroll.peek.key) ?? -99) + stroll.peek.off - stroll.peek.x) <= 3 ? stroll.peek.key : null
  // Kto idzie po podłodze: stojący obok wodzi za nim wzrokiem, a gdy mija go tuż przed nosem, mruży oczy.
  const passing = props.still ? [] : Object.entries(actors).flatMap(([key, actor]) => {
    const at = placeOf(actor, frame, stage)
    return at !== null && at.walking && at.depth === 0 && !waiting(actor, frame) && !(actor.errand !== undefined && frame >= actor.errand.at) ? [{ key, x: at.x }] : []
  })
  // Nowy w drzwiach kwater albo w wylocie nory ściąga na chwilę spojrzenia.
  const risen = Object.values(actors).find(actor => actor.rise === 1 && actor.leftAt === null && !waiting(actor, frame) && frame >= actor.enter - RISE_FRAMES && frame < actor.enter + NEWCOMER_FRAMES)
  const newcomer = props.still ? null : stroll !== undefined && stroll.back === undefined && frame - stroll.at < RISE_FRAMES + NEWCOMER_FRAMES ? stroll.door : (risen?.from ?? null)
  const reactor = props.still ? undefined : Object.entries(actors)
    .filter(([key, actor]) => actor.cue !== undefined && actor.cue.held === undefined && frame - actor.cue.at < CUE_FRAMES && !inDuet(key) && shown(key) !== null)
    .sort(([, a], [, b]) => b.cue!.at - a.cue!.at)[0]
  const thrower = Object.entries(actors).find(([, actor]) => actor.handoff !== undefined && frame >= actor.handoff.at && frame < actor.handoff.at + tossFrames(actor.handoff.flight))
  const talker = !props.still && typing ? words!.key : null
  const heard = props.bubble !== null && !props.still && (typing || !frozen) && frame - speech.at >= LISTEN_DELAY && frame - speech.at < LISTEN_DELAY + LISTEN_FRAMES ? props.bubble.key : null
  // Dokąd patrzy widz z kolumny `x`: `regard`, gdy patrzy na cudzą reakcję i jej wtóruje.
  const sightOf = (key: string, x: number): { dx: -1 | 1; regard?: { kind: KruxEvent; t: number } } | null => {
    const toward = (to: number | null): -1 | 1 | null => (to === null || Math.abs(to - x) < 2 ? null : to > x ? 1 : -1)
    if (reactor !== undefined && reactor[0] !== key) {
      const dx = toward(shown(reactor[0]))
      if (dx !== null) return { dx, regard: { kind: reactor[1].cue!.kind, t: frame - reactor[1].cue!.at } }
    }
    const target = key === 'krux' && thrower !== undefined ? thrower[0] : heard !== null && heard !== key && listens(speech.id, key) ? heard : null
    const dx = target === null ? null : toward(shown(target))
    if (dx !== null) return { dx }
    // Włóczęga stoi za ramieniem: zagadnięty zerka w jego stronę i odpowiada.
    if (peeked === key) return { dx: stroll!.peek!.off < 0 ? -1 : 1 }
    const passer = passing.filter(walker => walker.key !== key && Math.abs(walker.x - x) <= PASS_REACH).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0]
    if (passer !== undefined) {
      const side = toward(passer.x)
      // Tuż przed nosem: mgnienie zamkniętych oczu, jak przy cudzym smrodzie.
      return side === null ? { dx: 1, regard: { kind: 'zawał', t: 1 } } : { dx: side }
    }
    const door = newcomer === null || !listens(`door:${newcomer}`, key) ? null : toward(newcomer)
    return door === null ? null : { dx: door }
  }
  const placed: (Standing & { walking: boolean })[] = []
  const stand = (pose: Frame, face: Face, talks: number | undefined, x: number, walking = false) =>
    placed.push({ rows: withTalking(dress(pose, face), talks), raw: withTalking([...pose], talks), face, x, walking })
  const scrolls: Placed[] = []
  const loads: Placed[] = []
  const grounded: Placed[] = []
  const deep: Far[] = []
  const standsAt: Record<string, number> = {}
  // Znaki nad głowami: małe dymki z obrazkiem, w wierszach ściany tuż nad orkiem.
  const signs: Sign[] = []
  const crownOf = (rows: readonly string[]) => Math.max(0, rows.findIndex(row => /[gG]{4}/u.test(row)))
  const signAt = (rows: readonly string[], head: number, body: readonly string[]) => signs.push({ rows, x: head, y: H_FLOOR + crownOf(body) - EMOTE_ROWS, floor: true })
  const crownsAt: Record<string, readonly string[]> = {}
  // Głowa mówcy: ogonek dymka celuje w nią, a ramka stoi nad jego miejscem na podłodze.
  const headsAt: Record<string, number> = {}
  let moving = false
  const caught = catchOf(actors, frame)
  const kruxX = kruxAt()
  // Ktoś w drzwiach kwater: stoją otworem. Nora zwiadu to sztolnia, która drzwi nie ma.
  let doorway = false
  const quarters = quartersDoor(stage, hearth)
  for (const [key, seen] of Object.entries(actors)) {
    let actor = seen
    const at = placeOf(actor, frame, stage)
    if (at === null) {
      delete actors[key]
      // Gość wszedł z powrotem do kwater albo do nory: odwiedziny skończone.
      if (key === visit) visit = undefined
      changed = true
      continue
    }
    standsAt[key] = at.x
    // Pas się spłaszczył: nie ma głębi, w której ork mógłby stać.
    if (actor.errand !== undefined && !room) {
      const { errand: _flat, ...rest } = actor
      actor = rest
      actors[key] = actor
      changed = true
    }
    // Wstał i doszedł: dalej zwykły ork na podłodze.
    if (actor.rise !== undefined && frame >= actor.enter && !at.walking) {
      const { rise: _up, queued: _out, ...rest } = actor
      actor = rest
      actors[key] = actor
      changed = true
    }
    // Doszedł: najpierw sprzęt, potem robota; scena rusza tu, na stanowisku. Wolny ork, któremu
    // podłoga wyznaczyła inny dom, najpierw tam idzie: nie bierze sprzętu spod cudzych nóg.
    if (actor.pending !== undefined && actor.errand === undefined && !inDuet(key) && frame >= actor.enter && !at.walking && (pinned(actor) || (homes[key] ?? actor.home) === actor.home)) {
      const { pending, left, ...rest } = actor
      if (left !== undefined && pending === actor.track.scene) {
        // Wrócił do swojego rekwizytu: dalej ta sama czynność.
        actor = { ...rest, ...released(actor, frame), track: trackResume(actor.track, frame), arrived: frame }
      } else {
        const errand = fetching ? errandOf(actor, pending, key, frame, stage, hearth) : null
        actor = errand !== null ? { ...actor, errand } : { ...rest, ...released(actor, frame), track: trackArrive(actor.track, nextEpisode(actor.track, pending, key, frame), frame), arrived: frame, worked: pending }
      }
      actors[key] = actor
      changed = true
    }
    if (actor.errand !== undefined && frame - actor.errand.at >= errandEnd(actor.errand)) {
      // Z drzwi zszedł z rekwizytem prosto na swoje miejsce: dalej zwykły ork na podłodze.
      const { errand, pending, left: _gone, rise: _up, queued: _out, ...rest } = actor
      // Zdarzenie z głębi nie przepada: reakcja gra, gdy ork wróci do roboty (`held`).
      if (errand.episode !== undefined) actor = { ...rest, ...released(actor, frame), from: actor.home, track: trackArrive(actor.track, errand.episode, frame, errand.brings !== undefined), arrived: frame, worked: errand.episode.scene }
      // Odniósł i idzie dalej: nowe stanowisko wyznaczy następny rysunek, stąd `enter` o klatkę później.
      // Bez nowego stanowiska stoi tam, gdzie zszedł z wyprawy: marsz sprzed wyprawy (kumpla z drzwi
      // przeszedł wzdłuż ściany) już się nie liczy. Marsz zaplanowany po wyprawie (podejście ze zwojem) zostaje.
      else actor = { ...rest, track: trackBare(actor.track), ...(pending !== undefined ? { pending, from: actor.home, enter: frame + 1 } : actor.enter <= errand.at ? { from: actor.home, enter: frame } : {}) }
      actors[key] = actor
      changed = true
    }
    // Rekwizyt zostawiony na ziemi stoi, dopóki ork go nie odniesie.
    if (actor.left !== undefined && frame >= actor.track.since && (actor.errand === undefined || frame < actor.errand.at)) grounded.push(actor.left)
    // Za drzwiami czeka na swoją kolej: w progu stoi już ten przed nim.
    if (waiting(actor, frame)) {
      moving = true
      continue
    }
    // Scenka gra obu; rekwizyt między nimi liczy się od gospodarza.
    if (duet !== undefined && duet.at !== null && (key === duet.guest || (key === duet.host && frame >= duet.at))) {
      const pose = duetPose(duet.kind, Math.max(0, frame - duet.at))
      // Scenka z rozmową prowadzi usta sama: dymek nie otwiera drugiej paszczy naraz.
      const talks = key === talker && !TALKING_DUETS.has(duet.kind) ? frame - wordsAt : undefined
      headsAt[key] = headX(key === duet.host ? pose.host : pose.guest, key === duet.host ? at.x : at.x - 2)
      for (const said of pose.signs ?? []) if ((said.who === 'host') === (key === duet.host)) signAt(said.rows, headsAt[key]!, key === duet.host ? pose.host : pose.guest)
      stand(key === duet.host ? pose.host : pose.guest, actor.face, talks, key === duet.host ? at.x : at.x - 2)
      if (key === duet.host && pose.prop.length > 0) loads.push({ rows: [...pose.prop], x: at.x })
      moving = true
      continue
    }
    if (actor.errand !== undefined && frame >= actor.errand.at) {
      const pose = errandPose(frame - actor.errand.at, actor.errand.from, actor.errand, actor.face, sillLift(actor, frame))
      deep.push(...pose)
      standsAt[key] = pose[pose.length - 1]!.x
      // Z drzwi idzie wzdłuż ściany: póki stoi w progu, drzwi zostają otwarte.
      doorway ||= quarters !== null && actor.errand.start !== undefined && doorX(actor.face, stage, hearth) === quarters && frame - actor.errand.at < (actor.errand.lead ?? 0) && Math.abs(standsAt[key]! - quarters) <= 3
      moving = true
      continue
    }
    // Krux czeka na gościa przodem do niego: robota leży przy rekwizycie, nie w jego klatce.
    if (duet !== undefined && duet.at === null && key === duet.host && visiting(duet.guest) && !at.walking && frame >= actor.track.since) {
      stand(duetPose(duet.kind, 0).host, actor.face, key === talker ? frame - wordsAt : undefined, at.x)
      moving = true
      continue
    }
    // Gość z kwater czeka, aż Krux podejdzie: stoi w pierwszej pozie scenki, z kuflami w dłoni.
    // Gość scenki czeka tak samo, aż gospodarz wyjdzie zza rekwizytu, ale bez rekwizytu scenki:
    // ten trzyma gospodarz, a swój gość zostawił na ziemi.
    if (duet !== undefined && duet.at === null && key === duet.guest && (visiting(key) || frame >= actor.track.since) && at.depth === 0 && !at.walking) {
      const pose = duetPose(duet.kind, 0)
      stand(pose.guest, actor.face, key === talker ? frame - wordsAt : undefined, at.x - 2)
      if (visiting(key) && pose.prop.length > 0) loads.push({ rows: [...pose.prop], x: at.x - DUET_GAP })
      moving = true
      continue
    }
    // Kierunek marszu gościa: do Kruxa albo z powrotem do drzwi; kufle niesie przed sobą.
    const leftward = actor.leftAt !== null ? (actor.door ?? actor.home) < actor.home : actor.home < actor.from
    // W głębi: wychodzi z kwater albo idzie między drzwiami a podłogą.
    if (at.depth > 0) {
      const lift = sillLift(actor, frame)
      const far = farPose(at.depth, at.x, frame, actor.face, lift)
      // Na progu kufle chowa framuga: wychodzą zza niej, gdy gość z niego zejdzie.
      if (actor.mugs && lift === 0) deep.push(farMugs(far, leftward))
      deep.push(far)
      doorway ||= quarters !== null && doorX(actor.face, stage, hearth) === quarters && at.depth >= 0.7 && Math.abs(at.x - quarters) <= 3
      moving = true
      continue
    }
    if (actor.mugs && at.walking) loads.push({ rows: draw([MUGS, 0, 2]), x: leftward ? at.x - MUGS[0]!.length : at.x + 6 })
    const tossing = actor.handoff !== undefined && frame >= actor.handoff.at && frame < Math.min(actor.leftAt!, actor.handoff.at + tossFrames(actor.handoff.flight))
    const reacting = actor.cue !== undefined && actor.cue.held === undefined && frame - actor.cue.at < CUE_FRAMES
    moving ||= at.walking || tossing || reacting || actor.pending !== undefined || (actor.leftAt !== null && frame < actor.leftAt)
    // Z dala od rekwizytu zostawionego na ziemi ork stoi z pustymi rękami: rekwizyt jest tylko jeden.
    const away = actor.left !== undefined && actor.left.x !== at.x && actor.track.stops === 'kit'
    const track = away ? trackBare(actor.track) : actor.track
    let raw = tossing ? tossGrid(frame - actor.handoff!.at, actor.mood) : trackGrid(track, frame, 'band', actor.mood, frozen)
    if (!at.walking && !props.still) {
      if (reacting) raw = withCue(raw, actor.cue!.kind, frame - actor.cue!.at)
      // Krux wyciąga dłoń po zwój kumpla; w tych klatkach się nie poci.
      const catching = key === 'krux' ? caught : null
      if (catching !== null) raw = withCatch(raw, catching)
      // Widz cudzej reakcji wtóruje jej, Krux śledzi zwój, słuchacz zerka na mówcę. Kto sam
      // reaguje, łapie albo rzuca, patrzy tam, gdzie każe mu jego klatka. Przed potem: kropla
      // spływa po skroni tam, gdzie staje prawa pięść, i przerzucałaby ją co klatkę na lewą.
      const sight = reacting || catching !== null || tossing ? null : sightOf(key, at.x)
      const regard = sight?.regard
      // Strona pięści na całe kibicowanie, z póz trasy od jego pierwszej do ostatniej klatki
      // (bez zapisu stanu): pięść stoi przez całe kibicowanie po jednej stronie albo wcale.
      const side = regard !== undefined && cheers(regard.kind, regard.t)
        ? cheerSide(Array.from({ length: CHEER_TO - CHEER_FROM + 1 }, (_, i) => trackGrid(track, frame - regard.t + CHEER_FROM + i, 'band', actor.mood, frozen)))
        : undefined
      if (sight !== null) raw = regard === undefined ? withGaze(raw, sight.dx) : withRegard(raw, regard.kind, regard.t, sight.dx, side)
      if (actor.leftAt === null && !frozen && !reacting && catching === null && actor.workAt !== undefined) raw = withEffort(raw, frame - (actor.effortAt ?? frame))
      if (key === 'krux' && ((frozen && state.snoozing) || trackDozing(actor.track, frame))) raw = withNap(raw)
    }
    const talks = key === talker && actor.leftAt === null ? frame - wordsAt : undefined
    if (!at.walking) {
      headsAt[key] = headX(raw, at.x)
      crownsAt[key] = raw
    }
    if (tossing) {
      const scroll = tossScroll(frame - actor.handoff!.at, at.x + 6, kruxX + CATCH_X, actor.handoff!.flight)
      if (scroll !== null) scrolls.push(scroll)
      const caught = caughtScroll(frame - actor.handoff!.at, actor.handoff!.flight, kruxX)
      if (caught !== null) scrolls.push(caught)
    }
    // W marszu niesie to, co wziął ze stanowiska; kumpel do Kruxa niesie zwój. Kto wraca do
    // rekwizytu zostawionego na ziemi, idzie z pustymi rękami.
    const bringing = actor.handoff !== undefined && frame < actor.handoff.at
    if (at.walking && (bringing || (actor.pending !== undefined && actor.from !== stage && actor.rise === undefined && actor.left === undefined))) {
      const load = carried(bringing ? 'read' : actor.worked, at.x, actor.home > at.x)
      if (load !== null) loads.push(load)
    }
    stand(at.walking ? walker(frame, leftward ? 'left' : 'right') : raw, actor.face, talks, at.x, at.walking)
  }
  // Włóczęga w głębi: w progu stoi na nim, w drodze drepcze, przy zagadywaniu i przy ścianie stoi.
  let chore: RoomState['chore']
  let cartAt = 0
  if (stroll !== undefined && stride !== null) {
    moving = true
    const lift = stroll.back === undefined ? Math.max(0, Math.min(SILL_LIFT, stroll.at + RISE_FRAMES + SILL_LIFT - 1 - frame)) : 0
    // Przy wózku idzie razem z nim: pcha go w prawo i odstawia, piksel na klatkę.
    const pushed = stride.phase === 'chore' && stroll.chore === 'cart' ? cartPush(stride.t, cartReach(annex)) : 0
    const rolling = pushed !== (stride.phase === 'chore' && stroll.chore === 'cart' ? cartPush(stride.t - 1, cartReach(annex)) : 0)
    const far = farPose(stride.depth, stride.x + pushed, stride.phase === 'walk' || rolling ? frame : 0, stroll.face, lift)
    deep.push(far)
    cartAt = pushed
    doorway ||= quarters !== null && stroll.door === quarters && stride.depth >= 0.7 && Math.abs(stride.x - quarters) <= 3
    if (stride.phase === 'chore') {
      chore = { kind: stroll.chore, t: stride.t }
      // Księga wyjęta z półki: jasna karta przy dłoni, póki czyta; potem wraca między grzbiety.
      // Przy kanarku serce, a przy szarym, gdy testy czerwone, krzyżyk zmartwienia.
      if (stroll.chore === 'canary') {
        const said = emoteRows(props.red === true ? 'huff' : 'heart', stride.t - CANARY_SAYS[0], CANARY_SAYS[1] - CANARY_SAYS[0])
        if (said.length > 0) signs.push({ rows: said, x: far.x - 1, y: far.y - EMOTE_ROWS })
      }
      if (stroll.chore === 'shelf' && stride.t >= 2 && stride.t < CHORE_FRAMES - 2) deep.push({ rows: ['p'], x: far.x + far.rows[0]!.length, y: far.y + 1 })
    }
    if (stride.phase === 'peek' && stroll.peek !== undefined) {
      const seed = roll(stroll.at, 9)
      const asks = emoteRows(PEEK_SIGNS[seed % PEEK_SIGNS.length]!, stride.t - PEEK_SAYS[0], PEEK_SAYS[1] - PEEK_SAYS[0])
      if (asks.length > 0) signs.push({ rows: asks, x: far.x, y: far.y - EMOTE_ROWS })
      const target = actors[stroll.peek.key]
      const body = crownsAt[stroll.peek.key]
      const answers = peeked === null || target === undefined || body === undefined ? [] : emoteRows(replySign(target.mood, seed >>> 3), stride.t - PEEK_REPLY[0], PEEK_REPLY[1] - PEEK_REPLY[0])
      if (answers.length > 0) signAt(answers, headsAt[stroll.peek.key]!, body!)
    }
  }
  // Zegar stoi, gdy płótno nieruchome i nikt nie maszeruje.
  const idle = props.still || (frozen && !moving && !typing)
  // W spoczynku pokoju zegar budzi płótno do życia hordy; panel `/krux` i płaski pas śpią.
  const wakes = fetching && props.rest
  if (changed || idle !== state.idle || speech !== state.said || state.reduced !== props.still || state.ground !== ground || (state.wakes === true) !== wakes) {
    surface.setState({ frame, actors, idle, ground, said: speech, reduced: props.still, snoozing: idle ? state.snoozing : false, ...(laid ? { laidAt: frame } : state.laidAt === undefined ? {} : { laidAt: state.laidAt }), ...(duet === undefined ? {} : { duet }), ...(duetAt === undefined ? {} : { duetAt }), ...(visit === undefined ? {} : { visit }), visitDue: nextVisit, ...(visitor === undefined ? {} : { visitor }), ...(visited === undefined ? {} : { visited }), ...(stroll === undefined ? {} : { stroll }), strollDue: nextStroll, ...(stroller === undefined ? {} : { stroller }), ...(wakes ? { wakes } : {}) })
  }
  // Na rozmowie Krux staje dopiero, gdy tu go już nie ma, a wie to tylko to płótno.
  const isKruxIn = actors.krux !== undefined
  if (props.variant === 'band' && (first || isKruxIn !== (state.actors.krux !== undefined))) surface.post({ isKruxIn })
  if (first) {
    let quietTicks = 0
    let woken = 0
    surface.every(FRAME_MS, () => {
      const now = surface.state
      if (now === undefined || now.reduced) return
      if (!now.idle) {
        quietTicks = 0
        surface.setState({ ...now, frame: now.frame + 1, snoozing: false })
        return
      }
      quietTicks += 1
      // Spoczynek pokoju: po ciszy zegar rusza klatkę i daje termin na przemian obchodowi i gościowi.
      // Bez miejsca dla gościa płótno zaśnie z powrotem przy następnym rysunku.
      if (now.wakes === true && quietTicks >= (woken === 0 ? REST_FIRST : REST_EVERY + (roll(now.frame, woken) % REST_SPREAD))) {
        quietTicks = 0
        woken += 1
        surface.setState({ ...now, idle: false, frame: now.frame + 1, snoozing: false, ...(woken % 2 === 1 ? { strollDue: now.frame + 1 } : { visitDue: now.frame + 1 }) })
      } else if (quietTicks === 200) surface.setState({ ...now, snoozing: true })
    })
  }
  // Maszerujący na wierzchu: przechodzą przed slotami innych.
  placed.sort((a, b) => Number(a.walking) - Number(b.walking))
  // Zwój leci za głowami: łapie go dłoń, a policzki i oczy zostają na wierzchu.
  const flying = scrolls.map(scroll => placed.reduce((prop, orc) => behind(prop, orc), scroll))
  const krux = actors.krux
  // Podłoga urosła pod orkiem: palenisko staje dopiero, gdy nikt nie ma go pod nogami.
  const hearthFree = hearth && placed.every(orc => orc.x >= floorStart(true))
  const grid =
    props.variant === 'pane'
      ? paneHeat(dress(krux === undefined ? frameGrid(frame, 'pane') : trackGrid(krux.track, frame, 'pane', krux.mood, frozen), 'Krux'), props.still ? 0 : frame, props.heat ?? 'blaze')
      : stageGrid([...(hearthFree ? [hearthProp(frame)] : []), ...grounded, ...placed, ...loads, ...flying], stage)
  // Pokój czuje to, co Krux: zawał sypie pyłem, smród czerwieni pochodnie, zielone je rozpala.
  // Sprzęt schodzi ze ściany, gdy ork sięgnie po niego w wyprawie, i wraca, gdy go odłoży.
  const taken = Object.values(actors).flatMap(actor => {
    const { errand } = actor
    if (errand === undefined || frame < errand.at) return [trackOut(actor.track)]
    return [frame - errand.at < errandSwap(errand) ? (errand.of ?? null) : errand.brings === undefined ? null : (errand.episode?.scene ?? null)]
  }).filter(scene => scene !== null)
  // Ściana reaguje razem z Kruxem: zdarzenie wstrzymane w drodze czeka i tu.
  const felt = krux?.cue !== undefined && krux.cue.held === undefined && frame - krux.cue.at < CUE_FRAMES ? { kind: krux.cue.kind, age: frame - krux.cue.at } : null
  const when = new Date(props.now ?? 43_200_000)
  const roomState = { feel: felt, alive: !frozen, red: props.red === true, blessed: props.blessed === true, phase: dayPhase(when.getHours(), when.getMonth() + 1), date: { month: when.getMonth() + 1, day: when.getDate() }, taken, door: doorway, ...(chore === undefined ? {} : { chore }) }
  // Znaki nad głowami idą na wierzch: nad orkami, przed ścianą.
  // Ściana pokoju i chodnik to jedno tło: ork w głębi przechodzi z jednego do drugiego bez przerwy.
  const backdrop = () => {
    const wall = roomGrid(width, frame, hearth, roomState)
    if (annex === 0) return wall
    const side = annexGrid(annex, frame, { ...roomState, cart: cartAt })
    return wall.map((line, y) => line.padEnd(width, '.').slice(0, width) + side[y]!)
  }
  const fine = room && props.fine === true
  const isLow = props.variant === 'band' && !props.bubbleRows && props.fine === true
  const scene = fine ? [] : room ? signs.reduce((over, mark) => paint(over, mark.rows, mark.x, mark.y), paint(deep.reduce<string[]>((back, orc) => paint(back, orc.rows, orc.x, orc.y), backdrop()), grid, 0, H_FLOOR)) : grid
  const { Box, Text } = surface.elements
  const lines = fine ? octantRuns(fineScene({ wall: backdrop(), deep, fire: hearthFree ? frame : null, grounded, placed, loads: [...loads, ...flying], signs }, width), FINE_COLORS) : isLow ? octantRuns(fineFloor({ fire: hearthFree ? frame : null, grounded, placed, loads: [...loads, ...flying] }, stage), FINE_COLORS) : runsOf(scene, props.scale)
  const said = props.variant === 'band' ? words : null
  const speaker = said === null ? undefined : actors[said.key]
  // W głębi pomieszczenia ork nie gada: dymek zasłoniłby ścianę, do której właśnie idzie,
  // a w progu drzwi samego orka.
  const deepIn = speaker !== undefined && (speaker.errand !== undefined || (room && sillLift(speaker, frame) > 0))
  // Tak samo, gdy mówca gada akurat znakami nad głową (posiady, kości, zagadywanie): dymek z tekstem
  // ustępuje im na czas scenki, bo stałby w tych samych wierszach.
  const signing = said !== null && ((duet !== undefined && duet.at !== null && SIGN_DUETS.has(duet.kind) && inDuet(said.key)) || (stride?.phase === 'peek' && stroll?.peek?.key === said.key))
  const quiet = deepIn || signing
  const talking = said !== null && speaker !== undefined && speaker.leftAt === null && !quiet && !waiting(speaker, frame) ? said : null
  const spoken = talking === null ? '' : props.still ? talking.text : graphemes(talking.text).slice(0, Math.max(1, (frame - wordsAt + 1) * 3)).join('')
  // Drobny ork sięga czubkiem dolnego wiersza dymka, więc dymek staje obok niego. Przy kuflu obaj
  // siedzą o wiersz niżej: dymek mieści się nad głową, z ogonkiem, jak w dawnym rysunku.
  const bubbleText = talking !== null && fine && gossip === null ? fineBubble(spoken, talking.text, standsAt[said!.key] ?? speaker!.home, width) : talking !== null ? bubbleAt(spoken, standsAt[said!.key] ?? speaker!.home, width, headsAt[said!.key] ?? standsAt[said!.key] ?? speaker!.home) : props.variant === 'band' && props.bubbleRows ? [' ', ' ', ' '] : []
  const bubbleColor = talking === null ? {} : { color: SPEAKER_COLOR[talking.speaker] }
  // Ramka w kolorze mówcy, tekst w kolorze tekstu terminala: fartuch Groma czy szary orka
  // bez imienia są na ciemnym tle nieczytelne, iskra Kruxa na jasnym też. Mówcę zdradza ramka i imię.
  const bubbleRow = (line: string, y: number) => {
    const open = line.indexOf('│')
    const close = line.lastIndexOf('│')
    if (y !== 1 || open < 0 || close <= open) return [Text({ ...bubbleColor, children: [line] })]
    return [Text({ ...bubbleColor, children: [line.slice(0, open + 2)] }), Text({ children: [line.slice(open + 2, close - 1)] }), Text({ ...bubbleColor, children: [line.slice(close - 1)] })]
  }
  const texts = (runs: readonly Run[]) =>
    runs.map(run =>
      Text({
        ...(run.color === undefined ? {} : { color: run.color }),
        ...(run.backgroundColor === undefined ? {} : { backgroundColor: run.backgroundColor }),
        children: [run.text],
      }),
    )
  const row = (key: string, children: ReturnType<typeof texts>) => Box({ key, flexDirection: 'row', children })
  // Dolna ramka dymka z przerwami tam, gdzie stoi głowa.
  const behindHeads = (runs: readonly Run[], line: string, left: number, right: number, heads: ReadonlySet<number>) => {
    const pieces: ReturnType<typeof texts> = []
    for (let from = left; from < right;) {
      const isHead = heads.has(from)
      let to = from + 1
      while (to < right && heads.has(to) === isHead) to += 1
      pieces.push(...(isHead ? texts(sliceRuns(runs, from, to)) : [Text({ ...bubbleColor, children: [line.slice(from, to)] })]))
      from = to
    }
    return pieces
  }
  if (room) {
    const heads = fine && talking !== null ? skullCells(placed) : null
    // Górne wiersze to ściana; dymek przecina je, a po bokach ściana biegnie dalej.
    return Box({
      flexDirection: 'column',
      children: lines.map((runs, y) => {
        const line = talking === null || y >= 3 ? null : bubbleText[y]!
        if (line === null) return row(y < 3 ? `bubble-${y}` : `row-${y - 3}`, texts(runs))
        const left = line.length - line.trimStart().length
        const right = width - (line.length - line.trimEnd().length)
        const inside = heads === null || y !== SKULL_ROW ? bubbleRow(line.trim(), y) : behindHeads(runs, line, left, right, heads)
        return row(`bubble-${y}`, [...texts(sliceRuns(runs, 0, left)), ...inside, ...texts(sliceRuns(runs, right, width + annex))])
      }),
    })
  }
  const bubble = bubbleText.map((line, y) => Box({ key: `bubble-${y}`, children: talking === null ? [Text({ children: [line] })] : bubbleRow(line, y) }))
  return Box({ flexDirection: 'column', children: [...bubble, ...lines.map((runs, y) => row(`row-${y}`, texts(runs)))] })
}

export default Forge
