// Spacer (tryb `spacer`): Krux wychodzi z kuźni i chodzi po dole rozmowy. Płótno pływa nad tekstem
// (`Client` w `BesidePrompt`), a silnik podaje mu prostokąty wszystkiego, co leży pod spodem
// (`surface.beneath`): linijki to półki, po których Krux chodzi, a jego ciało staje tylko tam, gdzie
// tekstu nie ma. Gdy tekst zabierze mu miejsce, przeskakuje w wolne albo chowa się za linijkę.
// Zna same kształty, treści wiadomości nie widzi. Płótno rysuje powierzchnia, bez `$`.

import type { Beneath, ClientModule, ClientSurface, RenderElement } from 'claude-code'
import type { KruxMood } from '../types'
import { FRAME_MS, PALETTE, runsOf, walkerRows } from './sprites'
import { calmed } from './stage'

// Jedna reakcja: rosnący numer i czy było się z czego cieszyć. `null` przed pierwszą.
export type StrollCue = { id: number; happy: boolean } | null

export type SpacerProps = {
  working: boolean
  mood: KruxMood
  cue: StrollCue
  still: boolean
  // Powierzchnia rysuje ułamki komórek (Desktop): piksele to prostokąty, bo półbloki mają tam przerwy.
  fine: boolean
}

// Mniejsze płótno nie mieści orka z zapasem na skok.
export const SPACER_MIN = { columns: 16, rows: 4 } as const

// Piksel ma szerokość komórki i pół jej wysokości; `y` to dolna krawędź stóp.
export const BODY = 6
const REACH_X = 18
const REACH_UP = 10
// Ile pikseli linijka może uciec w górę naraz, żeby Krux pojechał razem z nią.
const RIDE = 8
const NAP_AFTER = 200
const NAP_FRAMES = 260
const HOP_FRAMES = 6
const CHEER_FRAMES = 2 * HOP_FRAMES
const STOMP_FRAMES = 8
const POKES = 3
const SULK_FRAMES = 100

export type Spot = { x: number; y: number }
// Odcinek, na którym Krux może stać: lewa krawędź ciała od `from` do `to`.
export type Ledge = { y: number; from: number; to: number }
export type World = { ledges: readonly Ledge[]; blocked: (x: number, y: number) => boolean }

type Act =
  | { kind: 'hide'; until: number }
  | { kind: 'rise'; at: number }
  | { kind: 'sink'; at: number }
  | { kind: 'stand' | 'sit' | 'nap'; until: number }
  | { kind: 'walk'; to: number }
  | { kind: 'leap'; at: number; from: Spot; to: Spot; length: number }
  | { kind: 'hop'; at: number }
  | { kind: 'cheer'; at: number }
  | { kind: 'stomp'; at: number }

export type Walker = Spot & {
  act: Act
  look: 'left' | 'right' | 'mid'
  // Ostatnia klatka z robotą: od niej liczy się cisza do drzemki.
  awake: number
  cue: number
  pokes: number
  // Kliknięcie czeka na najbliższą klatkę.
  poked: boolean
}

export type Input = Pick<SpacerProps, 'working' | 'cue'>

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

export function worldOf(beneath: readonly Beneath[], columns: number, rows: number): World {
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
  for (let y = BODY; y <= tall; y += 1) {
    let from = -1
    for (let x = 0; x <= wide - BODY + 1; x += 1) {
      const stands = x <= wide - BODY && holds(blocked, x, y, tall) && isClear(blocked, x, y)
      if (stands && from < 0) from = x
      if (!stands && from >= 0) {
        ledges.push({ y, from, to: x - 1 })
        from = -1
      }
    }
  }
  return { ledges, blocked }
}

// Podparcie: dół płótna albo coś pod co najmniej połową stóp.
function holds(blocked: World['blocked'], x: number, y: number, tall: number): boolean {
  if (y === tall) return true
  let under = 0
  for (let dx = 0; dx < BODY; dx += 1) if (blocked(x + dx, y)) under += 1
  return under * 2 >= BODY
}

function isClear(blocked: World['blocked'], x: number, y: number): boolean {
  for (let dy = 1; dy <= BODY; dy += 1) for (let dx = 0; dx < BODY; dx += 1) if (blocked(x + dx, y - dy)) return false
  return true
}

function ledgeAt(world: World, { x, y }: Spot): Ledge | undefined {
  return world.ledges.find(ledge => ledge.y === y && x >= ledge.from && x <= ledge.to)
}

// Los z klatki: ta sama klatka daje ten sam wybór, więc test powtarza spacer.
function chance(beat: number, salt: number): number {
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
    for (let dy = 1; dy <= BODY; dy += 1) for (let dx = 0; dx < BODY; dx += 1) if (y - dy >= 0 && world.blocked(x + dx, y - dy)) return false
  }
  return true
}

function facing(from: number, to: number): Walker['look'] {
  return to < from ? 'left' : to > from ? 'right' : 'mid'
}

export function firstWalker(beat: number): Walker {
  return { x: 0, y: 0, act: { kind: 'hide', until: beat }, look: 'mid', awake: beat, cue: 0, pokes: 0, poked: false }
}

