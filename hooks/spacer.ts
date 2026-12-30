// Spacer (tryb `spacer`): w spoczynku Krux wychodzi z kuźni i chodzi po dole rozmowy. Płótno pływa
// nad tekstem (`Client` w `BesidePrompt`), a silnik podaje mu prostokąty wszystkiego, co leży pod
// spodem (`surface.beneath`): linijki to półki, po których Krux chodzi, a jego ciało staje tylko tam,
// gdzie tekstu nie ma. Gdy tekst zabierze mu miejsce, przeskakuje w wolne albo chowa się za linijkę.
// Zna same kształty, treści wiadomości nie widzi. Przy robocie płótna nie ma: Krux stoi w kuźni.
// Gdy Krux chodzi po szybie (`shaft.ts`), płótno jest puste i mówi tylko, czy system ogranicza ruch.
// Płótno rysuje powierzchnia, bez `$`.

import type { Beneath, ClientModule, ClientSurface, RenderElement } from 'claude-code'
import type { KruxMood } from '../types'
import { fineStance } from './fine-walk'
import type { FineStance } from './fine-walk'
import { FINE_COLORS } from './fine-scene'
import { CELL_H, CELL_W, octantRuns } from './octant'
import { FRAME_MS, runsOf, walkerRows } from './sprites'
import type { Run } from './sprites'

export type SpacerProps = {
  mood: KruxMood
  // Które to wyjście: każde zaczyna się w innym miejscu i idzie inną drogą.
  outing: number
  // Powierzchnia rysuje ułamki komórek (Desktop): piksele to prostokąty, bo znaki mają tam przerwy.
  blocks: boolean
  // Krux jest drobny jak w kuźni, a przez to większy: na Desktopie i w terminalu, który sam rysuje
  // oktanty (`terminal.ts`).
  fine: boolean
  // Krux jest jeszcze w kuźni albo chodzi po szybie (`shaft.ts`): dwóch naraz nie ma, więc tu go nie widać.
  waits: boolean
}

// Mniejsze płótno nie mieści orka z zapasem na skok.
export const SPACER_MIN = { columns: 16, rows: 4 } as const

// Ile miejsca zajmuje Krux. Piksel ma szerokość komórki i pół jej wysokości; `y` to dolna krawędź stóp.
export type Body = { wide: number; tall: number }
export const BODY: Body = { wide: 6, tall: 6 }
export const FINE_BODY: Body = { wide: 8, tall: 8 }
const REACH_X = 18
const REACH_UP = 10
// Ile pikseli linijka może uciec w górę naraz, żeby Krux pojechał razem z nią.
const RIDE = 8
const NAP_AFTER = 200
const NAP_FRAMES = 260
const HOP_FRAMES = 6
const POKES = 3
// Tyle klatek idzie z drzwi kuźni na rozmowę.
export const WAY_FRAMES = 30
// Klatki dwóch wyjść nie zachodzą na siebie, więc los (`chance`) za każdym razem jest inny.
export const OUTING_FRAMES = 100_000
const SULK_FRAMES = 100

export type Spot = { x: number; y: number }
// Odcinek, na którym Krux może stać: lewa krawędź ciała od `from` do `to`.
export type Ledge = { y: number; from: number; to: number }
export type World = { body: Body; ledges: readonly Ledge[]; blocked: (x: number, y: number) => boolean }

type Act =
  | { kind: 'hide'; until: number }
  | { kind: 'rise'; at: number }
  | { kind: 'sink'; at: number }
  | { kind: 'stand' | 'sit' | 'nap'; until: number }
  | { kind: 'walk'; to: number }
  | { kind: 'leap'; at: number; from: Spot; to: Spot; length: number }
  | { kind: 'hop'; at: number }

export type Walker = Spot & {
  act: Act
  look: 'left' | 'right' | 'mid'
  // Klatka wyjścia na rozmowę albo ostatniego kliknięcia: od niej liczy się cisza do drzemki.
  awake: number
  pokes: number
  // Kliknięcie czeka na najbliższą klatkę.
  poked: boolean
}

