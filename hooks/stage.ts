// Warsztat czynności: z czego składa się klatka orka, jak czynność wchodzi, gra i schodzi.
// Czyste funkcje; `sprites.ts` tylko składa z nich scenę, a `acts/*.ts` rysują czynności.

import type { KruxMate } from '../types'

// Prostokąt jednego orka w pikselach. Komórka terminala niesie dwa piksele w pionie.
export const W = 22
export const H = 6

// Klatka: H wierszy, każdy najwyżej W znaków; '.' to przezroczysty piksel, krótszy wiersz dopełnia się kropkami.
export type Frame = readonly string[]

// Czynność. `kit` to rekwizyty na ziemi przed orkiem w stójce, bez orka: nic nie wjeżdża samo,
// ork przynosi je z pokoju (`hooks/forge.ts`), a czynność bez `kit` nie potrzebuje niczego spoza ciała.
// Wejście startuje przy rekwizycie (albo tuż po stójce, `STAND`) i kończy się pozą, z której rusza
// pętla; zejście to wejście puszczone wstecz, więc ork wstaje z szezlonga, a nie znika.
// Oczy to dokładnie dwa piksele 'r' (zamknięte oczy: zero) — humor maluje brwi nad nimi.
// Fartuch to 'b': kumpel dostaje w tym miejscu swój kolor, więc rekwizyty go nie używają.
// `who` zawęża czynność do orków jednego fachu; bez niego gra każdy.
export type Act = {
  name: string
  kit?: Frame
  intro: readonly Frame[]
  length: number
  loop: (t: number, frame: number) => Frame
  who?: readonly ('Krux' | KruxMate)[]
  // Czynność przy ogniu: bez paleniska na podłodze wypada z trasy.
  fire?: true
}

// Stójka: od niej zaczyna się i na niej kończy każda czynność, także marsz na scenę.
export const STAND: Frame = ['.gggg.', 'grggrg', '.tggt.', 'bbbbbb', '.bGGb.', '.G..G.']

// Głowa w trzech wierszach; `look` przesuwa źrenice.
export type Look = 'mid' | 'left' | 'right' | 'shut'
export function head(look: Look = 'mid'): Frame {
  const eyes = { mid: 'grggrg', left: 'rggrgg', right: 'ggrggr', shut: 'gGggGg' }[look]
  return ['.gggg.', eyes, '.tggt.']
}

// Krok w miejscu albo w drodze: ręce przy bokach, nogi na zmianę.
export function walker(step: number, look: Look = 'mid'): Frame {
  return [...head(look), 'gbbbbg', '.bGGb.', step % 2 === 0 ? '.G..G.' : '..GG..']
}

// Warstwa do `draw`: sprite i jego lewy górny róg; punkt w prostokącie orka.
export type Layer = readonly [Frame, number, number]
export type Point = readonly [number, number]

// Pojedynczy piksel jako warstwa: iskra, oko kruka, kropla.
export function at(cell: string, x: number, y: number): Layer {
  return [[cell], x, y]
}

// Odcinek pikseli od `from` do `to` włącznie: trzonek, ręka, żyłka.
export function line(from: Point, to: Point, cell: string): Layer[] {
  const steps = Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1]))
  return Array.from({ length: steps + 1 }, (_, i) => [[cell], lerp(from[0], to[0], i / (steps || 1)), lerp(from[1], to[1], i / (steps || 1))] as Layer)
}

// Pojedyncze piksele jednego koloru w podanych punktach: szlak, kropki znaku.
export function dots(points: readonly Point[], cell: string): Layer[] {
  return points.map(([x, y]) => at(cell, x, y))
}

// Stójka z ręką wyciągniętą w bok na wysokości fartucha.
export function stander(look: Look, arm = ''): Frame {
  return [...head(look), `bbbbbb${arm}`, '.bGGb.', '.G..G.']
}

// Stójka z ręką przed sobą na narzędziu; nogi drepczą, gdy ork przesuwa się za nim.
export function pusher(step: number, arm = 'gg'): Frame {
  return [...head('mid'), `bbbbbb${arm}`, '.bGGb.', step % 2 === 0 ? '.G..G.' : '..GG..']
}

