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
// Rysunek na całych komórkach, więc kładzie się go przez `overlay`; nos Niucha niesie też czubek ucha.
const BADGES: Partial<Record<NonNullable<Face>, { rows: Frame; x: number; y: number }>> = {
  Niuch: { rows: ['gg..', 'g...', 'gggg', 'gggg'], x: 14, y: 4 },
  Ochra: { rows: ['.j', '.j', 'jj', 'jj', 'hh', 'hh', 'hh', '.h'], x: 14, y: 8 },
  Lont: { rows: ['..', '..', '.o', '.o'], x: 0, y: 0 },
}
const HELMET = ['....SSssssSS....', '....SSssssSS....']
const ORC_WIDE = 18

// W przykucu i przy czołganiu czubek jest niższy o pół komórki, ale dalej okrągły.
const LOW_CROWN = ['', '', '....11111111....', '...g11111111g...']
const lowCrown = (face: Face) => (face === 'Grom' ? ['', '', ...HELMET] : LOW_CROWN).map(row => row.padEnd(16, '.'))

// Pasmo komórek z oczami i uszami.
function faceRows({ look, eye }: Pick<Pose, 'look' | 'eye'>): string[] {
  const [upper, lower] = EYES[look].map(row => row.replaceAll('@', eye)) as [string, string]
  return ['gggggggggggggggg', `gg${upper}gg`, `.g${lower}g.`, '..gggggggggggg..']
}

// Głowa orka na czworakach: tułów ma z boku, więc żuchwa dostaje własne pasmo.
function crawlRows(pose: Pick<Pose, 'look' | 'eye' | 'frown' | 'mouth' | 'face'>): string[] {
  const { eye, frown, mouth } = pose
  const jaw = mouth === 'open' ? ['..ggtg3333gt22..', '...gtg3333gt2...'] : mouth === 'slit' ? ['..ggtg3333gt22..', '...gtggggggt2...'] : frown ? ['..ggtg3333gt22..', '...gtg3gg3gt2...'] : eye === 'y' ? ['..ggtg3333gt22..', '...gtg3333gt2...'] : ['..ggtggggggt22..', '...gtg3333gt2...']
  return [...lowCrown(pose.face), ...faceRows(pose), '..gggggggggg22..', ...jaw, '....gggggggg....']
}

// Usta stojącego leżą na samym brzegu fartucha, między kłami: dwa wiersze po cztery piksele.
function lipsOf({ eye, frown, mouth }: Pick<Pose, 'eye' | 'frown' | 'mouth'>): readonly [string, string] {
  if (mouth === 'open') return ['3333', '3333']
  if (mouth === 'slit') return ['b33b', 'bbbb']
  return frown ? ['3333', '3bb3'] : eye === 'y' ? ['3333', 'b33b'] : ['3333', 'bbbb']
}

// Głowa to nieco ponad połowa orka: pod nią tułów z klamrą, ręce i nogi.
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
  const [lips, chin] = lipsOf(pose)
  const chest = [`tt${lips}tt`, `tb${chin}bt`, 'bbbbbbbb', 'bbbbbbbb']
  const legs = feet === 'apart' ? ['bbyyyybb', 'bb....bb', '22....22', '22....22'] : ['bbyyyybb', '..2222..', '..2222..', '..2222..']
  // Ręka wyciągnięta do narzędzia przychodzi z klatki czynności: zostaje po niej samo ramię.
  const [left, right] = arms
  const hanging = ['...g', '..gg', '.ggg', '.ggg', '.gg.', '....', '....', '....']
  const reaching = ['...g', '..gg', '..gg', '..gg', '..gg', '....', '....', '....']
  const l = left ? hanging : reaching
  const r = (right ? hanging : reaching).map(row => [...row].reverse().join(''))
  const body = [...chest, ...legs].map((row, y) => l[y]! + row.replaceAll('b', apron) + r[y]!)
  const rows = [...(low ? lowCrown(face) : crown), ...faceRows(pose), ...body].map(row => row.padEnd(ORC_WIDE, '.'))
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
    return overlay(overlay(empty, props), crawlRows({ look, eye, frown, mouth, face }), left, y - CELL_H)
  }
  const pose: Pose = {
    look, eye, frown, face, mouth, low: top === 1,
    feet: top === 0 && at(1, 5) === 'G' && at(0, 5) !== 'G' ? 'together' : 'apart',
    arms: [!'gG'.includes(at(-2, 3)), !'gG'.includes(at(5, 3))],
  }
  return overlay(overlay(empty, orc(pose), left, 0), props)
}
