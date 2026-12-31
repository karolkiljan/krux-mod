import { expect, test } from 'claude-code/testing'

import Forge from '../hooks/forge'
import type { ForgeProps } from '../hooks/forge'
import Mine from '../hooks/mine'
import Underlay from '../hooks/underlay'

// Płótno w oknie, któremu można zabrać fokus: liczy zapisy, bo każdy zapis to nowy rysunek.
function windowed() {
  let tick = () => {}
  const surface = {
    state: undefined as { frame: number } | undefined,
    writes: 0,
    columns: 0,
    rows: 0,
    isWindowFocused: true as boolean | undefined,
    post() {},
    setState(next: unknown) { surface.writes += 1; surface.state = next as { frame: number } },
    every(_ms: number, fn: () => void) { tick = fn; return () => {} },
    elements: { Box: (props: unknown) => ({ type: 'Box', props }), Text: (props: unknown) => ({ type: 'Text', props }) },
  }
  return { surface, tick: () => tick() }
}

const BAND: ForgeProps = { variant: 'band', scale: 1, still: false, rest: false, slots: 2, bubbleRows: true, orcs: [{ key: 'krux', face: 'Krux', scene: 'hammer', mood: 'calm' }], bubble: null }
const HOT = { heat: 1, dust: 0, gold: 0, light: false, still: false }
const CANVASES: readonly (readonly [string, (surface: never) => unknown])[] = [
  ['forge', surface => Forge(BAND, surface)],
  ['underlay', surface => Underlay({ ...HOT, columns: 120, rows: 40, foot: 14 }, surface)],
  ['mine', surface => Mine({ ...HOT, columns: 60, rows: 20 } as never, surface)],
]

test('a window without focus keeps the last frame, also at work, and goes on from it when the focus is back', () => {
  for (const [name, draw] of CANVASES) {
    const { surface, tick } = windowed()
    const step = (times: number) => { for (let i = 0; i < times; i += 1) { tick(); draw(surface as never) } }
    draw(surface as never)
    step(12)
    const before = surface.state!.frame
    expect([name, before > 0]).toEqual([name, true])
    surface.isWindowFocused = false
    draw(surface as never)
    const writes = surface.writes
    step(100)
    expect([name, surface.state!.frame, surface.writes]).toEqual([name, before, writes])
    surface.isWindowFocused = true
    step(1)
    expect([name, surface.state!.frame]).toEqual([name, before + 1])
  }
})

test('a surface that does not say whether it has the focus keeps moving', () => {
  for (const [name, draw] of CANVASES) {
    const { surface, tick } = windowed()
    surface.isWindowFocused = undefined
    draw(surface as never)
    for (let i = 0; i < 12; i += 1) { tick(); draw(surface as never) }
    expect([name, surface.state!.frame > 0]).toEqual([name, true])
  }
})