// Przykuc: głowa niżej o piksel, kolana na boki; `arm` jak w `stander`.
export function croucher(look: Look, arm = ''): Frame {
  return ['', ...head(look), `bbbbbb${arm}`, 'GG..GG']
}

// Przykuc z dłonią przed sobą: ognisko, strumień, rysunek w piachu.
export const SQUAT: Frame = croucher('mid', 'g')

// Bez pokoju nie ma skąd przynieść: rekwizyt wysuwa się spod orka na swoje miejsce.
const PULL = [-14, -11, -8, -6, -4, -2, -1] as const

// Rekwizyt sięgający dalej niż `PULL` chowa: zaczyna o krok wcześniej, z prawą krawędzią za orkiem,
// więc nic z niego nie stoi obok orka od pierwszej klatki.
const pulls = new WeakMap<Frame, readonly number[]>()

function pullOf(kit: Frame): readonly number[] {
  const known = pulls.get(kit)
  if (known !== undefined) return known
  const reach = Math.max(0, ...kit.map(row => row.replace(/\.+$/u, '').length))
  const hidden = STAND[0]!.length - reach
  const pull = hidden < PULL[0] ? [hidden, ...PULL] : PULL
  pulls.set(kit, pull)
  return pull
}

// Marsz od stójki do x, piksel na klatkę, między rekwizytami; `held` niesie przy prawej dłoni.
export function stroll(to: number, props: readonly Layer[], held: Frame = []): Frame[] {
  return Array.from({ length: to }, (_, i) => draw(...props, [walker(i, 'right'), i + 1, 0], [held, i + 7, 2]))
}

type Canvas = string[][]

function canvas(): Canvas {
  const c: Canvas = []
  for (let y = 0; y < H; y += 1) c.push(new Array<string>(W).fill('.'))
  return c
}

function put(c: Canvas, x: number, y: number, cell: string): void {
  const X = Math.round(x)
  const Y = Math.round(y)
  if (X >= 0 && X < W && Y >= 0 && Y < H) c[Y]![X] = cell
}

// Nakłada sprite od (x, y); '.' w sprite niczego nie zasłania.
function stamp(c: Canvas, sprite: Frame, x = 0, y = 0): Canvas {
  for (let dy = 0; dy < sprite.length; dy += 1) {
    const row = sprite[dy]!
    for (let dx = 0; dx < row.length; dx += 1) if (row[dx] !== '.') put(c, x + dx, y + dy, row[dx]!)
  }
  return c
}

// Warstwy od spodu do wierzchu, każda jako [sprite, x, y].
export function draw(...layers: readonly Layer[]): Frame {
  const c = canvas()
  for (const [sprite, x, y] of layers) stamp(c, sprite, x, y)
  return c.map(row => row.join(''))
}

// Pośrednie położenie: t w [0, 1].
export function lerp(from: number, to: number, t: number): number {
  return Math.round(from + (to - from) * Math.min(1, Math.max(0, t)))
}

// Trójkątna fala 0 → n → 0 o okresie 2n: ruch tam i z powrotem bez skoku.
export function pingPong(t: number, n: number): number {
  const p = t % (2 * n)
  return p <= n ? p : 2 * n - p
}

