// Panel `/krux` jako czysty plan: co mieści się w jego kolumnach i wierszach. Rysuje register.ts.
//
// Najpierw tryby i horda z fachem: w niskim panelu horda staje w dwóch kolumnach. Potem rysunek
// kuźni, który maleje i znika. Zawołania kumpli biorą to, co zostanie: stoją obok fachu, a gdy
// panel jest na to za wąski, pod nim.

import { MATES } from './roster'
import { forgeColumns } from './sprites'
import { MODES } from './voice'

export const PANE_HELP = `1–${MODES.length} przełączają · Esc zamyka · /krux kopalnia`

// Komórka przycisku trybu: najdłuższy „2: animacje: off” i oddech.
export const MODE_CELL = 18
// Kumpel: imię, najdłuższy fach i najdłuższe zawołanie, między nimi po kolumnie przerwy.
export const NAME_COLUMNS = 6
export const TRADE_COLUMNS = 26
export const MOTTO_COLUMNS = 27
const HORDE_CELL = NAME_COLUMNS + TRADE_COLUMNS + 2
const BESIDE_CELL = HORDE_CELL + MOTTO_COLUMNS
// Przerwa między dwiema kolumnami hordy.
export const PAIR_GAP = 2

export type PanePlan = {
  isPaired: boolean
  // Szerokość kumpla, gdy horda stoi w dwóch kolumnach.
  cell: number
  motto: 'beside' | 'below' | null
  // Skala rysunku kuźni; 0, gdy się nie mieści.
  scale: 0 | 1 | 2
}

// Rysunek ma 3 wiersze na skalę i wiersz przerwy pod sobą.
export const artRows = (scale: PanePlan['scale']) => (scale === 0 ? 0 : 3 * scale + 1)

// Wiersze, które panel zajmuje zawsze: przyciski, oba nagłówki, dwie przerwy i linia pomocy.
export function fixedRows(columns: number): number {
  const buttons = Math.ceil(MODES.length / Math.max(1, Math.floor((columns + 1) / (MODE_CELL + 1))))
  return buttons + 4 + Math.ceil(PANE_HELP.length / Math.max(1, columns))
}

export const mateRows = (isPaired: boolean) => (isPaired ? Math.ceil(MATES.length / 2) : MATES.length)

export function panePlan(columns: number, rows: number): PanePlan {
  const free = rows - fixedRows(columns)
  const isPaired = columns >= 2 * HORDE_CELL + PAIR_GAP && free - mateRows(false) < artRows(1)
  const left = free - mateRows(isPaired)
  const scale = left >= artRows(2) && columns >= forgeColumns('pane', 2) + 2 ? 2 : left >= artRows(1) && columns >= forgeColumns('pane', 1) ? 1 : 0
  const isBeside = columns >= (isPaired ? 2 * BESIDE_CELL + PAIR_GAP : BESIDE_CELL)
  const motto = isBeside ? 'beside' : left - artRows(scale) >= mateRows(isPaired) ? 'below' : null
  return { isPaired, cell: isBeside ? BESIDE_CELL : HORDE_CELL, motto, scale }
}
