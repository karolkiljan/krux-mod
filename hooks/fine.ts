// Drobny ork: ta sama poza co w obecnym rysunku (`stage.ts`, 6 pikseli), narysowana w siatce
// oktantów na 16 pikseli. Kto stoi, gdzie patrzy i jaką ma minę, czyta z gotowej klatki, więc
// czynności, humor i gesty nie wiedzą, że terminal pokazuje je drobniej. Rekwizyty zostają
// w dotychczasowych pikselach, chyba że czynność ma własny drobny rysunek.

import { NAMELESS_APRON } from './apron'
import type { Face } from './apron'
import { headOf } from './fidget'
import { CELL_H, overlay } from './octant'
import { ROSTER } from './roster'
import { fineProps } from './tiles'
import { H, W, pad } from './stage'
import type { Frame } from './stage'

// Prostokąt drobnego orka: kolumna zapasu z lewej na ucho, 8 dawnych pikseli wysokości.
export const FINE_LEFT = 2
export const FINE_W = FINE_LEFT + W * 2
export const FINE_H = 16
const LIFT = FINE_H - H * 2

// Odcienie skóry, których dawna paleta nie ma.
export const FINE_PALETTE: Readonly<Record<string, string>> = { 1: '#83c653', 2: '#417a29', 3: '#1f3312' }

type Look = 'mid' | 'left' | 'right' | 'shut'
type Pose = { look: Look; eye: 'r' | 'y'; frown: boolean; low: boolean; mouth: 'shut' | 'slit' | 'open'; face: Face; feet: 'apart' | 'together'; arms: readonly [boolean, boolean] }

const EYES: Record<Look, readonly [string, string]> = {
  mid: ['gg@@gggg@@gg', 'gg@@gggg@@gg'],
  left: ['g@jgggg@jggg', 'g@jgggg@jggg'],
  right: ['gggj@ggggj@g', 'gggj@ggggj@g'],
  shut: ['gggggggggggg', 'gg33gggg33gg'],
}

// Znak fachu na drobnym orku, ten sam co w `dress`: hełm Groma, nos Niucha, pędzel Ochry, lont Lonta.
// Rysunek na całych komórkach, więc kładzie się go przez `overlay`.
const BADGES: Partial<Record<NonNullable<Face>, { rows: Frame; x: number; y: number }>> = {
  Niuch: { rows: ['....', 'gggg', 'gggg', '....'], x: 14, y: 8 },
  Ochra: { rows: ['.j', '.j', 'jj', 'jj', 'hh', 'hh', 'hh', '.h'], x: 14, y: 8 },
  Lont: { rows: ['.o', '.o', '.o', '..'], x: 0, y: 8 },
}
const HELMET = ['....SSssssSS....', '....SSssssSS....']
const ORC_WIDE = 18

// W przykucu i przy czołganiu czubek jest niższy o pół komórki, ale dalej okrągły.
const LOW_CROWN = ['', '', '....11111111....', '...g11111111g...']
const lowCrown = (face: Face) => (face === 'Grom' ? ['', '', ...HELMET] : LOW_CROWN).map(row => row.padEnd(16, '.'))

// Głowa w dwóch pasmach komórek: twarz i żuchwa.
function headRows({ look, eye, frown, low, mouth }: Pick<Pose, 'look' | 'eye' | 'frown' | 'low' | 'mouth'>): string[] {
  const eyes = EYES[look].map(row => row.replaceAll('@', eye))
  const jaw = mouth === 'open' ? ['..ggtg3333gt22..', '...gtg3333gt2...'] : mouth === 'slit' ? ['..ggtg3333gt22..', '...gtggggggt2...'] : frown ? ['..ggtg3333gt22..', '...gtg3gg3gt2...'] : eye === 'y' ? ['..ggtg3333gt22..', '...gtg3333gt2...'] : ['..ggtggggggt22..', '...gtg3333gt2...']
  return [
    low ? '..gggggggggggg..' : 'gggggggggggggggg', `gg${eyes[0]}gg`, `.g${eyes[1]}g.`, '..gggggggggggg..',
    '..gggggggggg22..', ...jaw, '....gggggggg....',
  ]
}

