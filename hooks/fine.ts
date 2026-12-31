// Drobny ork: ta sama poza co w obecnym rysunku (`stage.ts`, 6 pikseli), narysowana w siatce
// oktantów na 16 pikseli. Kto stoi, gdzie patrzy i jaką ma minę, czyta z gotowej klatki, więc
// czynności, humor i gesty nie wiedzą, że terminal pokazuje je drobniej. Rekwizyty zostają
// w dotychczasowych pikselach, chyba że czynność ma własny drobny rysunek.

import { NAMELESS_APRON } from './apron'
import type { Face } from './apron'
import { headOf } from './fidget'
import { CELL_H, CELL_W, overlay } from './octant'
import { ROSTER } from './roster'
import { fineProps } from './tiles'
import { H, W, pad } from './stage'
import type { Frame } from './stage'

// Prostokąt drobnego orka: kolumna zapasu z lewej na ucho, 8 dawnych pikseli wysokości.
export const FINE_LEFT = 2
export const FINE_W = FINE_LEFT + W * 2
export const FINE_H = 16
const LIFT = FINE_H - H * 2
// Na niskim pasie, 3 wiersze: ta sama głowa, a pod nią sam fartuch i nogi.
export const SHORT_H = H * 2

// Odcienie skóry, których dawna paleta nie ma.
export const FINE_PALETTE: Readonly<Record<string, string>> = { 1: '#83c653', 2: '#417a29', 3: '#1f3312' }

type Look = 'mid' | 'left' | 'right' | 'shut'
export type Head = { look: Look; eye: 'r' | 'y'; frown: boolean; mouth: 'shut' | 'slit' | 'open'; face: Face }
type Pose = Head & { low: boolean; feet: 'apart' | 'together'; arms: readonly [boolean, boolean]; short: boolean }

// Lewe piksele oczu w wierszu głowy: źrenica i białko. Oko prosto to dwa piksele źrenicy.
const EYES: Record<Exclude<Look, 'shut'>, { pupil: readonly number[]; white: readonly number[] }> = {
  mid: { pupil: [4, 5, 10, 11], white: [] },
  left: { pupil: [3, 9], white: [4, 10] },
  right: { pupil: [6, 12], white: [5, 11] },
}

// Znak fachu na drobnym orku, ten sam co w `dress`: nos Niucha, pędzel Ochry, lont Lonta (hełm Groma
// maluje `headRows`). Rysunek na całych komórkach, więc nos i lont niosą też kawałek ucha.
const BADGES: Partial<Record<NonNullable<Face>, { rows: Frame; x: number; y: number }>> = {
  Niuch: { rows: ['g...', 'gggg', 'gggg', '....'], x: 14, y: 4 },
  Ochra: { rows: ['.j', '.j', 'jj', 'jj', 'hh', 'hh', 'hh', '.h'], x: 14, y: 8 },
  Lont: { rows: ['.o', '.o', '.o', '..'], x: 0, y: 0 },
}
const ORC_WIDE = 18

// Cała gęba w jednym wierszu komórek, do odpowiedzi na jeden wiersz: czubek, oczy i kły bez żuchwy.
export const LINE_HEAD: readonly string[] = [
  '...gggggggggg...',
  'ggggrrggggrrgggg',
  '..ggrrtggtrrgg..',
  '...gggtggtggg...',
]

// Głowa w dwóch pasmach komórek: niska czaszka z oczami i szeroka żuchwa z kłami. Tak samo na nogach,
// w przykucu i na czworakach.
export function headRows({ look, eye, frown, mouth, face }: Head): string[] {
  const helmet = face === 'Grom'
  const [temple, brow] = helmet ? ['SS', 'ssss'] : ['gg', 'gggg']
  // Blask na czubku gaśnie, gdy źrenica wchodzi do tej samej komórki.
  const shine = helmet ? brow : look === 'left' || look === 'right' ? brow : '1111'
  // Źrenica przy skroni zabiera komórkę z zaokrąglonym rogiem, więc po stronie spojrzenia róg jest pełny.
  const [leftTop, leftSide] = look === 'left' ? ['gg', 'gg'] : ['..', '.g']
  const [rightTop, rightSide] = look === 'right' ? ['gg', 'gg'] : ['..', 'g.']
  const skull = [
    `..${leftTop}${temple}${shine}${temple}${rightTop}..`,
    `..${leftSide}${temple}${shine}${temple}${rightSide}..`,
    `..gg${temple}${brow}${temple}gg..`,
    `gggg${temple}${brow}${temple}gggg`,
  ].map(row => [...row])
  if (look === 'shut') for (const x of EYES.mid.pupil) skull[3]![x] = '3'
  else {
    for (const y of [2, 3]) {
      for (const x of EYES[look].pupil) skull[y]![x] = eye
      for (const x of EYES[look].white) skull[y]![x] = 'j'
    }
    // Zły mruży oczy skosem: przy nosie są niższe.
    if (frown && look === 'mid') for (const x of [5, 10]) skull[2]![x] = temple[0]!
  }
  const lips = mouth === 'open' ? ['3333', '3333'] : mouth === 'slit' ? ['gggg', 'g33g'] : frown ? ['3333', '3gg3'] : eye === 'y' ? ['3gg3', '3333'] : ['gggg', '3333']
  return [...skull.map(row => row.join('')), '.gggggggggggggg.', ...lips.map(row => `..ggtg${row}gtgg..`), '...gggggggggg...']
}

