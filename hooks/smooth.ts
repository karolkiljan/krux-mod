// Dawne piksele w drobnej siatce: ta sama bryła, tylko z zaokrąglonym rogiem i światłem od góry.
// Działa na każdym rekwizycie naraz, więc nowa czynność jest drobna bez osobnego rysunku.
// Każdy krok zostaje tylko tam, gdzie komórka dalej ma najwyżej dwa kolory.

import { CELL_H, CELL_W, enlarge } from './octant'

// Jaśniejsza krawędź tworzywa. Czego tu nie ma (skóra, oczy, ogień, płyn), zostaje płaskie.
const LIT: Readonly<Record<string, string>> = { h: '4', x: '5', S: '6', s: 'J', k: 'K', q: '!', d: '@', c: 'V', v: '#', B: '$', U: '%', p: '^', C: '&' }
export const SMOOTH_PALETTE: Readonly<Record<string, string>> = {
  4: '#b98350', 5: '#74502c', 6: '#7b858f', J: '#b9c1c9', K: '#6e6862', '!': '#a59f98', '@': '#d64038', '#': '#9b4378', $: '#8f4444', '%': '#8a744f', '^': '#f6ecc8', '&': '#66615b',
}

const ROUND: ReadonlySet<string> = new Set([...'hxSsdkqpvBUCyjtimWlfZPwn'])
const FLAMES: ReadonlySet<string> = new Set(['y', 'o', 'R'])

export function smooth(grid: readonly string[]): string[] {
  const out = enlarge(grid).map(row => [...row])
  const src = (x: number, y: number) => grid[y]?.[x] ?? '.'
  const room = (x: number, y: number) => {
    const [cx, cy] = [Math.floor(x / CELL_W) * CELL_W, Math.floor(y / CELL_H) * CELL_H]
    let inks = ''
    for (let dy = 0; dy < CELL_H; dy += 1) {
      for (let dx = 0; dx < CELL_W; dx += 1) {
        const ink = out[cy + dy]?.[cx + dx] ?? '.'
        if (!inks.includes(ink)) inks += ink
      }
    }
    return inks.length <= 2
  }
  // Zmiana kilku pikseli jednej komórki albo żadna.
  const attempt = (points: readonly (readonly [number, number])[], ink: string) => {
    const before = points.map(([x, y]) => out[y]![x]!)
    points.forEach(([x, y]) => { out[y]![x] = ink })
    if (points.some(([x, y]) => !room(x, y))) points.forEach(([x, y], i) => { out[y]![x] = before[i]! })
  }
  grid.forEach((row, y) => [...row].forEach((cell, x) => {
    if (cell === '.' || !ROUND.has(cell)) return
    const [up, down, left, right] = [src(x, y - 1), src(x, y + 1), src(x - 1, y), src(x + 1, y)]
    // Róg odsłonięty z dwóch stron traci piksel, ale tylko w bryle: cienka linia by się rwała.
    for (const [v, h, vo, ho, dx, dy] of [[up, left, down, right, 0, 0], [up, right, down, left, 1, 0], [down, left, up, right, 0, 1], [down, right, up, left, 1, 1]] as const) {
      const far = src(x, y + (dy === 0 ? 2 : -2)) === cell || src(x + (dx === 0 ? 2 : -2), y) === cell
      if (v === '.' && h === '.' && vo === cell && ho === cell && far) attempt([[x * 2 + dx, y * 2 + dy]], '.')
    }
  }))
  // Płomień ma języki: odsłonięty czubek ognia jest węższy o piksel, na zmianę z lewej i z prawej.
  grid.forEach((row, y) => [...row].forEach((cell, x) => {
    if (!FLAMES.has(cell) || src(x, y - 1) !== '.' || !FLAMES.has(src(x, y + 1))) return
    attempt([[x * 2 + ((x + y) & 1), y * 2]], '.')
  }))
  grid.forEach((row, y) => [...row].forEach((cell, x) => {
    const lit = LIT[cell]
    if (lit === undefined) return
    // Światło pada z góry: jasny jest górny wiersz bryły, a na pionowym drążku lewa krawędź.
    const slim = src(x - 1, y) !== cell && src(x + 1, y) !== cell && (src(x, y - 1) === cell || src(x, y + 1) === cell)
    const points: (readonly [number, number])[] = slim ? [[x * 2, y * 2], [x * 2, y * 2 + 1]] : src(x, y - 1) !== cell ? [[x * 2, y * 2], [x * 2 + 1, y * 2]] : []
    const solid = points.filter(([px, py]) => out[py]![px] === cell)
    if (solid.length > 0) attempt(solid, lit)
  }))
  return out.map(row => row.join(''))
}
