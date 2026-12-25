// Szyb (tryby `spacer` i `czat`, terminal na pełnym ekranie): pomosty i drabiny w wolnym pasie obok
// odpowiedzi, od kuźni po górę okna. W spoczynku Krux po nich łazi. Płótno leży pod interfejsem
// (`Client` w `Underlay`), więc tekst zawsze wygrywa: deski i orka widać tylko w pustych komórkach.
// Gdzie stoi tekst, płótno nie wie, dlatego trzyma się pasa, który zostawia `czat`.

import type { ClientModule } from 'claude-code'
import type { KruxMood } from '../types'
import { PALETTE, UNDERLAY } from './palette'
import { BODY, OUTING_FRAMES, chance, facing, firstWalker, poseOf, type Pose, type Walker } from './spacer'
import { FRAME_MS, runsOf } from './sprites'

export type ShaftProps = {
  // Stałe przez całe życie płótna: inny rozmiar to inne deski, więc i nowe płótno (`key` w `register.ts`).
  columns: number
  rows: number
  mood: KruxMood
  // Jasny motyw terminala: te same deski w jasnych kolorach.
  light: boolean
  // Która to tura: nowe płótno prowadzi Kruxa inną drogą niż poprzednie, a stare mówi, że dalej stoi.
  outing: number
  // Kruxa tu nie ma: stoi w kuźni. Pomosty zostają.
  waits: boolean
}

// Węższy pas nie mieści orka obok drabiny, niższy drugiego pomostu, a szerszy robi z pomostu pokład.
export const SHAFT_MIN = { columns: 14, rows: 11 } as const
export const SHAFT_MAX_COLUMNS = 26
// Piksele od pomostu do pomostu: ork i drugie tyle powietrza.
const STOREY = 12
const LADDER = 4
const NAP_AFTER = 400
const NAP_FRAMES = 260

// Pomost: wiersz pikseli z deską, na której stoją stopy, i kolumny deski od `from` do `to`, bez niej.
export type Floor = { y: number; from: number; to: number }
// `ladders[k]`: lewa kolumna drabiny z pomostu `k` na następny.
export type Shaft = { floors: readonly Floor[]; ladders: readonly number[] }

// Od dołu. Drabiny stoją na przemian z prawej i z lewej, więc droga w górę idzie zakosami przez pomosty.
export function shaftOf(columns: number, rows: number): Shaft {
  const low = rows * 2 - 1
  const count = Math.max(1, Math.floor((low - BODY - 2) / STOREY) + 1)
  return {
    floors: Array.from({ length: count }, (_, k) => ({ y: low - k * STOREY, from: k % 2 === 0 ? 0 : 2, to: k % 2 === 0 ? columns - 2 : columns })),
    ladders: Array.from({ length: count - 1 }, (_, k) => (k % 2 === 0 ? columns - LADDER - 3 : 3)),
  }
}

export function shaftGrid(columns: number, rows: number, pose: Pose | null): string[] {
  const { floors, ladders } = shaftOf(columns, rows)
  const grid = Array.from({ length: rows * 2 }, () => Array.from({ length: columns }, () => '.'))
  const put = (x: number, y: number, cell: string) => { if (cell !== '.' && grid[y]?.[x] !== undefined) grid[y]![x] = cell }
  ladders.forEach((x, k) => {
    for (let y = floors[k + 1]!.y; y < floors[k]!.y; y += 1) {
      const isRung = (floors[k]!.y - y) % 3 === 0
      for (let i = 0; i < LADDER; i += 1) if (isRung || i === 0 || i === LADDER - 1) put(x + i, y, 'x')
    }
  })
  for (const { y, from, to } of floors) for (let x = from; x < to; x += 1) put(x, y, x % 7 === 3 ? 'x' : 'E')
  pose?.rows.forEach((row, dy) => [...row].forEach((cell, dx) => put(pose.x + dx, pose.y + dy, cell)))
  return grid.map(row => row.join(''))
}

// `climb`: drabiną do deski `to`; `goal`: dokąd idzie, choćby przez kilka pomostów.
export type Climber = Omit<Walker, 'act'> & { act: Walker['act'] | { kind: 'climb'; to: number }; goal: { floor: number; x: number } }

export function firstClimber(beat: number): Climber {
  return { ...firstWalker(beat), goal: { floor: 0, x: 0 } }
}