// Pusty górny albo dolny wiersz ramki odpowiedzi silnik zgłasza jako pomalowany przez całe płótno, a
// Krux stałby na nim w powietrzu. Poznać go po pasku prawej krawędzi ramki, z którym styka się z jednej
// strony: jednowierszowa wiadomość z tłem wygląda tak samo, ale paska nie ma.
function isGap(shape: Beneath, beneath: readonly Beneath[], columns: number): boolean {
  const spans = (one: Beneath) => one.x <= 0 && one.x + one.columns >= columns
  if (shape.kind !== 'conversation' || shape.rows !== 1 || !spans(shape)) return false
  if (beneath.some(one => one !== shape && spans(one) && one.y < shape.y + 2 && one.y + one.rows > shape.y - 1)) return false
  const edge = beneath.filter(one => one.columns <= 1 && one.x + one.columns >= columns)
  return edge.some(one => one.y + one.rows === shape.y) !== edge.some(one => one.y === shape.y + 1)
}

export function worldOf(beneath: readonly Beneath[], columns: number, rows: number, body: Body = BODY): World {
  const wide = Math.max(0, Math.floor(columns))
  const tall = Math.max(0, Math.floor(rows * 2))
  const cells = new Uint8Array(wide * tall)
  for (const shape of beneath) {
    if (isGap(shape, beneath, columns)) continue
    const right = Math.min(wide, Math.ceil(shape.x + shape.columns))
    const low = Math.min(tall, Math.ceil((shape.y + shape.rows) * 2))
    for (let y = Math.max(0, Math.floor(shape.y * 2)); y < low; y += 1) cells.fill(1, y * wide + Math.max(0, Math.floor(shape.x)), Math.max(0, y * wide + right))
  }
  const blocked = (x: number, y: number) => x < 0 || x >= wide || y < 0 || (y < tall && cells[y * wide + x] === 1)
  const ledges: Ledge[] = []
  for (let y = body.tall; y <= tall; y += 1) {
    let from = -1
    for (let x = 0; x <= wide - body.wide + 1; x += 1) {
      const stands = x <= wide - body.wide && holds(blocked, x, y, tall, body) && isClear(blocked, x, y, body)
      if (stands && from < 0) from = x
      if (!stands && from >= 0) {
        ledges.push({ y, from, to: x - 1 })
        from = -1
      }
    }
  }
  return { body, ledges, blocked }
}

// Podparcie: dół płótna albo coś pod co najmniej połową stóp.
function holds(blocked: World['blocked'], x: number, y: number, tall: number, { wide }: Body): boolean {
  if (y === tall) return true
  let under = 0
  for (let dx = 0; dx < wide; dx += 1) if (blocked(x + dx, y)) under += 1
  return under * 2 >= wide
}

function isClear(blocked: World['blocked'], x: number, y: number, { wide, tall }: Body): boolean {
  for (let dy = 1; dy <= tall; dy += 1) for (let dx = 0; dx < wide; dx += 1) if (blocked(x + dx, y - dy)) return false
  return true
}

function ledgeAt(world: World, { x, y }: Spot): Ledge | undefined {
  return world.ledges.find(ledge => ledge.y === y && x >= ledge.from && x <= ledge.to)
}

// Los z klatki: ta sama klatka daje ten sam wybór, więc test powtarza spacer.
export function chance(beat: number, salt: number): number {
  const n = Math.sin(beat * 12.9898 + salt * 78.233) * 43758.5453
  return n - Math.floor(n)
}

function nearest(ledge: Ledge, x: number): number {
  return Math.min(ledge.to, Math.max(ledge.from, x))
}