// Tułów z klamrą, ręce i nogi: druga połowa orka. W przykucu zostaje z niej jedno pasmo.
function bodyRows({ low, face, feet, arms, short }: Pose): string[] {
  const chest = low || short ? [] : ['bbbbbbbb', 'bbbbbbbb', 'bbbbbbbb', 'bbbbbbbb']
  const legs = low
    ? ['bbbbbbbb', 'bbbbbbbb', 'bbbbbbbb', '22bbbb22']
    : short ? ['bbbbbbbb', 'bbbbbbbb', ...(feet === 'apart' ? ['22....22', '22....22'] : ['..2222..', '..2222..'])]
    : feet === 'apart' ? ['bbyyyybb', 'bb....bb', '22....22', '22....22'] : ['bbyyyybb', '..2222..', '..2222..', '..2222..']
  // Ręka wyciągnięta do narzędzia przychodzi z klatki czynności: zostaje po niej samo ramię.
  const tight = ['..gg', '..gg', '..gg', '....']
  const sleeve = (hangs: boolean) => (low || short ? (hangs && !(low && short) ? ['..gg', '.ggg', '.ggg', '....'] : tight) : hangs ? ['...g', '..gg', '.ggg', '.ggg', '.gg.', '....', '....', '....'] : ['...g', '..gg', '..gg', '..gg', '..gg', '....', '....', '....'])
  const [left, right] = arms.map(sleeve) as [string[], string[]]
  const apron = face === 'Krux' ? 'b' : face === null ? NAMELESS_APRON : ROSTER[face].apron
  return [...chest, ...legs].map((row, y) => left[y]! + row.replaceAll('b', apron) + [...right[y]!].reverse().join(''))
}

function orc(pose: Pose): string[] {
  const { low, face, short } = pose
  const drop = low && !short ? CELL_H : 0
  const rows = [...Array.from({ length: drop }, () => ''), ...headRows(pose), ...bodyRows(pose)].map(row => row.padEnd(ORC_WIDE, '.'))
  const badge = face === null || face === 'Krux' ? undefined : BADGES[face]
  if (badge === undefined) return rows
  // Pędzel Ochry wisi przy tułowiu; na niskim pasie zaczyna się wyżej, żeby zmieścił się cały.
  return overlay(rows, badge.rows, badge.x, short ? Math.min(badge.y, SHORT_H - badge.rows.length) : badge.y + drop)
}

// Na niskim pasie mebel sięga twarzy: gdzie zrobiłby w niej dziurę, tam wygrywa twarz.
function unholed(whole: readonly string[], body: readonly string[]): string[] {
  const out = [...whole]
  for (let y = 0; y < 2 * CELL_H; y += CELL_H) {
    for (let x = 0; x < FINE_W; x += CELL_W) {
      const cell = (rows: readonly string[]) => rows.slice(y, y + CELL_H).map(row => row.slice(x, x + CELL_W)).join('')
      const [now, face] = [cell(whole), cell(body)]
      if (face.includes('.') || !now.includes('.')) continue
      for (let dy = 0; dy < CELL_H; dy += 1) out[y + dy] = out[y + dy]!.slice(0, x) + body[y + dy]!.slice(x, x + CELL_W) + out[y + dy]!.slice(x + CELL_W)
    }
  }
  return out
}

// Drobny ork na pozie `rows` (przed `dress`): `null`, gdy na klatce nie widać głowy.
export function fineFrame(rows: Frame, face: Face = 'Krux', short = false): string[] | null {
  const [height, lift] = short ? [SHORT_H, 0] : [FINE_H, LIFT]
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
  const props = fineProps(rest, lift).map(row => '.'.repeat(FINE_LEFT) + row)
  const empty = Array.from({ length: height }, () => '.'.repeat(FINE_W))
  const left = FINE_LEFT + x * 2 - 4
  if (!upright) {
    // Głowa nad tułowiem, który został w dawnych pikselach; w pionie siada na siatce komórek.
    const y = Math.min(height - 2 * CELL_H, Math.floor((lift + top * 2) / CELL_H) * CELL_H)
    return overlay(overlay(empty, props), headRows({ look, eye, frown, mouth, face }), left, y)
  }
  // Na niskim pasie ręka zwisa tylko tam, gdzie obok jest pusto: spod mebla wystawałaby sama dłoń.
  const hangs = (beside: number, shoulder: number) => (short ? at(beside, 3) === '.' && 'bg'.includes(at(shoulder, 3)) : !'gG'.includes(at(beside, 3)))
  const pose: Pose = {
    look, eye, frown, face, mouth, short, low: top === 1,
    feet: top === 0 && at(1, 5) === 'G' && at(0, 5) !== 'G' ? 'together' : 'apart',
    arms: [hangs(-2, -1), hangs(5, 4)],
  }
  const body = overlay(empty, orc(pose), left, 0)
  const whole = overlay(body, props)
  return short ? unholed(whole, body) : whole
}