// Jedna klatka życia. Ten sam obiekt z powrotem znaczy: nic się nie zmieniło, nie rysuj.
export function stepWalker(given: Walker, world: World, input: Input, beat: number): Walker {
  let me = input.working ? { ...given, awake: beat } : given
  const { act } = me
  if (act.kind === 'hide') {
    if (me.poked) me = { ...me, poked: false }
    if (beat < act.until || world.ledges.length === 0) return same(given, me)
    // Wychodzi najniżej, jak się da, w losowym miejscu: tam najmniej przeszkadza.
    const low = world.ledges.reduce((best, ledge) => (ledge.y > best.y || (ledge.y === best.y && ledge.to - ledge.from > best.to - best.from) ? ledge : best))
    return { ...me, x: low.from + Math.floor(chance(beat, 1) * (low.to - low.from + 1)), y: low.y, look: 'mid', pokes: 0, cue: input.cue?.id ?? me.cue, act: { kind: 'rise', at: beat } }
  }
  if (act.kind === 'sink') return beat - act.at < BODY / 2 ? { ...me } : { ...me, act: { kind: 'hide', until: beat + (me.pokes >= POKES ? SULK_FRAMES : 6) } }
  if (act.kind === 'leap') {
    if (beat - act.at < act.length) return { ...me, ...flight(act.from, act.to, (beat - act.at) / act.length) }
    return { ...me, ...act.to, act: { kind: 'stand', until: beat + 3 } }
  }
  // Grunt spod nóg: linijka przewinęła się w górę, zniknęła albo tekst wszedł na Kruxa.
  if (ledgeAt(world, me) === undefined) return { ...me, ...rescue(me, world, beat) }
  if (act.kind === 'rise') return beat - act.at < BODY ? { ...me } : { ...me, act: { kind: 'stand', until: beat + 6 } }
  if (me.poked) {
    const pokes = me.pokes + 1
    return { ...me, poked: false, pokes, look: 'mid', act: pokes >= POKES ? { kind: 'sink', at: beat } : { kind: 'hop', at: beat } }
  }
  if (input.cue !== null && input.cue.id !== me.cue) return { ...me, cue: input.cue.id, look: 'mid', act: { kind: input.cue.happy ? 'cheer' : 'stomp', at: beat } }
  if (act.kind === 'walk') {
    if (me.x === act.to) return { ...me, act: { kind: 'stand', until: beat + 4 + Math.floor(chance(beat, 2) * 10) } }
    const x = me.x + Math.sign(act.to - me.x)
    // Koniec półki przyszedł bliżej, niż był na początku marszu.
    return ledgeAt(world, { x, y: me.y }) === undefined ? { ...me, act: { kind: 'stand', until: beat + 6 } } : { ...me, x, look: facing(me.x, act.to) }
  }
  if (act.kind === 'hop' || act.kind === 'cheer' || act.kind === 'stomp') {
    const length = act.kind === 'hop' ? HOP_FRAMES : act.kind === 'cheer' ? CHEER_FRAMES : STOMP_FRAMES
    return beat - act.at < length ? { ...me } : { ...me, act: { kind: 'stand', until: beat + 6 } }
  }
  // Robota budzi z drzemki.
  if (beat < act.until && !(act.kind === 'nap' && input.working)) return same(given, me)
  return { ...me, ...decide(me, world, input, beat) }
}