// W dół najpierw w bok, potem coraz szybciej w dół; w górę najpierw w górę, potem w bok, bo inaczej
// zahaczałby o krawędź linijki. Na równym zwykły łuk.
function flight(from: Spot, to: Spot, t: number): Spot {
  const across = to.y > from.y ? Math.min(1, t * 2) : to.y < from.y ? Math.max(0, t * 2 - 1) : t
  const x = Math.round(from.x + (to.x - from.x) * across)
  if (to.y > from.y) return { x, y: Math.round(t <= 0.5 ? from.y - 8 * t * (1 - 2 * t) : from.y + (to.y - from.y) * (2 * t - 1) ** 2) }
  if (to.y < from.y) return { x, y: Math.round(t <= 0.5 ? from.y + (to.y - 1 - from.y) * 2 * t : to.y - 2 * (1 - t)) }
  return { x, y: Math.round(from.y - 16 * t * (1 - t)) }
}

function leap(from: Spot, to: Spot, beat: number): Act {
  const length = Math.max(4, Math.ceil(Math.max(Math.abs(to.x - from.x) / 3, Math.abs(to.y - from.y) / 3)))
  return { kind: 'leap', at: beat, from: { x: from.x, y: from.y }, to, length }
}

// Skok z własnej woli tylko pustym powietrzem: nie przelatuje po tekście.
function isOpenLeap(world: World, act: Act): boolean {
  if (act.kind !== 'leap') return false
  for (let i = 1; i < act.length; i += 1) {
    const { x, y } = flight(act.from, act.to, i / act.length)
    for (let dy = 1; dy <= world.body.tall; dy += 1) for (let dx = 0; dx < world.body.wide; dx += 1) if (y - dy >= 0 && world.blocked(x + dx, y - dy)) return false
  }
  return true
}

export function facing(from: number, to: number): Walker['look'] {
  return to < from ? 'left' : to > from ? 'right' : 'mid'
}

export function firstWalker(beat: number): Walker {
  return { x: 0, y: 0, act: { kind: 'hide', until: beat + WAY_FRAMES }, look: 'mid', awake: beat + WAY_FRAMES, pokes: 0, poked: false }
}

// Jedna klatka życia. Ten sam obiekt z powrotem znaczy: nic się nie zmieniło, nie rysuj.
export function stepWalker(me: Walker, world: World, beat: number): Walker {
  const { act } = me
  if (act.kind === 'hide') {
    if (beat < act.until || world.ledges.length === 0) return me.poked ? { ...me, poked: false } : me
    // Wychodzi najniżej, jak się da, w losowym miejscu: tam najmniej przeszkadza.
    const low = world.ledges.reduce((best, ledge) => (ledge.y > best.y || (ledge.y === best.y && ledge.to - ledge.from > best.to - best.from) ? ledge : best))
    return { ...me, x: low.from + Math.floor(chance(beat, 1) * (low.to - low.from + 1)), y: low.y, look: 'mid', pokes: 0, poked: false, act: { kind: 'rise', at: beat } }
  }
  if (act.kind === 'sink') return beat - act.at < world.body.tall / 2 ? { ...me } : { ...me, act: { kind: 'hide', until: beat + (me.pokes >= POKES ? SULK_FRAMES : 6) } }
  if (act.kind === 'leap') {
    if (beat - act.at < act.length) return { ...me, ...flight(act.from, act.to, (beat - act.at) / act.length) }
    return { ...me, ...act.to, act: { kind: 'stand', until: beat + 3 } }
  }
  // Grunt spod nóg: linijka przewinęła się w górę, zniknęła albo tekst wszedł na Kruxa.
  if (ledgeAt(world, me) === undefined) return { ...me, ...rescue(me, world, beat) }
  if (act.kind === 'rise') return beat - act.at < world.body.tall ? { ...me } : { ...me, act: { kind: 'stand', until: beat + 6 } }
  if (me.poked) {
    const pokes = me.pokes + 1
    return { ...me, poked: false, pokes, awake: beat, look: 'mid', act: pokes >= POKES ? { kind: 'sink', at: beat } : { kind: 'hop', at: beat } }
  }
  if (act.kind === 'walk') {
    if (me.x === act.to) return { ...me, act: { kind: 'stand', until: beat + 4 + Math.floor(chance(beat, 2) * 10) } }
    const x = me.x + Math.sign(act.to - me.x)
    // Koniec półki przyszedł bliżej, niż był na początku marszu.
    return ledgeAt(world, { x, y: me.y }) === undefined ? { ...me, act: { kind: 'stand', until: beat + 6 } } : { ...me, x, look: facing(me.x, act.to) }
  }
  if (act.kind === 'hop') return beat - act.at < HOP_FRAMES ? { ...me } : { ...me, act: { kind: 'stand', until: beat + 6 } }
  return beat < act.until ? me : { ...me, ...decide(me, world, beat) }
}