// Jedna klatka życia. Ten sam obiekt z powrotem znaczy: nic się nie zmieniło, nie rysuj.
export function stepClimber(me: Climber, shaft: Shaft, beat: number): Climber {
  const { act } = me
  const place = (floor: Floor, salt: number) => floor.from + Math.floor(chance(beat, salt) * (floor.to - floor.from - BODY + 1))
  if (act.kind === 'hide') return beat < act.until ? me : { ...me, x: place(shaft.floors[0]!, 1), y: shaft.floors[0]!.y, act: { kind: 'rise', at: beat } }
  if (act.kind === 'rise') return beat - act.at < BODY ? { ...me } : { ...me, act: { kind: 'stand', until: beat + 6 } }
  if (act.kind === 'walk') return me.x === act.to ? { ...me, ...nextLeg(me, shaft, beat) } : { ...me, x: me.x + Math.sign(act.to - me.x), look: facing(me.x, act.to) }
  if (act.kind === 'climb') return me.y === act.to ? { ...me, ...nextLeg(me, shaft, beat) } : { ...me, y: me.y + Math.sign(act.to - me.y) }
  if ('until' in act && beat < act.until) return me
  // W ciszy drzemie, a między drzemkami idzie na inny pomost.
  if (beat - me.awake > NAP_AFTER && act.kind !== 'nap') return { ...me, look: 'mid', act: { kind: 'nap', until: beat + NAP_FRAMES } }
  const floor = (shaft.floors.findIndex(({ y }) => y === me.y) + 1 + Math.floor(chance(beat, 3) * (shaft.floors.length - 1))) % shaft.floors.length
  const goal = { floor, x: place(shaft.floors[floor]!, 4) }
  return { ...me, goal, ...nextLeg({ ...me, goal }, shaft, beat) }
}

// Następny odcinek drogi: pomostem pod drabinę, drabiną na sąsiedni pomost, a u celu siada i patrzy na
// rozmowę.
function nextLeg({ x, y, goal }: Climber, { floors, ladders }: Shaft, beat: number): Pick<Climber, 'act' | 'look'> {
  const here = floors.findIndex(floor => floor.y === y)
  const next = here + Math.sign(goal.floor - here)
  if (next === here && x === goal.x) return { look: 'left', act: { kind: 'sit', until: beat + 40 + Math.floor(chance(beat, 7) * 60) } }
  const to = next === here ? goal.x : ladders[Math.min(here, next)]! - 1
  return x === to ? { look: 'mid', act: { kind: 'climb', to: floors[next]!.y } } : { look: facing(x, to), act: { kind: 'walk', to } }
}

// Na drabinie tyłem do okna: raz wyżej jedna ręka, raz druga.
const CLIMBING = [
  ['g.ggg.', 'gggggg', '.gggg.', '.bbbbg', '.GG.G.', '.G....'],
  ['.ggg.g', 'gggggg', '.gggg.', 'gbbbb.', '.G.GG.', '....G.'],
] as const

function climberPose({ act, ...me }: Climber, mood: KruxMood, beat: number): Pose | null {
  return act.kind === 'climb' ? { rows: CLIMBING[Math.floor(me.y / 2) % 2]!, x: me.x, y: me.y - BODY } : poseOf({ ...me, act }, mood, beat)
}

type ShaftState = { me: Climber; beat: number; waits: boolean; outing: number }

const ShaftArt: ClientModule<ShaftProps, ShaftState> = (props, surface) => {
  const { columns, rows, waits, outing } = props
  const start = outing * OUTING_FRAMES
  const state = surface.state ?? { me: firstClimber(start), beat: start, waits, outing }
  // Czy silnik w ogóle rysuje tę warstwę, wie tylko płótno, więc mówi to w każdej turze od nowa. Bez
  // meldunku Krux chodzi po dole rozmowy.
  if (surface.state?.outing !== outing) surface.post({ isUp: true })
  if (surface.state === undefined) {
    const shaft = shaftOf(columns, rows)
    let { me, beat } = state
    surface.every(FRAME_MS, () => {
      const now = surface.state
      if (now === undefined) return
      const { kind } = me.act
      if (!now.waits && !surface.isWindowFocused && (kind === 'stand' || kind === 'sit' || kind === 'nap')) return
      beat += 1
      // Droga z kuźni liczy się od chwili, gdy z niej wyszedł.
      me = now.waits ? firstClimber(beat) : stepClimber(me, shaft, beat)
      const isHidden = me.act.kind === 'hide' && now.me.act.kind === 'hide'
      if (me !== now.me && !isHidden) surface.setState({ ...now, me, beat })
    })
  }
  if (surface.state === undefined || state.waits !== waits || state.outing !== outing) surface.setState({ ...state, waits, outing })
  const { Box, Text } = surface.elements
  const grid = shaftGrid(columns, rows, waits ? null : climberPose(state.me, props.mood, state.beat))
  const { E, x } = UNDERLAY[props.light ? 'light' : 'dark']
  return Box({
    flexDirection: 'column',
    children: runsOf(grid, 1, { ...PALETTE, E: E!, x: x! }).map((runs, y) => Box({
      key: `row-${y}`,
      flexDirection: 'row',
      children: runs.map(run => Text({ ...(run.color === undefined ? {} : { color: run.color }), ...(run.backgroundColor === undefined ? {} : { backgroundColor: run.backgroundColor }), children: [run.text] })),
    })),
  })
}

export default ShaftArt
