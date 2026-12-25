import { expect, test } from 'claude-code/testing'

import { FINE_H, FINE_PALETTE, FINE_W, fineFrame } from '../hooks/fine'
import { OCTANTS, crowded, enlarge, octantRuns, overlay } from '../hooks/octant'
import { PALETTE } from '../hooks/palette'
import { MATES } from '../hooks/roster'
import type { Face } from '../hooks/apron'
import { ACTS } from '../hooks/sprites'
import { STAND, entryOf, moodOf, pad, walker } from '../hooks/stage'

const FACES: readonly Face[] = ['Krux', null, ...MATES]

test('every octant pattern has its own character and the known ones land where Unicode put them', async () => {
  expect(new Set(OCTANTS).size).toBe(256)
  expect(OCTANTS[0]).toBe(' ')
  expect(OCTANTS[255]).toBe('█')
  // BLOCK OCTANT-3 i BLOCK OCTANT-2345678: pierwszy i ostatni kod bloku.
  expect(OCTANTS[0b0000_0100]).toBe('\u{1CD00}')
  expect(OCTANTS[0b1111_1110]).toBe('\u{1CDE5}')
  expect(OCTANTS[0b0000_1111]).toBe('▀')
  expect(OCTANTS[0b0101_0101]).toBe('▌')
})

test('a cell in front takes the whole cell, so two things never mix a third colour', async () => {
  const back = ['bbbb', 'bbbb', 'bbbb', 'bbbb']
  expect(overlay(back, ['g.', '..', '..', 'gr'], 2, 0)).toEqual(['bbg.', 'bb..', 'bb..', 'bbgr'])
  expect(crowded(['gr', 'b.', '..', '..'])).toEqual([[0, 0, 'bgr.']])
  expect(crowded(enlarge(['gr', 'b.']))).toEqual([])
})

test('octant runs keep ink and ground and join neighbours of the same colours', async () => {
  const [line] = octantRuns(['gg..', 'gg..', 'rr..', 'rr..'], { g: '#00ff00', r: '#ff0000' })
  expect(line).toEqual([{ text: '▀', color: '#00ff00', backgroundColor: '#ff0000' }, { text: ' ' }])
})

test('every act has a fine drawing for every orc and mood, with at most two colours in a cell', async () => {
  for (const face of FACES) {
    for (const act of Object.values(ACTS).flat()) {
      if (act.who !== undefined && (face === null || !act.who.includes(face))) continue
      const frames = [...entryOf(act), ...Array.from({ length: act.length }, (_, t) => act.loop(t, t))]
      for (const mood of ['calm', 'grumpy', 'proud'] as const) {
        for (const rows of frames) {
          const fine = fineFrame(moodOf(pad(rows), mood, false), face)
          if (fine === null) throw new Error(`${act.name} (${face}, ${mood}): nie widać głowy`)
          const shape = fine.length === FINE_H && fine.every(row => row.length === FINE_W)
          const strange = [...new Set(fine.join(''))].filter(cell => cell !== '.' && FINE_PALETTE[cell] === undefined && PALETTE[cell] === undefined)
          if (!shape || strange.length > 0 || crowded(fine).length > 0) throw new Error(`${act.name} (${face}, ${mood}): ${strange.join('')} ${crowded(fine).join(' ')}`)
        }
      }
    }
  }
})

test('the fine orc keeps the look, the mood and the step of the pose', async () => {
  const calm = fineFrame(STAND)!
  expect(calm.join('').split('r').length - 1).toBe(8)
  expect(fineFrame(moodOf(STAND, 'calm', true))!.join('')).not.toContain('r')
  expect(fineFrame(moodOf(STAND, 'proud', false))!.join('')).toContain('y')
  expect(fineFrame(moodOf(STAND, 'grumpy', false))!.join('\n')).not.toBe(calm.join('\n'))
  expect(fineFrame(walker(0))!.join('\n')).not.toBe(fineFrame(walker(1))!.join('\n'))
  expect(fineFrame(walker(0, 'left'))!.join('\n')).not.toBe(fineFrame(walker(0, 'right'))!.join('\n'))
})