function rescue(me: Walker, world: World, beat: number): Partial<Walker> {
  // Półka pojechała w górę razem z tekstem: Krux jedzie na niej.
  for (let up = 1; up <= RIDE; up += 1) {
    if (ledgeAt(world, { x: me.x, y: me.y - up }) !== undefined && !world.blocked(me.x, me.y - up - 1)) return { y: me.y - up }
  }
  const choices = world.ledges
    .map(ledge => ({ x: nearest(ledge, me.x), y: ledge.y }))
    .filter(to => Math.abs(to.x - me.x) <= 2 * REACH_X && to.y >= me.y - REACH_UP)
    .sort((a, b) => Math.abs(a.x - me.x) + Math.abs(a.y - me.y) - Math.abs(b.x - me.x) - Math.abs(b.y - me.y))
  const to = choices[0]
  if (to === undefined) return { act: { kind: 'sink', at: beat } }
  return { look: facing(me.x, to.x), act: leap(me, to, beat) }
}

function decide(me: Walker, world: World, beat: number): Partial<Walker> {
  // W ciszy drzemie, a między drzemkami robi jeden mały ruch.
  if (beat - me.awake > NAP_AFTER && me.act.kind !== 'nap') return { look: 'mid', act: { kind: 'nap', until: beat + NAP_FRAMES } }
  const here = ledgeAt(world, me)!
  const roll = chance(beat, 3)
  if (roll < 0.45) {
    const leaps = world.ledges
      .filter(ledge => ledge !== here)
      .flatMap(ledge => [me.x, me.x + Math.round((chance(beat, 4) - 0.5) * 2 * REACH_X)].map(x => ({ x: nearest(ledge, x), y: ledge.y })))
      .filter(to => Math.abs(to.x - me.x) <= REACH_X && me.y - to.y <= REACH_UP)
      .map(to => leap(me, to, beat))
      .filter(act => isOpenLeap(world, act))
    const act = leaps[Math.floor(chance(beat, 5) * leaps.length)]
    if (act !== undefined && act.kind === 'leap') return { look: facing(me.x, act.to.x), act }
  }
  if (roll < 0.8 && here.to - here.from >= 3) {
    const to = nearest(here, me.x + Math.round((chance(beat, 6) - 0.5) * 48))
    if (to !== me.x) return { act: { kind: 'walk', to } }
  }
  return { look: 'mid', act: { kind: 'sit', until: beat + 40 + Math.floor(chance(beat, 7) * 60) } }
}

const SITTING = ['gbbbbg', 'GGbbGG'] as const

export type Pose = { rows: readonly string[]; x: number; y: number }

// Klatka orka: piksele i ich lewy górny róg. `null`, gdy Kruxa nie widać.
export function poseOf(me: Walker, mood: KruxMood, beat: number): Pose | null {
  const { act } = me
  if (act.kind === 'hide') return null
  const age = 'at' in act ? beat - act.at : 0
  let rows: readonly string[] = walkerRows(act.kind === 'walk' ? me.x : 0, 'Krux', me.look)
  if (act.kind === 'sit' || act.kind === 'nap') rows = [...rows.slice(0, 3), ...SITTING]
  const eyes = act.kind === 'nap' ? 'G' : mood === 'proud' ? 'y' : 'r'
  if (eyes !== 'r') rows = rows.map((row, i) => (i === 1 ? row.replaceAll('r', eyes) : row))
  const y = act.kind === 'hop' ? me.y - ([0, 2, 3, 3, 2, 0][age] ?? 0) : me.y
  // Wychodzi zza linijki i za nią się chowa: widać tylko to, co ponad nią.
  if (act.kind === 'rise') rows = rows.slice(0, Math.min(rows.length, age + 1))
  if (act.kind === 'sink') rows = rows.slice(0, Math.max(0, rows.length - 2 * (age + 1)))
  return rows.length === 0 ? null : { rows, x: me.x, y: y - rows.length }
}

