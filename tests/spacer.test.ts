import { expect, test } from 'claude-code/testing'
import type { Beneath } from 'claude-code'

import { FINE_COLORS } from '../hooks/fine-scene'
import { crowded } from '../hooks/octant'
import Spacer, { BODY, FINE_BODY, WAY_FRAMES, blocksOf, finePoseOf, firstWalker, poseOf, stepWalker, worldOf } from '../hooks/spacer'
import type { Body, SpacerProps, Walker } from '../hooks/spacer'
import { drawHeadless, headless } from '../hooks/vector'

const line = (x: number, y: number, columns: number): Beneath => ({ x, y, columns, rows: 1, kind: 'conversation' })
// Dwa akapity z przerwami, w których mieści się ork, jak w prawdziwej odpowiedzi. Obok końca linijki
// zostaje miejsce na skok.
const TALK = [line(0, 4, 24), line(0, 9, 30), line(0, 10, 12)]

function covers(me: Walker, beneath: readonly Beneath[], { wide, tall }: Body = BODY): boolean {
  return beneath.some(one => me.x < one.x + one.columns && me.x + wide > one.x && me.y - tall < (one.y + one.rows) * 2 && me.y > one.y * 2)
}

function live(me: Walker, beneath: readonly Beneath[], from: number, frames: number, see: (me: Walker, beat: number) => void = () => {}, body: Body = BODY): Walker {
  const world = worldOf(beneath, 40, 14, body)
  for (let beat = from; beat < from + frames; beat += 1) {
    me = stepWalker(me, world, beat)
    see(me, beat)
  }
  return me
}

test('ledges are the places where feet hold and the body covers no text', () => {
  expect(worldOf([], 40, 8).ledges).toEqual([{ y: 16, from: 0, to: 34 }])
  // Na linijce, dopóki trzyma ją pół stopy, i na dole obok drugiej, krótszej.
  expect(worldOf([line(0, 5, 20)], 40, 8).ledges).toEqual([{ y: 10, from: 0, to: 17 }, { y: 16, from: 20, to: 34 }])
  // Linijka tuż pod górną krawędzią nie mieści orka, a pełne płótno nie mieści go nigdzie.
  expect(worldOf(Array.from({ length: 8 }, (_, y) => line(0, y, 38)), 40, 8).ledges).toEqual([])
  // Ułamki komórek z Desktopu.
  expect(worldOf([line(0.4, 5.2, 19.8)], 40, 8).ledges[0]).toEqual({ y: 10, from: 0, to: 18 })
})

test('the blank foot of a reply frame is no floor, a one-line message with a background is', () => {
  // Pusty wiersz ramki styka się z paskiem jej prawej krawędzi.
  const edge: Beneath = { x: 39, y: 0, columns: 1, rows: 6, kind: 'conversation' }
  expect(worldOf([edge, line(0, 6, 40)], 40, 8).ledges).toEqual([{ y: 16, from: 0, to: 33 }])
  // Bez paska to wiadomość z tłem albo pełna linijka akapitu: Krux nie staje na jej tekście.
  expect(worldOf([line(0, 5, 40)], 40, 8).ledges).toEqual([{ y: 10, from: 0, to: 34 }])
  const paragraph = [line(0, 5, 40), line(0, 6, 34)]
  live(firstWalker(0), paragraph, 0, 2000, me => {
    if (me.act.kind !== 'hide') expect(covers(me, paragraph)).toBe(false)
  })
  // Dwa takie wiersze obok siebie to już malowane pole, na przykład wiadomość z tłem.
  expect(worldOf([line(0, 5, 40), line(0, 6, 40)], 40, 8).ledges[0]).toEqual({ y: 10, from: 0, to: 34 })
})

