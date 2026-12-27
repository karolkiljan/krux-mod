// Cały wysoki pas w drobnych znakach (`octant.ts`), tak samo wysoki jak dawny. Bierze to samo, z czego
// `forge.ts` składa dzisiejszą scenę, więc marsze, wyprawy i scenki nie wiedzą o drobnym rysunku.
// Drobny ork jest o wiersz wyższy od dawnego, więc czubkiem głowy zasłania dół sprzętu na ścianie.

import type { Face } from './apron'
import { FINE_LEFT, FINE_H, FINE_PALETTE, SHORT_H, fineFrame } from './fine'
import { FINE_HEARTH_H, fineHearth } from './fine-hearth'
import { CELL_H, CELL_W, overlay } from './octant'
import { PALETTE } from './palette'
import { SMOOTH_PALETTE, smooth } from './smooth'
import { BUBBLE_TEXT } from './sprites'
import type { Far, Placed } from './sprites'
import { H } from './stage'
import type { Frame } from './stage'
import { terminalText } from './terminal-text'
import { TILE_PALETTE, fineProps } from './tiles'

export const FINE_COLORS: Readonly<Record<string, string>> = { ...PALETTE, ...FINE_PALETTE, ...SMOOTH_PALETTE, ...TILE_PALETTE }

// Dawna podłoga pod ścianą zaczyna się na `WALL_H`, a drobny ork o wiersz komórek wyżej, na `TOP`.
const WALL_H = 12
const ROOM_H = 24
const TOP = ROOM_H - FINE_H
export const FINE_ROWS = ROOM_H / CELL_H
// Wiersz pasa, w którym drobny ork ma czoło i oczy, a dymek dolną ramkę.
export const SKULL_ROW = TOP / CELL_H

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
  // `floor`: znak nad orkiem z podłogi, liczony od dawnego czubka głowy.
  signs: readonly Sign[]
}
export type Sign = Far & { floor?: true }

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
  ['..gg1111gg..', '.ggg1111ggg.', 'ggrrggggrrgg', 'ggrrggggrrgg', '.gggggggggg.', '..tggggggt..', '..tg3333gt..', '..gggggggg..'],
  ['..gggg..', '.gggggg.', 'ggrggrgg', 'ggrggrgg', 'gggggggg', '.gggggg.', '.gg33gg.', '..gggg..'],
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

// Kolumny pasa, które w wierszu `SKULL_ROW` zajmują głowy: ramka dymka biegnie tam za orkiem.
export function skullCells(placed: readonly Standing[]): ReadonlySet<number> {
  const taken = new Set<number>()
  for (const orc of placed) {
    const skull = fineFrame(orc.raw, orc.face)?.slice(0, CELL_H) ?? []
    for (let cx = 0; cx * CELL_W < (skull[0]?.length ?? 0); cx += 1) {
      if (skull.some(row => row.slice(cx * CELL_W, (cx + 1) * CELL_W) !== '..')) taken.add(orc.x + cx - FINE_LEFT / CELL_W)
    }
  }
  return taken
}

// Dymek obok głowy, bo nad nią nie ma trzech wierszy: z prawej, a gdy się tam nie mieści, z lewej.
// Stoi przy miejscu orka `x`, nie przy głowie, i liczy się od całego zdania `whole`, więc nie skacze,
// gdy ork się pochyla albo gdy tekst dopiero się pisze. Bez miejsca po obu stronach wchodzi nad głowę:
// tekst leży wtedy tuż nad czubkiem, a dolną ramkę zasłania ork.
const ORC_CELLS = 7
export function fineBubble(text: string, whole: string, x: number, width: number): string[] {
  const body = terminalText(text, BUBBLE_TEXT)
  const box = body.columns + 4
  const full = terminalText(whole, BUBBLE_TEXT).columns + 4
  const right = x + ORC_CELLS + 1
  const left = right + full <= width ? right : x - 2 - full >= 0 ? x - 2 - full : Math.max(0, width - full)
  const place = (line: string) => `${' '.repeat(left)}${line}${' '.repeat(Math.max(0, width - left - box))}`
  return [place(`╭${'─'.repeat(box - 2)}╮`), place(`│ ${body.text} │`), place(`╰${'─'.repeat(box - 2)}╯`)]
}

export function fineScene(parts: FineScene, room: number): string[] {
  // Pokój kończy się na ścianie, więc wiersze podłogi dostaje sam chodnik.
  const side = parts.wall.map(row => row.slice(room))
  const blank = '.'.repeat(room)
  let scene = smooth(side.map((row, y) => (y < WALL_H / 2 ? parts.wall[y]!.slice(0, room) : blank) + row))
  for (const far of parts.deep) scene = deepIn(scene, far)
  if (parts.fire !== null) scene = overlay(scene, fineHearth(parts.fire), 0, ROOM_H - FINE_HEARTH_H)
  const lift = FINE_H - H * 2
  const prop = (load: Placed) => {
    const wide = Math.max(0, ...load.rows.map(row => row.length))
    const rows = Array.from({ length: H }, (_, y) => (load.rows[y] ?? '').padEnd(wide, '.'))
    scene = overlay(scene, fineProps(rows, lift), load.x * 2, TOP)
  }
  parts.grounded.forEach(prop)
  for (const orc of parts.placed) {
    const rows = fineFrame(orc.raw, orc.face)
    if (rows === null) prop(orc)
    else scene = overlay(scene, rows, orc.x * 2 - FINE_LEFT, TOP)
  }
  parts.loads.forEach(prop)
  // Znak nad głową siada tuż nad czubkiem, także temu, kto przykucnął albo stoi w głębi.
  for (const sign of parts.signs) scene = stick(scene, sign.rows, sign.x, down((sign.y + sign.rows.length) * 2) - (sign.floor ? WALL_H - TOP : 0))
  return scene
}

// Niski pas: sama podłoga, bez ściany, dymka i znaków nad głowami.
export function fineFloor({ fire, grounded, placed, loads }: Pick<FineScene, 'fire' | 'grounded' | 'placed' | 'loads'>, width: number): string[] {
  let scene = Array.from({ length: SHORT_H }, () => '.'.repeat(width * 2))
  if (fire !== null) scene = overlay(scene, fineHearth(fire, true))
  const prop = (load: Placed) => {
    const wide = Math.max(0, ...load.rows.map(row => row.length))
    scene = overlay(scene, fineProps(Array.from({ length: H }, (_, y) => (load.rows[y] ?? '').padEnd(wide, '.')), 0), load.x * 2)
  }
  grounded.forEach(prop)
  for (const orc of placed) {
    const rows = fineFrame(orc.raw, orc.face, true)
    if (rows === null) prop(orc)
    else scene = overlay(scene, rows, orc.x * 2 - FINE_LEFT)
  }
  loads.forEach(prop)
  return scene
}