// Ten sam Krux w drobnych znakach: `rows` w drobnej siatce, `y` na siatce komórek. O pół komórki
// drobna twarz się nie przesuwa, bo w komórce zebrałby się trzeci kolor.
export function finePoseOf(me: Walker, mood: KruxMood, beat: number): Pose | null {
  const { act } = me
  if (act.kind === 'hide') return null
  const age = 'at' in act ? beat - act.at : 0
  const isAsleep = act.kind === 'nap'
  const stance: FineStance = act.kind === 'sit' || isAsleep ? 'sit' : act.kind === 'leap' || act.kind === 'hop' ? 'leap' : act.kind === 'walk' && me.x % 2 !== 0 ? 'together' : 'apart'
  let rows = fineStance(stance, { look: isAsleep ? 'shut' : me.look, eye: mood === 'proud' ? 'y' : 'r', frown: mood === 'grumpy' && !isAsleep, mouth: isAsleep ? 'slit' : 'shut' })
  const y = act.kind === 'hop' ? me.y - ([0, 2, 4, 4, 2, 0][age] ?? 0) : me.y
  if (act.kind === 'rise') rows = rows.slice(0, CELL_H * Math.ceil((age + 1) / 2))
  if (act.kind === 'sink') rows = rows.slice(0, Math.max(0, rows.length - CELL_H * (age + 1)))
  return rows.length === 0 ? null : { rows, x: me.x, y: 2 * Math.round((y - rows.length / 2) / 2) }
}

// `told`: ostatni meldunek o ograniczonym ruchu; przy `true` płótno jest puste i stoi. `waits`: jak w propsach.
type SpacerState = { me: Walker; beat: number; told: boolean; waits: boolean }

const Spacer: ClientModule<SpacerProps, SpacerState> = (props, surface) => {
  const start = props.outing * OUTING_FRAMES
  const state = surface.state ?? { me: firstWalker(start), beat: start, told: surface.isMotionReduced, waits: props.waits }
  // O bezruchu z systemu wie tylko powierzchnia: hook dowiaduje się od płótna i stawia Kruxa w kuźni.
  const isNews = surface.state === undefined || state.told !== surface.isMotionReduced
  if (isNews) surface.post({ isMotionReduced: surface.isMotionReduced })
  if (surface.state === undefined) {
    let beat = start
    let shapes = ''
    let world = worldOf([], 0, 0)
    surface.every(FRAME_MS, () => {
      const now = surface.state
      if (now === undefined || now.told) return
      // Droga z kuźni liczy się od chwili, gdy z niej wyszedł.
      if (now.waits) {
        if (now.me.act.kind !== 'hide') surface.setState({ ...now, me: firstWalker(beat) })
        return
      }
      // Gdy nikt nie patrzy na okno, Krux kończy ruch i staje. Z kuźni wychodzi i wtedy: w pasie go już nie ma.
      const { kind } = now.me.act
      if (!surface.isWindowFocused && (kind === 'stand' || kind === 'sit' || kind === 'nap')) return
      beat += 1
      const seen = JSON.stringify([surface.columns, surface.rows, surface.beneath])
      if (seen !== shapes) {
        shapes = seen
        world = worldOf(surface.beneath, surface.columns, surface.rows, props.fine ? FINE_BODY : BODY)
      }
      const me = stepWalker(now.me, world, beat)
      if (me !== now.me) surface.setState({ ...now, me, beat })
    })
  }
  if (isNews || state.waits !== props.waits) surface.setState({ ...state, told: surface.isMotionReduced, waits: props.waits })
  const pose = surface.isMotionReduced || props.waits ? null : (props.fine ? finePoseOf : poseOf)(state.me, props.mood, state.beat)
  const body = props.fine ? FINE_BODY : BODY
  surface.onPointer(event => {
    const now = surface.state
    if (event.type !== 'down' || now === undefined || now.me.act.kind === 'hide') return
    const y = event.y * 2
    if (event.x >= now.me.x - 1 && event.x <= now.me.x + body.wide && y <= now.me.y + 1 && y >= now.me.y - body.tall - 4) surface.setState({ ...now, me: { ...now.me, poked: true } })
  })
  const { Box } = surface.elements
  return Box({ width: '100%', height: '100%', children: pose === null ? [] : [props.blocks ? deskOrc(pose, surface) : props.fine ? octantOrc(pose, surface) : cellOrc(pose, surface)] })
}