// Deterministyczny szum: ta sama klatka zawsze daje ten sam ogień.
export function noise(frame: number, x: number, y: number): number {
  let n = (frame * 374761393 + x * 668265263 + y * 2147483647) >>> 0
  n = Math.imul(n ^ (n >>> 13), 1274126177) >>> 0
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

// Płomień w danym pikselu; `y` liczy od dołu ognia: 0 żar, wyżej iskry.
export function flame(frame: number, x: number, up: number): string {
  const heat = noise(frame, x, up)
  if (up === 0) return heat < 0.55 ? 'R' : 'o'
  if (up === 1) return heat < 0.35 ? 'o' : heat < 0.6 ? 'y' : heat < 0.8 ? 'R' : '.'
  return heat < 0.3 ? 'y' : heat < 0.45 ? 'o' : '.'
}

// Ognisko z polan od `x - 1`, płomień trzy piksele szeroki i `size` wysoki; ujemny `size` — bez polan.
export function bonfire(x: number, frame: number, size: number): Layer[] {
  const cells: Layer[] = size >= 0 ? [[['xxxxx', '.x.x.'], x - 1, 4]] : []
  for (let up = 0; up < size; up += 1) {
    for (let dx = 0; dx < 3; dx += 1) {
      const cell = flame(frame, dx, up)
      if (cell !== '.') cells.push([[cell], x + dx, 3 - up])
    }
  }
  return cells
}

// ——— Oś czasu sceny ———
// Trasa to kolejne odcinki: każdy gra jedną czynność przez około `frames` klatek,
// stójka → wejście → pętla × k → zejście, potem następny odcinek. Trasa roboty krąży,
// trasa czekania idzie tylko naprzód i kończy się odcinkiem bez końca.

export type Leg = { act: Act; frames: number }

// Gest wiercenia: na chwilę zmienia bieżącą pozę pętli, nie puszcza rekwizytu ani nie zatrzymuje
// pętli, więc po geście nic nie przeskakuje. `apply` dostaje pozę i krok gestu; klatka zostaje
// w zasadach czynności.
export type Gesture = {
  name: string
  who?: readonly ('Krux' | KruxMate)[]
  length: number
  apply: (rows: Frame, t: number) => Frame
}

// `gestures` grają na początku co `every`-tego obiegu pętli; `seed` wybiera który.
export type Route = { legs: readonly Leg[]; cyclic: boolean; gestures: readonly Gesture[]; every: number; seed: number }

type Spot = { leg: number; act: Act; phase: 'stand' | 'intro' | 'loop' | 'outro'; i: number }

const entries = new WeakMap<Act, readonly Frame[]>()

// Cała droga od stójki do pętli: rekwizyt spod orka, rekwizyt na ziemi, wejście.
export function entryOf(act: Act): readonly Frame[] {
  const known = entries.get(act)
  if (known !== undefined) return known
  const { kit } = act
  const entry = kit === undefined ? act.intro : [...[...pullOf(kit), 0].map(dx => draw([kit, dx, 0], [STAND, 0, 0])), ...act.intro]
  entries.set(act, entry)
  return entry
}

// Krok, w którym ork stoi przy rekwizycie na ziemi; 0, gdy rekwizytu nie ma.
export function kitLead(act: Act): number {
  return act.kit === undefined ? 0 : pullOf(act.kit).length + 1
}

function loopsOf(leg: Leg): number {
  if (leg.frames === Infinity) return Infinity
  return Math.max(1, Math.round((leg.frames - 1 - 2 * entryOf(leg.act).length) / leg.act.length))
}

function totalOf(leg: Leg): number {
  return 1 + 2 * entryOf(leg.act).length + loopsOf(leg) * leg.act.length
}

// Odcinki po kolei od czynności `start`, każdy po `frames` klatek.
export function rotation(acts: readonly Act[], start: number, frames: number): Leg[] {
  const first = Math.abs(Math.trunc(start)) % acts.length
  return acts.map((_, j) => ({ act: acts[(first + j) % acts.length]!, frames }))
}

function spotOf(route: Route, step: number): Spot {
  const { legs } = route
  const period = legs.reduce((sum, leg) => sum + totalOf(leg), 0)
  let t = route.cyclic ? ((step % period) + period) % period : Math.max(0, step)
  let k = 0
  while (k < legs.length - 1 && t >= totalOf(legs[k]!)) t -= totalOf(legs[k++]!)
  const act = legs[k]!.act
  const n = entryOf(act).length
  const loops = loopsOf(legs[k]!) * act.length
  // Trasa naprzód kończy się na ostatnim odcinku: po jego czasie pętla gra dalej.
  if (!route.cyclic && k === legs.length - 1 && t >= totalOf(legs[k]!)) return { leg: k, act, phase: 'loop', i: t - 1 - n }
  if (t === 0) return { leg: k, act, phase: 'stand', i: 0 }
  if (t <= n) return { leg: k, act, phase: 'intro', i: t - 1 }
  if (t <= n + loops) return { leg: k, act, phase: 'loop', i: t - 1 - n }
  return { leg: k, act, phase: 'outro', i: t - 1 - n - loops }
}

// Gest w kroku `i` pętli: na początku co `every`-tego obiegu, gdy do końca pętli
// starczy klatek. Odcinek bez końca też się wierci.
function gestureAt(route: Route, spot: Spot): { gesture: Gesture; t: number } | null {
  if (spot.phase !== 'loop' || route.gestures.length === 0) return null
  const { act, i } = spot
  const span = Math.max(act.length, Math.ceil(GESTURE_SPAN / act.length) * act.length)
  const round = Math.floor(i / span)
  if (round % route.every !== route.every - 1) return null
  const t = i - round * span
  // Gest, który nie mieści się na pozach tej czynności, ustępuje następnemu z listy.
  const { gestures } = route
  const start = Math.floor(noise(route.seed, spot.leg, round) * gestures.length)
  const gesture = gestures.map((_, k) => gestures[(start + k) % gestures.length]!).find(candidate => fits(act, candidate))
  if (gesture === undefined || t >= gesture.length) return null
  const loops = loopsOf(route.legs[spot.leg]!) * act.length
  if (i - t + gesture.length > loops) return null
  return { gesture, t }
}

const fitting = new WeakMap<Act, Map<Gesture, boolean>>()

// Gest gra na bieżącej pozie, więc musi zmieścić się na każdej pozie obiegu tak samo jak na
// pierwszej: inaczej lont albo dłoń przy brodzie migałyby co klatkę. Taki obieg idzie bez gestu.
function fits(act: Act, gesture: Gesture): boolean {
  const known = fitting.get(act)?.get(gesture)
  if (known !== undefined) return known
  const changes = (pose: Frame, t: number) => gesture.apply(pose, t).join() !== pose.join()
  const first = act.loop(0, 0)
  let any = false
  let same = true
  for (let t = 0; t < gesture.length && same; t += 1) {
    const live = changes(act.loop(t % act.length, t), t)
    any ||= live
    same = live === changes(first, t)
  }
  const result = same && any
  fitting.set(act, (fitting.get(act) ?? new Map<Gesture, boolean>()).set(gesture, result))
  return result
}

// Obieg wiercenia liczy się w pełnych pętlach czynności, około 3 s.
const GESTURE_SPAN = 20

function frameOf(route: Route, spot: Spot, frame: number): Frame {
  const { act, phase, i } = spot
  if (phase === 'stand') return STAND
  if (phase === 'intro') return entryOf(act)[i]!
  if (phase === 'loop') {
    const pose = act.loop(i % act.length, frame)
    const fidget = gestureAt(route, spot)
    return fidget === null ? pose : fidget.gesture.apply(pose, fidget.t)
  }
  const entry = entryOf(act)
  return entry[entry.length - 1 - i]!
}

export function actFrame(route: Route, step: number, frame: number): Frame {
  return frameOf(route, spotOf(route, step), frame)
}

// Który odcinek trasy gra w kroku `step`: z niego pamięć sceny wybiera następny epizod.
export function legAt(route: Route, step: number): number {
  return spotOf(route, step).leg
}

// Czy ork już gra pętlę czynności (po wejściu, przed zejściem).
export function inLoop(route: Route, step: number): boolean {
  return spotOf(route, step).phase === 'loop'
}

// Czy pętla odcinka już zagrała swoje: ork odkłada rekwizyt, zamiast czekać na następny odcinek.
export function legDone(route: Route, step: number): boolean {
  const spot = spotOf(route, step)
  return spot.leg > 0 || spot.phase === 'outro'
}

// Ile klatek ostatni odcinek trasy naprzód już gra w pętli; przed nim `null`.
export function finalLoop(route: Route, step: number): number | null {
  if (route.cyclic) return null
  const spot = spotOf(route, step)
  return spot.leg === route.legs.length - 1 && spot.phase === 'loop' ? spot.i : null
}

// Klatki od stójki do pierwszej klatki pętli: płótno na starcie od razu pokazuje robotę.
export function leadIn(route: Route): number {
  return 1 + entryOf(route.legs[0]!.act).length
}

// Poza w bezruchu: pierwsza klatka pętli pierwszej czynności, z rekwizytem w ręku.
export function restFrame(route: Route): Frame {
  return route.legs[0]!.act.loop(0, 0)
}

// Droga do stójki po przerwanej scenie: reszta wejścia albo całe zejście, na końcu stójka.
// `kept`: rekwizyt zostaje na ziemi, droga kończy się przy nim, bo ork zaraz go odniesie.
// Pierwsza klatka drogi to poza sprzed przerwy. Przerwana pętla najpierw domyka obieg krótszą
// drogą do swojej pierwszej pozy, wstecz albo naprzód: poza w środku pętli bywa daleko od wejścia
// (patrol, taczka), a ork się nie teleportuje. `frame`: klatka zegara, w której droga rusza.
// `fast`: nowa scena już czeka, więc wejście wstecz idzie co drugą klatką (stójka na końcu zostaje,
// rekwizyt odjeżdża dwa razy szybciej, ale dalej odjeżdża); pętla domyka się dalej co jedną pozę,
// tylko bez pozy sprzed przerwy, która już stoi na ekranie.
export function settleFrames(route: Route, step: number, kept = false, frame = step, fast = false): Frame[] {
  const { act, phase, i } = spotOf(route, step)
  const entry = entryOf(act)
  const lead = kept ? kitLead(act) : 0
  const last = entry[lead - 1] ?? STAND
  const back = (from: number) => [...entry.slice(lead, Math.max(lead, from))].reverse()
  const hurry = (frames: Frame[]) => (fast ? frames.filter((_, j) => j % 2 === 1 || j === frames.length - 1) : frames)
  if (phase === 'stand') return []
  if (phase === 'intro') return hurry([...back(i), last])
  if (phase === 'loop') {
    const shown = i === 0 ? null : (i - 1) % act.length
    const poses = shown === null ? [] : shown <= act.length - shown ? Array.from({ length: shown + 1 }, (_, j) => shown - j) : [...Array.from({ length: act.length - shown }, (_, j) => shown + j), 0]
    const closing = poses.map((pose, j) => act.loop(pose, frame + j))
    return [...(fast ? closing.slice(1) : closing), ...hurry([...back(entry.length), last])]
  }
  return hurry([...back(entry.length - 1 - i), last])
}

// Humor na oczach: brwi nad 'r' przy złości, złote oczy przy dumie, mrugnięcie w spokoju.
export function moodOf(rows: Frame, mood: 'calm' | 'grumpy' | 'proud', blink: boolean): Frame {
  const grid = rows.map(row => [...row])
  if (mood === 'grumpy') frown(grid)
  grid.forEach(row =>
    row.forEach((cell, x) => {
      if (cell !== 'r') return
      if (mood === 'proud') row[x] = 'y'
      else if (blink) row[x] = 'G'
    }),
  )
  return grid.map(row => row.join(''))
}

// Brew nad każdym okiem. Gdy oko zerka w bok, nad nim bywa już tło: brew siada
// na sąsiednim pikselu czoła, bliżej drugiego oka, więc złość zawsze ma dwie brwi.
function frown(grid: string[][]): void {
  grid.forEach((row, y) => {
    if (y === 0) return
    const eyes = row.flatMap((cell, x) => (cell === 'r' ? [x] : []))
    const above = grid[y - 1]!
    for (const x of eyes) {
      const other = eyes.find(e => e !== x)
      const inward = other === undefined || other > x ? 1 : -1
      const spot = [x, x + inward, x - inward].find(at => above[at] === 'g')
      if (spot !== undefined) above[spot] = 'G'
    }
  })
}

// Klatka zawsze pełny prostokąt H × W.
export function pad(rows: Frame): string[] {
  return Array.from({ length: H }, (_, y) => (rows[y] ?? '').padEnd(W, '.').slice(0, W))
}

// Ograniczenie ruchu z ustawień terminala, a bez niego z systemu: widzi je tylko powierzchnia
// `Client`, więc każde płótno dokłada je do swojego `still`. Desktop i Orca go nie podają.
export function calmed<P extends { still: boolean }>(props: P, surface: { readonly isMotionReduced?: boolean }): P {
  return surface.isMotionReduced === true && !props.still ? { ...props, still: true } : props
}
