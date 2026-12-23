import { expect, test } from 'claude-code/testing'
import { PALETTE, UNDERLAY } from '../hooks/palette'
import Underlay, { underlayGrid } from '../hooks/underlay'
import type { UnderlayProps } from '../hooks/underlay'

const REST = { heat: 0.3, dust: 0, gold: 0 }
const WORK = { ...REST, heat: 1 }
const filled = (grid: readonly string[], from = 0, to = Infinity) => grid.reduce((sum, row) => sum + [...row.slice(from, to)].filter(cell => cell !== '.').length, 0)

test('the layer fills its box, uses only cells every palette knows, and stays empty where nothing fits', () => {
  for (const [width, height] of [[40, 20], [80, 32], [120, 52], [160, 60], [240, 180]] as const) {
    for (const frame of [0, 7, 300]) {
      const grid = underlayGrid(width, height, frame, { heat: 1, dust: 1, gold: 1 }, true)
      expect([grid.length, new Set(grid.map(row => row.length)).size, grid[0]!.length]).toEqual([height, 1, width])
      const strange = [...new Set(grid.join(''))].filter(cell => cell !== '.' && (UNDERLAY.dark[cell] === undefined || UNDERLAY.light[cell] === undefined || PALETTE[cell] === undefined))
      expect([width, frame, strange]).toEqual([width, frame, []])
    }
  }
  expect(underlayGrid(120, 0, 0, REST, true)).toEqual([])
})

test('the text side of the window keeps only loose crumbs of rock, the timber stands on the right', () => {
  for (const width of [100, 120, 160, 200]) {
    const grid = underlayGrid(width, 60, 5, { heat: 1, dust: 1, gold: 1 }, true)
    const half = Math.floor(width / 2) - 4
    expect(filled(grid, 0, half) / (half * 60)).toBeLessThan(0.01)
    expect(grid.slice(6, 50).every(row => row.slice(half).includes('Ex'))).toBe(true)
  }
  // Wąskie okno należy do tekstu: bez stempli i lampy.
  expect(underlayGrid(80, 60, 0, WORK, true).join('')).not.toMatch(/[ExhC]/u)
})

test('the picture stands at rest and moves a little at work', () => {
  const rest = underlayGrid(140, 52, 0, REST, false)
  expect(underlayGrid(140, 52, 99, REST, false)).toEqual(rest)
  const [a, b] = [10, 11].map(frame => underlayGrid(140, 52, frame, WORK, true).join(''))
  const moved = [...a!].filter((cell, at) => cell !== b![at]).length
  expect(moved).toBeGreaterThan(0)
  expect(moved).toBeLessThan(24)
})

test('the canvas ticks only during work, writes nothing at rest and stays under the tree limit', () => {
  let tick = () => {}
  let writes = 0
  const surface = {
    state: undefined as unknown,
    columns: 0,
    rows: 0,
    setState(next: unknown) { writes += 1; surface.state = next },
    every(_ms: number, fn: () => void) { tick = fn; return () => {} },
    elements: { Box: (props: unknown) => ({ type: 'Box', props }), Text: (props: unknown) => ({ type: 'Text', props }) },
  }
  const props: UnderlayProps = { ...REST, columns: 400, rows: 200, foot: 14, light: false, still: false }
  Underlay(props, surface as never)
  expect(writes).toBe(1)
  tick()
  expect(writes).toBe(1)
  const work = { ...props, heat: 1, dust: 1, gold: 1 }
  expect(JSON.stringify(Underlay(work, surface as never)).length).toBeLessThan(100_000)
  tick()
  expect(surface.state).toEqual({ frame: 1, live: true })
  Underlay({ ...work, still: true }, surface as never)
  tick()
  expect(surface.state).toEqual({ frame: 1, live: false })
})