// Terminal: półbloki, więc rysunek zaczyna się na pełnej komórce.
function cellOrc(pose: Pose, surface: ClientSurface<SpacerState>): RenderElement {
  // Nad górną krawędzią płótna wiersze ucina sam rysunek: ujemnej komórki nie ma.
  const rows = pose.y < 0 ? pose.rows.slice(-pose.y) : pose.rows
  const y = Math.max(0, pose.y)
  const grid = y % 2 === 0 ? rows : ['.'.repeat(BODY.wide), ...rows]
  return textOrc(runsOf(grid, 1), Math.floor(y / 2), pose.x, surface)
}

// Terminal z oktantami. W skoku tuż pod górną krawędzią płótna głowa wychodzi poza nie.
function octantOrc(pose: Pose, surface: ClientSurface<SpacerState>): RenderElement {
  return textOrc(octantRuns(pose.y < 0 ? pose.rows.slice(-pose.y * 2) : pose.rows, FINE_COLORS), Math.max(0, pose.y) / 2, pose.x, surface)
}

function textOrc(lines: readonly Run[][], top: number, left: number, { elements: { Box, Text } }: ClientSurface<SpacerState>): RenderElement {
  return Box({
    position: 'absolute',
    top,
    left,
    flexDirection: 'column',
    children: lines.map(runs => Box({ flexDirection: 'row', height: 1, children: runs.map(run => Text({ ...(run.color ? { color: run.color } : {}), ...(run.backgroundColor ? { backgroundColor: run.backgroundColor } : {}), children: [run.text] })) })),
  })
}

// Desktop: drobny Krux z prostokątów, jeden na każdy poziomy ciąg koloru, przedłużony w dół, póki kolor się powtarza.
export function blocksOf(rows: readonly string[]): { x: number; y: number; width: number; height: number; cell: string }[] {
  const blocks: { x: number; y: number; width: number; height: number; cell: string }[] = []
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      const cell = row[x]!
      let end = x + 1
      while (row[end] === cell) end += 1
      if (cell !== '.') {
        const above = blocks.find(block => block.cell === cell && block.x === x && block.width === end - x && block.y + block.height === y)
        if (above === undefined) blocks.push({ x, y, width: end - x, height: 1, cell })
        else above.height += 1
      }
      x = end
    }
  })
  return blocks
}

function deskOrc(pose: Pose, { elements: { Box } }: ClientSurface<SpacerState>): RenderElement {
  return Box({
    position: 'absolute',
    top: pose.y / 2,
    left: pose.x,
    width: FINE_BODY.wide,
    height: pose.rows.length / CELL_H,
    children: blocksOf(pose.rows).map(block => Box({ position: 'absolute', top: block.y / CELL_H, left: block.x / CELL_W, width: block.width / CELL_W, height: block.height / CELL_H, backgroundColor: FINE_COLORS[block.cell]! })),
  })
}

export default Spacer
