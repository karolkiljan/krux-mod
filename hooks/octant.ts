// Drobne znaki terminala: komórka to 2 × 4 piksele (oktanty Unicode 16) zamiast 1 × 2.
// Komórka niesie tylko kolor znaku i kolor tła, więc w jej ośmiu pikselach mieszczą się
// najwyżej dwa kolory, a przezroczystość też się liczy. Czyste funkcje, bez `$`.

import type { Run } from './sprites'

export const CELL_W = 2
export const CELL_H = 4

// Wzory, które Unicode miał już wcześniej pod innym kodem: ćwiartki, połówki i paski.
// Bit 0 to lewy górny piksel, dalej wierszami.
const QUADRANTS = ' ▘▝▀▖▌▞▛▗▚▐▜▄▙▟█'
const QUADRANT_BITS = [0b0000_0101, 0b0000_1010, 0b0101_0000, 0b1010_0000] as const
const ELSEWHERE = new Map<number, number>([
  [0b0000_0011, 0x1fb82], [0b1100_0000, 0x2582], [0b1111_1100, 0x2586], [0b0011_1111, 0x1fb85],
  [0b0000_0001, 0x1cea8], [0b0000_0010, 0x1ceab], [0b0100_0000, 0x1cea3], [0b1000_0000, 0x1cea0],
  [0b0001_0100, 0x1fbe6], [0b0010_1000, 0x1fbe7],
  ...[...QUADRANTS].map((char, i) => [QUADRANT_BITS.reduce((bits, mask, b) => ((i >> b) & 1 ? bits | mask : bits), 0), char.codePointAt(0)!] as const),
])

// Reszta wzorów stoi po kolei od U+1CD00.
export const OCTANTS: readonly string[] = (() => {
  let next = 0x1cd00
  return Array.from({ length: 256 }, (_, bits) => String.fromCodePoint(ELSEWHERE.get(bits) ?? next++))
})()

function cellAt(grid: readonly string[], cx: number, cy: number): string[] {
  const cells: string[] = []
  for (let dy = 0; dy < CELL_H; dy += 1) for (let dx = 0; dx < CELL_W; dx += 1) cells.push(grid[cy * CELL_H + dy]?.[cx * CELL_W + dx] ?? '.')
  return cells
}

// Kolory komórki: najpierw farba, na końcu przezroczystość.
function inks(cells: readonly string[]): string[] {
  return [...new Set(cells)].sort((a, b) => Number(a === '.') - Number(b === '.') || (a < b ? -1 : 1))
}

// Komórki, w których trzeci kolor by przepadł: [kolumna, wiersz, kolory].
export function crowded(grid: readonly string[]): (readonly [number, number, string])[] {
  const out: (readonly [number, number, string])[] = []
  for (let cy = 0; cy * CELL_H < grid.length; cy += 1) {
    for (let cx = 0; cx * CELL_W < (grid[0]?.length ?? 0); cx += 1) {
      const found = inks(cellAt(grid, cx, cy))
      if (found.length > 2) out.push([cx, cy, found.join('')])
    }
  }
  return out
}

// Nakłada `front` na `back` całymi komórkami. Przez puste piksele komórki z przodu widać tło tylko
// wtedy, gdy obie rzeczy mają w niej po jednym kolorze; inaczej tło znika z całej komórki, bo trzeci
// kolor by przepadł. `x`, `y` w pikselach, na siatce komórek.
export function overlay(back: readonly string[], front: readonly string[], x = 0, y = 0): string[] {
  const out = back.map(row => [...row])
  const [cx0, cy0] = [x / CELL_W, y / CELL_H]
  for (let cy = 0; cy * CELL_H < front.length; cy += 1) {
    const wide = Math.max(...front.slice(cy * CELL_H, (cy + 1) * CELL_H).map(row => row.length))
    for (let cx = 0; cx * CELL_W < wide; cx += 1) {
      const cells = cellAt(front, cx, cy)
      if (cells.every(cell => cell === '.')) continue
      const spots = cells.map((cell, i) => ({ cell, row: out[(cy0 + cy) * CELL_H + (i >> 1)], at: (cx0 + cx) * CELL_W + (i & 1) }))
      const under = new Set(spots.flatMap(({ cell, row, at }) => (cell === '.' ? [row?.[at] ?? '.'] : [])))
      const shows = under.size === 1 && inks(cells).length === 2
      for (const { cell, row, at } of spots) if (row !== undefined && at >= 0 && at < row.length && (cell !== '.' || !shows)) row[at] = cell
    }
  }
  return out.map(row => row.join(''))
}

// Obecny rysunek w drobnej siatce, tej samej wielkości na ekranie: piksel to pół komórki,
// czyli kwadrat 2 × 2, więc nigdy nie robi trzeciego koloru.
export function enlarge(grid: readonly string[]): string[] {
  return grid.flatMap(row => {
    const wide = [...row].map(cell => cell + cell).join('')
    return [wide, wide]
  })
}

// Wiersze komórek jako ciągi jednakowo pokolorowanych znaków, jak `runsOf`.
export function octantRuns(grid: readonly string[], colors: Readonly<Record<string, string>>): Run[][] {
  const lines: Run[][] = []
  for (let cy = 0; cy * CELL_H < grid.length; cy += 1) {
    const runs: Run[] = []
    for (let cx = 0; cx * CELL_W < (grid[0]?.length ?? 0); cx += 1) {
      const cells = cellAt(grid, cx, cy)
      const [ink = '.', ground = '.'] = inks(cells)
      const color = colors[ink]
      const backgroundColor = colors[ground]
      const text = color === undefined ? ' ' : OCTANTS[cells.reduce((bits, cell, i) => (cell === ink ? bits | (1 << i) : bits), 0)]!
      const last = runs[runs.length - 1]
      if (last !== undefined && last.color === color && last.backgroundColor === backgroundColor) last.text += text
      else runs.push({ text, ...(color === undefined ? {} : { color }), ...(backgroundColor === undefined ? {} : { backgroundColor }) })
    }
    lines.push(runs)
  }
  return lines
}
