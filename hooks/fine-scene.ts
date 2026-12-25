// Cały wysoki pas w drobnych znakach (`octant.ts`): 7 wierszy zamiast 6. Bierze to samo, z czego
// `forge.ts` składa dzisiejszą scenę, więc marsze, wyprawy i scenki nie wiedzą o drobnym rysunku.
// Ściana ma trzy wiersze jak dotąd, a wiersz więcej dostaje podłoga: ork jest wyższy o głowę.

import type { Face } from './apron'
import { FINE_LEFT, FINE_H, FINE_PALETTE, fineFrame } from './fine'
import { FINE_HEARTH_H, fineHearth } from './fine-hearth'
import { CELL_H, overlay } from './octant'
import { PALETTE } from './palette'
import { SMOOTH_PALETTE, smooth } from './smooth'
import type { Far, Placed } from './sprites'
import { H } from './stage'
import type { Frame } from './stage'
import { TILE_PALETTE, fineProps } from './tiles'

export const FINE_COLORS: Readonly<Record<string, string>> = { ...PALETTE, ...FINE_PALETTE, ...SMOOTH_PALETTE, ...TILE_PALETTE }

const WALL_H = 12
export const FINE_ROWS = (WALL_H + FINE_H) / CELL_H

// Ork na podłodze: klatka przed `dress` i czyja jest, bo znak fachu drobny ork maluje sam.
export type Standing = Placed & { raw: Frame; face: Face }

export type FineScene = {
  // Ściana pokoju z chodnikiem, 12 dawnych pikseli wysokości.
  wall: readonly string[]
  deep: readonly Far[]
  // Klatka ognia albo `null`, gdy paleniska nie ma.
  fire: number | null
  grounded: readonly Placed[]
  placed: readonly Standing[]
  // Rzeczy przed orkami: niesiony ładunek, rekwizyt scenki, lecący zwój.
  loads: readonly Placed[]
  signs: readonly Far[]
}

const up = (y: number) => Math.ceil(y / CELL_H) * CELL_H
const down = (y: number) => Math.floor(y / CELL_H) * CELL_H

// Dawny rysunek w drobnej siatce, dołem na wierszu `bottom` (parzystym). Puste wiersze u góry
// dosuwają go do siatki komórek, zanim `smooth` policzy kolory.
function stick(scene: readonly string[], rows: readonly string[], x: number, bottom: number): string[] {
  const wide = Math.max(0, ...rows.map(row => row.length))
  const top = bottom - rows.length * 2
  const from = down(top)
  const padded = [...(from === top ? [] : ['']), ...rows].map(row => row.padEnd(wide, '.'))
  if (padded.length % 2 === 1) padded.push('.'.repeat(wide))
  return overlay(scene, smooth(padded), x * 2, from)
}

// Ork w głębi, od najbliższego: trzy wielkości i krok na zmianę, jak `FAR_ORCS`. `b` to jego fartuch.
const FAR_HEADS: readonly Frame[] = [
  ['....1111....', '..gg1111gg..', '.gggggggggg.', 'gggggggggggg', 'ggrrggggrrgg', 'ggrrggggrrgg', 'gggggggggggg', '..ggtggtgg..'],
  ['..1111..', '.gg11gg.', 'gggggggg', 'gggggggg', 'ggrggrgg', 'ggrggrgg', 'gggggggg', '.gggggg.'],
  ['gg11gg', 'gggggg', 'grggrg', 'gggggg'],
]
const FAR_BODIES: readonly (readonly [Frame, Frame])[] = [
  [['.gbbbbbbbbg.', 'ggbbbbbbbbgg', 'ggbbbbbbbbgg', '..22....22..'], ['.gbbbbbbbbg.', 'ggbbbbbbbbgg', 'ggbbbbbbbbgg', '....2222....']],
  [['.gbbbbg.', 'ggbbbbgg', '..bbbb..', '..22bb..'], ['.gbbbbg.', 'ggbbbbgg', '..bbbb..', '..bb22..']],
  [['.bbbb.', 'bbbbbb', 'bbbbbb', 'bb..bb'], ['.bbbb.', 'bbbbbb', 'bbbbbb', '..bb..']],
]

// Z dawnej sylwetki w głębi czyta wielkość, krok i fartuch; bez oczu to rzecz, nie ork.
export function fineFar(rows: readonly string[]): string[] | null {
  const level = 5 - rows.length
  const head = FAR_HEADS[level]
  if (head === undefined || !rows.some(row => row.includes('r'))) return null
  const apron = rows[rows.length - 2]!.trim()[0]!
  const together = !/G.*\..*G/u.test(rows[rows.length - 1]!)
  return [...head, ...FAR_BODIES[level]![together ? 1 : 0].map(row => row.replaceAll('b', apron))]
}

function deepIn(scene: readonly string[], far: Far): string[] {
  const bottom = (far.y + far.rows.length) * 2
  const orc = fineFar(far.rows)
  // Stopy w głębi schodzą na siatkę komórek w dół, więc rzeczy przy orku schodzą razem z nim.
  if (orc === null) return stick(scene, far.rows, far.x, up(bottom))
  return overlay(scene, orc, far.x * 2, up(bottom) - orc.length)
}

// Chodnik stoi na tej samej podłodze co orkowie: stemple rosną o dwa dawne piksele pod kapą.
const SPLIT = 5
function tallWall(wall: readonly string[]): string[] {
  const above = wall[SPLIT - 1]!
  const grown = [...wall[SPLIT]!].map((cell, x) => (cell === 'E' && above[x] === 'E' && wall[SPLIT + 1]![x] === 'E' ? 'E' : '.')).join('')
  return [...wall.slice(0, SPLIT), grown, grown, ...wall.slice(SPLIT)]
}

export function fineScene(parts: FineScene, room: number): string[] {
  // Pokój kończy się na ścianie, więc wiersze podłogi dostaje sam chodnik.
  const side = tallWall(parts.wall.map(row => row.slice(room)))
  const blank = '.'.repeat(room)
  let scene = smooth(side.map((row, y) => (y < WALL_H / 2 ? parts.wall[y]!.slice(0, room) : blank) + row))
  for (const far of parts.deep) scene = deepIn(scene, far)
  if (parts.fire !== null) scene = overlay(scene, fineHearth(parts.fire), 0, WALL_H + FINE_H - FINE_HEARTH_H)
  const lift = FINE_H - H * 2
  const prop = (load: Placed) => {
    const wide = Math.max(0, ...load.rows.map(row => row.length))
    const rows = Array.from({ length: H }, (_, y) => (load.rows[y] ?? '').padEnd(wide, '.'))
    scene = overlay(scene, fineProps(rows, lift), load.x * 2, WALL_H)
  }
  parts.grounded.forEach(prop)
  for (const orc of parts.placed) {
    const rows = fineFrame(orc.raw, orc.face)
    if (rows === null) prop(orc)
    else scene = overlay(scene, rows, orc.x * 2 - FINE_LEFT, WALL_H)
  }
  parts.loads.forEach(prop)
  // Znak nad głową siada tuż nad czubkiem, także temu, kto przykucnął albo stoi w głębi.
  for (const sign of parts.signs) scene = stick(scene, sign.rows, sign.x, down((sign.y + sign.rows.length) * 2))
  return scene
}
