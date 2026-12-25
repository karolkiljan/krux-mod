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

// Kolory komórki: najpierw farba, na końcu przezroczystość. Pas liczy tysiące komórek na klatkę,
// więc bez zbiorów i tablic pośrednich.
function inksAt(grid: readonly string[], cx: number, cy: number): string {
  let paint = ''
  let clear = false
  for (let dy = 0; dy < CELL_H; dy += 1) {
    const row = grid[cy * CELL_H + dy] ?? ''
    for (let x = cx * CELL_W; x < (cx + 1) * CELL_W; x += 1) {
      const cell = row[x] ?? '.'
      if (cell === '.') clear = true
      else if (!paint.includes(cell)) paint = paint === '' || paint < cell ? paint + cell : cell + paint
    }
  }
  return clear ? `${paint}.` : paint
}

// Komórki, w których trzeci kolor by przepadł: [kolumna, wiersz, kolory].
export function crowded(grid: readonly string[]): (readonly [number, number, string])[] {
  const out: (readonly [number, number, string])[] = []
  for (let cy = 0; cy * CELL_H < grid.length; cy += 1) {
    for (let cx = 0; cx * CELL_W < (grid[0]?.length ?? 0); cx += 1) {
      const found = inksAt(grid, cx, cy)
      if (found.length > 2) out.push([cx, cy, found])
    }
  }
  return out
}

// Nakłada `front` na `back` całymi komórkami. Przez puste piksele komórki z przodu widać tło tylko
// wtedy, gdy obie rzeczy mają w niej po jednym kolorze; inaczej tło znika z całej komórki, bo trzeci
// kolor by przepadł. `x`, `y` w pikselach, na siatce komórek.
export function overlay(back: readonly string[], front: readonly string[], x = 0, y = 0): string[] {
  const out = [...back]
  for (let cy = 0; cy * CELL_H < front.length; cy += 1) {
    const rows = [0, 1, 2, 3].map(dy => front[cy * CELL_H + dy] ?? '')
    const under = [0, 1, 2, 3].map(dy => back[y + cy * CELL_H + dy] ?? '')
    const wide = Math.ceil(Math.max(...rows.map(row => row.length)) / CELL_W) * CELL_W
    const drawn = ['', '', '', '']
    for (let cx = 0; cx < wide; cx += CELL_W) {
      const found = inksAt(rows, cx / CELL_W, 0)
      // Jedna farba i dziury w niej: przez dziury widać tło, jeśli i ono ma tu jeden kolor.
      let seen = found.length === 2 && found[1] === '.' ? '' : '.'
      for (let i = 0; i < CELL_H * CELL_W && seen !== '.'; i += 1) {
        if ((rows[i >> 1]![cx + (i & 1)] ?? '.') !== '.') continue
        const cell = under[i >> 1]![x + cx + (i & 1)] ?? '.'
        seen = seen === '' || seen === cell ? cell : '.'
      }
      for (let i = 0; i < CELL_H * CELL_W; i += 1) {
        const cell = rows[i >> 1]![cx + (i & 1)] ?? '.'
        drawn[i >> 1] += found === '.' ? (under[i >> 1]![x + cx + (i & 1)] ?? '.') : cell === '.' ? seen : cell
      }
    }
    under.forEach((row, dy) => {
      const at = y + cy * CELL_H + dy
      if (out[at] !== undefined) out[at] = (row.slice(0, Math.max(0, x)) + drawn[dy]!.slice(Math.max(0, -x)) + row.slice(Math.max(0, x + wide))).slice(0, row.length)
    })
  }
  return out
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
      const [ink = '.', ground = '.'] = inksAt(grid, cx, cy)
      const color = colors[ink]
      const backgroundColor = colors[ground]
      let bits = 0
      for (let i = 0; i < CELL_H * CELL_W; i += 1) if (grid[cy * CELL_H + (i >> 1)]?.[cx * CELL_W + (i & 1)] === ink) bits |= 1 << i
      const text = color === undefined ? ' ' : OCTANTS[bits]!
      const last = runs[runs.length - 1]
      if (last !== undefined && last.color === color && last.backgroundColor === backgroundColor) last.text += text
      else runs.push({ text, ...(color === undefined ? {} : { color }), ...(backgroundColor === undefined ? {} : { backgroundColor }) })
    }
    lines.push(runs)
  }
  return lines
}
