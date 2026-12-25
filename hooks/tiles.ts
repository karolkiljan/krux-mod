// Ręcznie rysowane drobne rekwizyty. Kafel zna dawny wzór z klatki i podmienia go swoim rysunkiem,
// więc czynności zostają bez zmian. Czego tu nie ma, wygładza `smooth.ts`.

import { CELL_H, overlay } from './octant'
import { smooth } from './smooth'
import type { Frame } from './stage'

// Jasny środek sztaby zaraz po ciosie; resztę kolorów niosą `PALETTE` i `SMOOTH_PALETTE`.
export const TILE_PALETTE: Readonly<Record<string, string>> = { Y: '#fff0a0' }

// `from`: wzór w dawnych pikselach, '.' znaczy „cokolwiek”. `to`: rysunek na siatce komórek, `dx`, `dy`
// to jego przesunięcie od rogu wzoru w drobnych pikselach. `near`: rekwizyt, bez którego wzór to nie to.
type Tile = { from: Frame; to: Frame; dx?: number; dy?: number; near?: string }

const RAVEN_SITS: Frame = ['....wwww....', '...wwwwww...', '...wwwjww...', '..wwwwwwwwyy', '.wwwwwwww...', 'wwwwwwww....', 'www.wwww....', '......w.....']
const RAVEN_UP: Frame = ['..ww....ww..', '..www..www..', '...wwwwww...', '....wwwwwww.', '..wwwwwwwwyy', '.www.wwww...', '............', '............']
const RAVEN_DOWN: Frame = ['............', '............', '.......www..', '..wwwwwwwwyy', '.wwwwwwwww..', '...wwwwww...', '..www..www..', '..ww....ww..']
const turned = (rows: Frame): Frame => rows.map(row => [...row].reverse().join(''))
// Zwój w szponach kruka, który wraca.
const laden = (rows: Frame): Frame => [...turned(rows), '....pppp....', '....pppp....', '............', '............']

const ANVIL = (bar: string): Frame => [
  `..${bar}....`, `..${bar}....`, 'JJJJJJJJJJJJJJJJJJ', '.JJJJJJJJJJJJJJJJJ',
  '....SSSSSSSSSS....', '......SSSSSS......', '......SSSSSS......', '....SSSSSSSSSS....',
]
const HEAD: Frame = ['JJSSSS', 'JJSSSS', 'JJSSSS', 'JJSSSS']
// Ręka sięga od barku do trzonka, trzonek wchodzi w obuch.
const STRIKE: Frame = ['............JJSSSS', '..gghhhhhhhhJJSSSS', '.ggghhhhhhhhJJSSSS', 'gg..........JJSSSS']

const HANDLE: Frame = Array.from({ length: 8 }, () => '..hh..')
const PICK: Frame = ['....J.', '....JJ', '.....J', '.....J', '.....J', '.....J', 'hhhhJJ', 'hhhhJJ', '.....J', '.....J', '....JJ', '....J.']

const TILES: readonly Tile[] = [
  // Kruk: wraca ze zwojem (w lewo), leci w świat, siedzi.
  { from: ['w.w', '.w.', '.p.'], to: laden(RAVEN_UP), dx: -4, dy: -4 },
  { from: ['.w.', 'wpw'], to: laden(RAVEN_DOWN), dx: -4, dy: -4 },
  { from: ['.wy', 'ww.'], to: RAVEN_SITS, dx: -2, dy: -4 },
  { from: ['w.w', '.w.'], to: RAVEN_UP, dx: -4, dy: -4 },
  { from: ['.w.', 'w.w'], to: RAVEN_DOWN, dx: -4, dy: -4 },
  // Kowadło wyższe niż dawne: sztaba leży pod samym młotem.
  { from: ['ssRRRss', '..sss..'], to: ANVIL('..RRooyyooRR'), dx: -2, dy: -4 },
  { from: ['ssooRss', '..sss..'], to: ANVIL('..ooYYyyooRR'), dx: -2, dy: -4 },
  { from: ['gghhhhhSSS'], to: STRIKE, dy: -6, near: 'ss' },
  { from: ['hhhhhSSS'], to: ['..........JJSSSS', 'hhhhhhhhhhJJSSSS', 'hhhhhhhhhhJJSSSS', '..........JJSSSS'], dy: -6, near: 'ss' },
  { from: ['...SS', 'hhhSS'], to: ['......JJSSSS', '......JJSSSS', '......JJSSSS', '......JJSSSS', '....hh......', '..hhhh......', 'hhhh........', 'hh..........'], dy: -2, near: 'ss' },
  { from: ['SSS', '.h.', '.h.'], to: [...HEAD, ...HANDLE], dy: -4, near: 'ss' },
  // Kilof: łuk z dwoma ostrzami.
  { from: ['..S', 'hhS', '..S'], to: PICK, dy: -4, near: 'kkk' },
  { from: ['hhS', '..S'], to: PICK, dy: -6, near: 'kkk' },
  { from: ['SSS', '.h.', '.h.'], to: ['..JJJJJJ..', 'JJJJJJJJJJ', 'JJ......JJ', 'J........J', ...HANDLE.map(row => `..${row}..`)], dx: -2, dy: -4, near: 'kkk' },
]

const known = new Map<string, string[]>()

// Rekwizyty klatki w drobnych pikselach, `lift` pustych wierszy nad nimi na wyższego orka.
export function fineProps(grid: readonly string[], lift: number): string[] {
  const key = `${lift}|${grid.join('|')}`
  const cached = known.get(key)
  if (cached !== undefined) return cached
  const left = grid.map(row => [...row])
  const found: { tile: Tile; x: number; y: number }[] = []
  const all = grid.join('|')
  for (const tile of TILES) {
    if (tile.near !== undefined && !all.includes(tile.near)) continue
    const wide = tile.from[0]!.length
    for (let y = 0; y + tile.from.length <= grid.length; y += 1) {
      for (let x = 0; x + wide <= grid[0]!.length; x += 1) {
        const hit = tile.from.every((row, dy) => [...row].every((cell, dx) => cell === '.' || left[y + dy]![x + dx] === cell))
        if (!hit) continue
        tile.from.forEach((row, dy) => [...row].forEach((cell, dx) => { if (cell !== '.') left[y + dy]![x + dx] = '.' }))
        found.push({ tile, x, y })
      }
    }
  }
  const wide = grid[0]!.length * 2
  let out = [...Array.from({ length: lift }, () => '.'.repeat(wide)), ...smooth(left.map(row => row.join('')))]
  for (const { tile, x, y } of found) {
    // Kafel siada na siatce komórek, więc jego dwa kolory nie trafiają na trzeci.
    const top = Math.round((lift + y * 2 + (tile.dy ?? 0)) / CELL_H) * CELL_H
    out = overlay(out, tile.to, x * 2 + (tile.dx ?? 0), top)
  }
  if (known.size > 2000) known.clear()
  known.set(key, out)
  return out
}