test('Krux walks, leaps between lines and never stands on text', () => {
  const kinds = new Set<string>()
  const heights = new Set<number>()
  const starts = new Set<number>()
  // Dwadzieścia wyjść, każde do pierwszej drzemki.
  for (let start = 0; start < 20_000; start += 1000) {
    live(firstWalker(start), TALK, start, WAY_FRAMES + 210, (me, beat) => {
      kinds.add(me.act.kind)
      if (me.act.kind === 'hide') return
      if (me.act.kind === 'rise') starts.add(me.x)
      // Także w locie: z własnej woli skacze tylko pustym powietrzem.
      expect([beat, me.act.kind, covers(me, TALK)]).toEqual([beat, me.act.kind, false])
      heights.add(me.y)
    })
  }
  expect([...kinds]).toEqual(expect.arrayContaining(['rise', 'stand', 'walk', 'leap', 'sit']))
  expect([...heights]).toEqual(expect.arrayContaining([8, 18, 28]))
  // Nie wychodzi po każdej turze w tym samym miejscu.
  expect(starts.size).toBeGreaterThan(8)
})

test('the fine Krux needs more room, keeps to whole cells and never covers text, whatever he does', { timeoutMs: 30_000 }, () => {
  expect(worldOf([line(0, 5, 20)], 40, 8, FINE_BODY).ledges).toEqual([{ y: 10, from: 0, to: 16 }, { y: 16, from: 20, to: 32 }])
  const talk = [line(0, 5, 24), line(0, 11, 26), line(0, 12, 12)]
  const kinds = new Set<string>()
  const wrong: unknown[] = []
  for (let start = 0; start < 20_000; start += 1000) {
    live(firstWalker(start), talk, start, WAY_FRAMES + 260, (me, beat) => {
      kinds.add(me.act.kind)
      for (const mood of ['calm', 'grumpy', 'proud'] as const) {
        const pose = finePoseOf(me, mood, beat)
        if (pose === null) continue
        const drawn = { ...me, y: pose.y + pose.rows.length / 2 }
        const strange = [...pose.rows.join('')].filter(cell => cell !== '.' && FINE_COLORS[cell] === undefined)
        if (pose.y % 2 !== 0 || pose.rows.length % 4 !== 0 || pose.rows.some(row => row.length !== 2 * FINE_BODY.wide) || strange.length > 0 || crowded(pose.rows).length > 0 || covers(drawn, talk, FINE_BODY)) wrong.push([beat, mood, me])
      }
    }, FINE_BODY)
  }
  expect(wrong.slice(0, 3)).toEqual([])
  for (const kind of ['rise', 'stand', 'walk', 'leap', 'sit', 'nap']) expect([kind, kinds.has(kind)]).toEqual([kind, true])
})

test('the fine Krux shows what he does: he steps, sits lower, shuts his eyes and pulls his legs up', () => {
  const at = (act: Walker['act'], x = 4, mood: 'calm' | 'grumpy' | 'proud' = 'calm') => finePoseOf({ ...firstWalker(0), x, y: 28, act }, mood, 10)!
  const drawn = (...args: Parameters<typeof at>) => at(...args).rows.join('\n')
  const stand = at({ kind: 'stand', until: 99 })
  expect([stand.y, stand.rows.length]).toEqual([28 - FINE_BODY.tall, 2 * FINE_BODY.tall])
  expect(drawn({ kind: 'walk', to: 20 }, 4)).not.toBe(drawn({ kind: 'walk', to: 20 }, 5))
  expect(at({ kind: 'sit', until: 99 }).rows.length).toBe(12)
  expect(drawn({ kind: 'sit', until: 99 })).toContain('r')
  expect(drawn({ kind: 'nap', until: 99 })).not.toContain('r')
  expect(drawn({ kind: 'nap', until: 99 }, 4, 'proud')).not.toContain('y')
  expect(drawn({ kind: 'sit', until: 99 }, 4, 'proud')).not.toContain('r')
  expect(drawn({ kind: 'sit', until: 99 }, 4, 'grumpy')).not.toBe(drawn({ kind: 'sit', until: 99 }))
  expect(at({ kind: 'hop', at: 8 }).y).toBe(stand.y - 4)
  // Wyrasta od czubka głowy i tak samo znika, zawsze stopami na linijce.
  expect([10, 8, 6, 4].map(from => at({ kind: 'rise', at: from }).rows.length)).toEqual([4, 8, 12, 16])
  expect([10, 9, 8].map(from => at({ kind: 'sink', at: from }).rows.length)).toEqual([12, 8, 4])
})

