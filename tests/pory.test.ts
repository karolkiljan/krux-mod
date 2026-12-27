import { expect, test } from 'claude-code/testing'

import type { ForgeProps } from '../hooks/forge'
import Forge from '../hooks/forge'
import type { Face } from '../hooks/apron'
import { bandPlan } from '../hooks/band'
import type { BandInput } from '../hooks/band'
import { fineFrame } from '../hooks/fine'
import { FINE_COLORS } from '../hooks/fine-scene'
import { CALM } from '../hooks/mood'
import { crowded } from '../hooks/octant'
import { MATES } from '../hooks/roster'
import { DUET_FRAMES, PALETTE, duetFrames, duetPose, seasonDuet, visitPool } from '../hooks/sprites'
import { pad } from '../hooks/stage'
import { drawHeadless, headless } from '../hooks/vector'

const KINDS = ['mouse', 'snow', 'sparks'] as const
const ink = (rows: readonly string[]) => rows.join('').replace(/\./gu, '').length

test('the season decides the game: snow in winter, sparklers on New Year’s Eve and New Year’s Day', async () => {
  const on = (month: number, day: number) => seasonDuet(month, day)
  expect([on(11, 30), on(12, 1), on(12, 30), on(12, 31), on(1, 1), on(1, 2), on(2, 28), on(3, 1), on(7, 1)]).toEqual([null, 'snow', 'snow', 'sparks', 'sparks', 'snow', 'snow', null, null])
})

test('the new visits stay in the palette, start and end with empty hands, and both orcs have a fine drawing', async () => {
  const faces: readonly Face[] = ['Krux', ...MATES]
  for (const kind of KINDS) {
    const last = duetFrames(kind) - 1
    expect([kind, last > DUET_FRAMES, ink(duetPose(kind, 0).prop), ink(duetPose(kind, last).prop)]).toEqual([kind, true, 0, 0])
    for (let t = 0; t <= last; t += 1) {
      const { host, guest, prop, signs } = duetPose(kind, t)
      const cells = [host, guest, prop, ...(signs ?? []).map(one => one.rows)].flat().join('')
      expect([kind, t, [...cells].filter(cell => cell !== '.' && PALETTE[cell] === undefined)]).toEqual([kind, t, []])
      // Rekwizyt zostaje między orkami, a znak ma najwyżej pięć wierszy i pięć kolumn.
      expect([kind, t, pad(prop).every(row => /^\.{7}/u.test(row) && !/[^.]/u.test(row.slice(14)))]).toEqual([kind, t, true])
      expect([kind, t, (signs ?? []).every(one => one.rows.length === 5 && one.rows.every(row => row.length <= 5))]).toEqual([kind, t, true])
      for (const face of faces) for (const rows of [host, guest]) {
        const fine = fineFrame(rows, face)
        if (fine === null || crowded(fine).length > 0) throw new Error(`${kind} ${t} (${String(face)})`)
        expect([...new Set(fine.join(''))].filter(cell => cell !== '.' && FINE_COLORS[cell] === undefined)).toEqual([])
      }
    }
  }
})

test('there is one mouse: in the hand, on the floor or on Krux’s head, never twice', async () => {
  for (let t = 1; t < duetFrames('mouse') - 1; t += 1) {
    const { prop, signs } = duetPose('mouse', t)
    const seen = [ink(prop) > 0, (signs ?? []).some(one => one.who === 'host' && one.rows.join('').includes('8'))]
    expect([t, seen.filter(Boolean).length]).toEqual([t, 1])
  }
})

// Południe UTC: ten sam dzień i ten sam los odwiedzin w każdej strefie, na Macu i w chmurze. O tych minutach
// każda z zabaw trafia się szybko.
const EVE = new Date(Date.UTC(2026, 11, 31, 12, 25))
const JANUARY = new Date(Date.UTC(2027, 0, 20, 12, 11))
const JULY = new Date(Date.UTC(2026, 6, 10, 12, 25))

test('at rest the season joins the usual visits without taking them over', async () => {
  const count = (today: Date) => {
    const pool = visitPool('calm', true, today)
    return [...KINDS.map(kind => pool.filter(one => one === kind).length), pool.length]
  }
  expect([count(JULY), count(JANUARY), count(EVE)]).toEqual([[1, 0, 0, 8], [1, 1, 0, 9], [1, 0, 2, 10]])
})

test('at work, or with an angry Krux, nobody brings a mouse, throws snow or lights sparklers', async () => {
  for (const today of [JULY, JANUARY, EVE]) for (const [mood, isRest] of [['calm', false], ['grumpy', false], ['grumpy', true]] as const) {
    const pool = visitPool(mood, isRest, today)
    expect([mood, isRest, pool.length > 0, KINDS.some(kind => pool.includes(kind))]).toEqual([mood, isRest, true, false])
  }
})

// Prawdziwe płótno w spoczynku: zabawa sama się losuje, gra do końca, a gość wraca do kwater.
for (const [kind, today] of [['mouse', JULY], ['snow', JANUARY], ['sparks', EVE]] as const) {
  test(`the canvas at rest plays ${kind} to its end and the visitor goes home`, { timeoutMs: 30_000 }, async () => {
    const input: BandInput = { working: false, activity: null, strikes: 1, total: 1, moods: CALM, members: [], held: null, waiting: false, still: false, now: today.getTime(), columns: 150, rows: 10, hasClient: true, fine: true }
    const props = bandPlan(input).stage!.props as ForgeProps
    const surface = headless()
    const now = () => surface.state as { actors: object; duet?: { kind: string } }
    const until = (isDone: () => boolean, frames: number) => {
      for (let i = 0; i < frames && !isDone(); i += 1) {
        surface.tick?.()
        drawHeadless(Forge as never, props, surface)
      }
      return isDone()
    }
    drawHeadless(Forge as never, props, surface)
    expect(until(() => now().duet?.kind === kind, 6000)).toBe(true)
    expect(until(() => now().duet === undefined && Object.keys(now().actors).length === 1, 400)).toBe(true)
  })
}