// Sama liczba czuwania nie zmienia rysunku, ale musi zostać zapisana, zanim cisza się zacznie.
function same(given: Walker, me: Walker): Walker {
  return me.awake - given.awake < 20 && me.poked === given.poked ? given : me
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

function decide(me: Walker, world: World, input: Input, beat: number): Partial<Walker> {
  const quiet = beat - me.awake
  // W ciszy drzemie, a między drzemkami robi jeden mały ruch.
  if (!input.working && quiet > NAP_AFTER && me.act.kind !== 'nap') return { look: 'mid', act: { kind: 'nap', until: beat + NAP_FRAMES } }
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
  if (!input.working) return { look: 'mid', act: { kind: 'sit', until: beat + 40 + Math.floor(chance(beat, 7) * 60) } }
  return { look: chance(beat, 8) < 0.5 ? 'left' : 'right', act: { kind: 'stand', until: beat + 6 + Math.floor(chance(beat, 9) * 14) } }
}

const SITTING = ['.gggg.', 'grggrg', '.tggt.', 'gbbbbg', 'GGbbGG'] as const

export type Pose = { rows: readonly string[]; x: number; y: number }

// Klatka orka: piksele i ich lewy górny róg. `null`, gdy Kruxa nie widać.
export function poseOf(me: Walker, mood: KruxMood, beat: number): Pose | null {
  const { act } = me
  if (act.kind === 'hide') return null
  const age = 'at' in act ? beat - act.at : 0
  const moving = act.kind === 'walk' || act.kind === 'stomp'
  let rows: readonly string[] = act.kind === 'sit' || act.kind === 'nap' ? SITTING : walkerRows(act.kind === 'walk' ? me.x : moving ? age : 0, 'Krux', me.look)
  let y = me.y
  const eyes = act.kind === 'nap' || (act.kind === 'stomp' && age % 4 < 2) ? 'G' : act.kind === 'cheer' || mood === 'proud' ? 'y' : 'r'
  if (eyes !== 'r') rows = rows.map((row, i) => (i === 1 ? row.replaceAll('r', eyes) : row))
  if (act.kind === 'hop') y -= [0, 2, 3, 3, 2, 0][age] ?? 0
  if (act.kind === 'cheer') {
    y -= [0, 2, 3, 3, 2, 0][age % HOP_FRAMES] ?? 0
    // Ręce w górę: z boków fartucha idą nad barki.
    rows = rows.map((row, i) => (i === 3 ? row.replace(/^g(b+)g$/u, '.$1.') : i === 2 ? row.replace(/^\.(.*)\.$/u, 'g$1g') : row))
  }
  // Wychodzi zza linijki i za nią się chowa: widać tylko to, co ponad nią.
  if (act.kind === 'rise') rows = rows.slice(0, Math.min(rows.length, age + 1))
  if (act.kind === 'sink') rows = rows.slice(0, Math.max(0, rows.length - 2 * (age + 1)))
  return rows.length === 0 ? null : { rows, x: me.x, y: y - rows.length }
}

type SpacerState = { me: Walker; beat: number; input: Input; still: boolean; told: boolean }

const Spacer: ClientModule<SpacerProps, SpacerState> = (given, surface) => {
  const props = calmed(given, surface)
  const input: Input = { working: props.working, cue: props.cue }
  const state = surface.state ?? { me: { ...firstWalker(0), cue: props.cue?.id ?? 0 }, beat: 0, input, still: props.still, told: surface.isMotionReduced }
  // O bezruchu z systemu wie tylko powierzchnia: hook dowiaduje się od płótna i stawia Kruxa w kuźni.
  if (surface.state === undefined || state.told !== surface.isMotionReduced) surface.post({ isMotionReduced: surface.isMotionReduced })
  if (surface.state === undefined) {
    let beat = 0
    let shapes = ''
    let world = worldOf([], 0, 0)
    surface.every(FRAME_MS, () => {
      const now = surface.state
      if (now === undefined || now.still || !surface.isWindowFocused) return
      beat += 1
      const seen = JSON.stringify([surface.columns, surface.rows, surface.beneath])
      if (seen !== shapes) {
        shapes = seen
        world = worldOf(surface.beneath, surface.columns, surface.rows)
      }
      const me = stepWalker(now.me, world, now.input, beat)
      if (me !== now.me) surface.setState({ ...now, me, beat })
    })
  }
  if (surface.state === undefined || state.told !== surface.isMotionReduced || state.still !== props.still || state.input.working !== input.working || state.input.cue?.id !== input.cue?.id) {
    surface.setState({ ...state, input, still: props.still, told: surface.isMotionReduced })
  }
  const pose = props.still ? null : poseOf(state.me, props.mood, state.beat)
  surface.onPointer(event => {
    const now = surface.state
    if (event.type !== 'down' || now === undefined || now.me.act.kind === 'hide') return
    const y = event.y * 2
    if (event.x >= now.me.x - 1 && event.x <= now.me.x + BODY && y <= now.me.y + 1 && y >= now.me.y - BODY - 4) surface.setState({ ...now, me: { ...now.me, poked: true } })
  })
  const { Box } = surface.elements
  return Box({ width: '100%', height: '100%', children: pose === null ? [] : [props.fine ? fineOrc(pose, surface) : cellOrc(pose, surface)] })
}

// Terminal: półbloki, więc rysunek zaczyna się na pełnej komórce.
function cellOrc(pose: Pose, { elements: { Box, Text } }: ClientSurface<SpacerState>): RenderElement {
  // Nad górną krawędzią płótna wiersze ucina sam rysunek: ujemnej komórki nie ma.
  const rows = pose.y < 0 ? pose.rows.slice(-pose.y) : pose.rows
  const y = Math.max(0, pose.y)
  const grid = y % 2 === 0 ? rows : ['.'.repeat(BODY), ...rows]
  return Box({
    position: 'absolute',
    top: Math.floor(y / 2),
    left: pose.x,
    flexDirection: 'column',
    children: runsOf(grid, 1).map(runs => Box({ flexDirection: 'row', height: 1, children: runs.map(run => Text({ ...(run.color ? { color: run.color } : {}), ...(run.backgroundColor ? { backgroundColor: run.backgroundColor } : {}), children: [run.text] })) })),
  })
}

// Desktop: jeden prostokąt na każdy poziomy ciąg koloru, przedłużony w dół, póki kolor się powtarza.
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

function fineOrc(pose: Pose, { elements: { Box } }: ClientSurface<SpacerState>): RenderElement {
  return Box({
    position: 'absolute',
    top: pose.y / 2,
    left: pose.x,
    width: BODY,
    height: pose.rows.length / 2,
    children: blocksOf(pose.rows).map(block => Box({ position: 'absolute', top: block.y / 2, left: block.x, width: block.width, height: block.height / 2, backgroundColor: PALETTE[block.cell]! })),
  })
}

export default Spacer