test('the fine Krux on the talk goes in octants on a terminal and in blocks on the desktop', () => {
  const draw = (fine: boolean, blocks: boolean) => {
    const surface = { ...headless(), isMotionReduced: false, onPointer: () => {} }
    surface.state = { me: { ...firstWalker(0), x: 4, y: 28, act: { kind: 'stand', until: 99 } }, beat: 1, told: false, waits: false }
    const props: SpacerProps = { mood: 'calm', outing: 0, blocks, fine, waits: false }
    return JSON.stringify(drawHeadless(Spacer as unknown as (props: SpacerProps, surface: never) => unknown, props, surface))
  }
  // Oktanty z bloku Unicode 16, których dawny rysunek nie ma.
  const hasOctants = (tree: string) => /[\u{1CD00}-\u{1CDE5}]/u.test(tree)
  expect([draw(true, false), draw(false, false), draw(true, true)].map(hasOctants)).toEqual([true, false, false])
  // Cień skóry ma tylko drobny rysunek.
  expect([draw(true, false), draw(false, false), draw(true, true)].map(tree => tree.includes(FINE_COLORS[2]!))).toEqual([true, false, true])
})

test('a short break between two turns does not bring him out', () => {
  expect(live(firstWalker(0), TALK, 0, WAY_FRAMES - 1).act.kind).toBe('hide')
  expect(live(firstWalker(0), TALK, 0, WAY_FRAMES + 10).act.kind).not.toBe('hide')
})

test('a scrolled line carries him up, a vanished one drops him, covered ground sends him away', () => {
  const on = (y: number): Walker => ({ ...firstWalker(0), x: 5, y, act: { kind: 'stand', until: 99 } })
  expect(live(on(18), [line(0, 8, 24)], 1, 1)).toMatchObject({ x: 5, y: 16, act: { kind: 'stand' } })
  expect(live(on(18), [], 1, 12)).toMatchObject({ x: 5, y: 28 })
  const full = Array.from({ length: 14 }, (_, y) => line(0, y, 38))
  expect(live(on(28), full, 1, 8).act.kind).toBe('hide')
  expect(poseOf(live(on(28), full, 1, 300), 'calm', 300)).toBeNull()
  // Gdy zrobi się miejsce, wychodzi sam.
  expect(live(live(on(28), full, 1, 300), [], 301, 20).act.kind).not.toBe('hide')
})

test('in a long silence he naps and asks for almost no redraws; a click wakes him for a while', () => {
  let me = live(firstWalker(0), TALK, 0, 1000)
  let drawn = 0
  let naps = 0
  me = live(me, TALK, 1000, 2000, next => {
    if (next !== me) drawn += 1
    me = next
    if (next.act.kind === 'nap') naps += 1
  })
  expect(naps).toBeGreaterThan(1500)
  expect(drawn).toBeLessThan(300)
  const poked: Walker = { ...me, act: { kind: 'nap', until: 99_999 }, poked: true }
  expect(live(poked, TALK, 3000, 1).act.kind).toBe('hop')
  const after = new Set<string>()
  live(poked, TALK, 3000, 200, next => after.add(next.act.kind))
  expect(after).not.toContain('nap')
})

test('on the desktop every pixel sits in exactly one block', () => {
  const rows = ['.gggg.', 'grggrg', '.tggt.', 'gbbbbg', '.bGGb.', '.G..G.']
  const canvas = rows.map(row => [...row].map(() => '.'))
  for (const { x, y, width, height, cell } of blocksOf(rows)) {
    for (let dy = 0; dy < height; dy += 1) for (let dx = 0; dx < width; dx += 1) {
      expect(canvas[y + dy]![x + dx]).toBe('.')
      canvas[y + dy]![x + dx] = cell
    }
  }
  expect(canvas.map(row => row.join(''))).toEqual(rows)
})