function orc(pose: Pose): string[] {
  const { frown, low, face, feet, arms } = pose
  const crown = frown
    ? ['....gg1111gg....', '...ggg1111gg2...', '..gggggggggg22..', '..gg33gggg3322..']
    : ['....11111111....', '...g111111gg2...', '..gg11gggggg22..', '..gggggggggg22..']
  if (face === 'Grom') {
    crown.splice(0, 2, ...HELMET)
    // Pod brwią nie ma miejsca na trzeci kolor: hełm schodzi do samej brwi.
    if (frown) crown[2] = '..ggSSggggSS22..'
    crown[2] = crown[2]!.replaceAll('1', 'g')
  }
  const apron = face === 'Krux' ? 'b' : face === null ? NAMELESS_APRON : ROSTER[face].apron
  const [left, right] = arms
  const arm = (shown: boolean, rows: readonly string[]) => (shown ? rows : ['..', '..', '..', '..'])
  const l = arm(left, ['.g', 'gg', 'gg', '..'])
  const r = arm(right, ['g.', 'gg', 'gg', '..'])
  const thigh = feet === 'apart' ? ['bb', 'bb', '22', '22'] : ['bb', 'bb', '..', '..']
  const belly = feet === 'apart' ? ['bbbb', 'bbbb', 'bbbb', '....'] : ['bbbb', 'bbbb', '2222', '2222']
  const body = l.map((row, y) => `..${row}${thigh[y]}${belly[y]}${thigh[y]}${r[y]}..`.replaceAll('b', apron))
  const rows = [...(low ? lowCrown(face) : crown), ...headRows(pose), ...body].map(row => row.padEnd(ORC_WIDE, '.'))
  const badge = face === null || face === 'Krux' ? undefined : BADGES[face]
  return badge === undefined ? rows : overlay(rows, badge.rows, badge.x, badge.y)
}

// Drobny ork na pozie `rows` (przed `dress`): `null`, gdy na klatce nie widać głowy.
export function fineFrame(rows: Frame, face: Face = 'Krux'): string[] | null {
  const grid = pad(rows)
  // Dumne oczy są złote, a głowy szuka się po czerwonych.
  const head = headOf(grid.map(row => row.replace(/y(?=ggy)|(?<=ygg)y/gu, 'r')))
  if (head === null) return null
  const { top, x } = head
  const at = (dx: number, dy: number) => grid[top + dy]?.[x + dx] ?? '.'
  const sides = [-1, 0, 1, 2, 3, 4]
  const eyeRow = sides.map(dx => at(dx, 1))
  const open = head.eyes === null ? -1 : eyeRow.findIndex(cell => cell === 'r' || cell === 'y')
  const look: Look = open < 0 ? 'shut' : open === 0 ? 'left' : open === 1 ? 'mid' : 'right'
  const eye = open >= 0 && eyeRow[open] === 'y' ? 'y' : 'r'
  const frown = open >= 0 && sides.some(dx => at(dx, 0) === 'G')
  // Między kłami: `cc` to paszcza, `GG` szpara (`withTalk`).
  const lips = at(1, 2) + at(2, 2)
  const mouth = lips === 'cc' ? 'open' : lips === 'GG' ? 'slit' : 'shut'
  // Tułów pod głową: krzak albo stół może zasłonić część fartucha. Bez niego ork pełznie.
  const upright = top <= 1 && [0, 1, 2, 3].filter(dx => at(dx, 3) === 'b').length >= 2
  const own = (cx: number, cy: number) => {
    const cell = grid[cy]![cx]!
    if (cx < x - 1 || cx > x + 4 || cy < top || (!upright && cy > top + 2)) return false
    return 'gGrt'.includes(cell) || (upright && cell === 'b') || (eye === 'y' && cell === 'y' && cy === top + 1) || (mouth === 'open' && cell === 'c' && cy === top + 2)
  }
  // Z dawnej klatki zostaje wszystko, czego nie rysuje drobny ork: narzędzia, meble, wyciągnięta ręka.
  const apron = face === 'Krux' ? 'b' : face === null ? NAMELESS_APRON : ROSTER[face].apron
  const rest = grid.map((row, cy) => [...row].map((cell, cx) => (own(cx, cy) ? '.' : cell === 'b' ? apron : cell)).join(''))
  const props = fineProps(rest, LIFT).map(row => '.'.repeat(FINE_LEFT) + row)
  const empty = Array.from({ length: FINE_H }, () => '.'.repeat(FINE_W))
  const left = FINE_LEFT + x * 2 - 4
  if (!upright) {
    // Głowa nad tułowiem, który został w dawnych pikselach; w pionie siada na siatce komórek.
    const y = Math.min(FINE_H - 2 * CELL_H, Math.floor((LIFT + top * 2) / CELL_H) * CELL_H)
    return overlay(overlay(empty, props), [...lowCrown(face), ...headRows({ look, eye, frown, mouth, low: true })], left, y - CELL_H)
  }
  const pose: Pose = {
    look, eye, frown, face, mouth, low: top === 1,
    feet: top === 0 && at(1, 5) === 'G' && at(0, 5) !== 'G' ? 'together' : 'apart',
    arms: [!'gG'.includes(at(-2, 3)), !'gG'.includes(at(5, 3))],
  }
  return overlay(overlay(empty, orc(pose), left, 0), props)
}
