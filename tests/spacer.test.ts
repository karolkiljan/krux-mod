import { expect, test } from 'claude-code/testing'
import type { Beneath } from 'claude-code'

import { BODY, blocksOf, firstWalker, poseOf, stepWalker, worldOf } from '../hooks/spacer'
import type { Input, Walker } from '../hooks/spacer'

const WORK: Input = { working: true, cue: null }
const REST: Input = { working: false, cue: null }
const line = (x: number, y: number, columns: number): Beneath => ({ x, y, columns, rows: 1, kind: 'conversation' })
// Dwa akapity z przerwami, w których mieści się ork, jak w prawdziwej odpowiedzi. Obok końca linijki
// zostaje miejsce na skok.
const TALK = [line(0, 4, 24), line(0, 9, 30), line(0, 10, 12)]

function covers(me: Walker, beneath: readonly Beneath[]): boolean {
  return beneath.some(one => me.x < one.x + one.columns && me.x + BODY > one.x && me.y - BODY < (one.y + one.rows) * 2 && me.y > one.y * 2)
}

function live(me: Walker, beneath: readonly Beneath[], input: Input, from: number, frames: number, see: (me: Walker, beat: number) => void = () => {}): Walker {
  const world = worldOf(beneath, 40, 14)
  for (let beat = from; beat < from + frames; beat += 1) {
    me = stepWalker(me, world, input, beat)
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
  live(firstWalker(0), paragraph, REST, 0, 2000, me => {
    if (me.act.kind !== 'hide') expect(covers(me, paragraph)).toBe(false)
  })
  // Dwa takie wiersze obok siebie to już malowane pole, na przykład wiadomość z tłem.
  expect(worldOf([line(0, 5, 40), line(0, 6, 40)], 40, 8).ledges[0]).toEqual({ y: 10, from: 0, to: 34 })
})

test('Krux walks, leaps between lines and never stands on text', () => {
  const kinds = new Set<string>()
  const heights = new Set<number>()
  live(firstWalker(0), TALK, WORK, 0, 3000, (me, beat) => {
    kinds.add(me.act.kind)
    if (me.act.kind !== 'hide') {
      // Także w locie: z własnej woli skacze tylko pustym powietrzem.
      expect([beat, me.act.kind, covers(me, TALK)]).toEqual([beat, me.act.kind, false])
      heights.add(me.y)
    }
  })
  expect([...kinds]).toEqual(expect.arrayContaining(['rise', 'stand', 'walk', 'leap']))
  expect([...heights]).toEqual(expect.arrayContaining([8, 18, 28]))
})

test('a scrolled line carries him up, a vanished one drops him, covered ground sends him away', () => {
  const on = (y: number): Walker => ({ ...firstWalker(0), x: 5, y, act: { kind: 'stand', until: 99 } })
  expect(live(on(18), [line(0, 8, 24)], WORK, 1, 1)).toMatchObject({ x: 5, y: 16, act: { kind: 'stand' } })
  expect(live(on(18), [], WORK, 1, 12)).toMatchObject({ x: 5, y: 28 })
  const full = Array.from({ length: 14 }, (_, y) => line(0, y, 38))
  expect(live(on(28), full, WORK, 1, 8).act.kind).toBe('hide')
  expect(poseOf(live(on(28), full, WORK, 1, 300), 'calm', 300)).toBeNull()
  // Gdy zrobi się miejsce, wychodzi sam.
  expect(live(live(on(28), full, WORK, 1, 300), [], WORK, 301, 20).act.kind).not.toBe('hide')
})

test('green tests cheer him, red ones make him stomp, once each', () => {
  const me = live(firstWalker(0), [], WORK, 0, 12)
  const kinds = (happy: boolean) => {
    const seen: string[] = []
    live(me, [], { working: true, cue: { id: 7, happy } }, 12, 60, one => { if (seen.at(-1) !== one.act.kind) seen.push(one.act.kind) })
    return seen.filter(kind => kind === 'cheer' || kind === 'stomp')
  }
  expect([kinds(true), kinds(false)]).toEqual([['cheer'], ['stomp']])
})

test('in a long silence he naps and asks for almost no redraws', () => {
  let me = live(firstWalker(0), TALK, REST, 0, 1000)
  let drawn = 0
  let naps = 0
  me = live(me, TALK, REST, 1000, 2000, next => {
    if (next !== me) drawn += 1
    me = next
    if (next.act.kind === 'nap') naps += 1
  })
  expect(naps).toBeGreaterThan(1500)
  expect(drawn).toBeLessThan(300)
  // Robota budzi od razu.
  const napping: Walker = { ...me, act: { kind: 'nap', until: 99_999 } }
  expect(live(napping, TALK, WORK, 3000, 1).act.kind).not.toBe('nap')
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
