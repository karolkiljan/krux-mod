import { expect, test } from 'claude-code/testing'

import { PALETTE, UNDERLAY } from '../hooks/palette'
import { FINE_COLORS } from '../hooks/fine-scene'
import { crowded } from '../hooks/octant'
import Shaft, { SHAFT_MAX_COLUMNS, SHAFT_MIN, fineClimberPose, fineShaftGrid, firstClimber, onLadder, shaftGrid, shaftOf, stepClimber } from '../hooks/shaft'
import type { Climber, ShaftProps } from '../hooks/shaft'
import { BODY, FINE_BODY, WAY_FRAMES } from '../hooks/spacer'
import { UNDERLAY_MAX_ROWS } from '../hooks/underlay'

// Od najciaśniejszego pasa po najwyższe okno, jakie dostaje płótno.
const SIZES = [
  [SHAFT_MIN.columns, SHAFT_MIN.rows],
  [SHAFT_MIN.columns, UNDERLAY_MAX_ROWS],
  [20, 26],
  [25, 31],
  [SHAFT_MAX_COLUMNS, SHAFT_MIN.rows],
  [SHAFT_MAX_COLUMNS, UNDERLAY_MAX_ROWS],
] as const
// Dawny Krux i drobny, większy.
const BODIES = [BODY, FINE_BODY] as const

const isResting = ({ act }: Climber) => act.kind === 'sit' || act.kind === 'nap' || act.kind === 'stand'

test('the decks and ladders fill the lane from the band to the top, in colours both terminal themes know', () => {
  for (const body of BODIES) for (const [columns, rows] of SIZES) {
    const grid = shaftGrid(columns, rows, null, body)
    expect([grid.length, ...new Set(grid.map(row => row.length))]).toEqual([rows * 2, columns])
    expect([...new Set(grid.join(''))].filter(cell => cell !== '.' && (UNDERLAY.dark[cell] === undefined || UNDERLAY.light[cell] === undefined))).toEqual([])
    const { floors, ladders } = shaftOf(columns, rows, body)
    // Nad najwyższym pomostem mieści się ork, a drugiego takiego piętra już nie. Drobny stoi na siatce komórek.
    const top = floors.at(-1)!.y
    expect([columns, rows, floors.length > 1, floors[0]!.y === rows * 2 - (body === BODY ? 1 : 2), top >= body.tall, top < body.tall + 14]).toEqual([columns, rows, true, true, true, true])
    // Drabina stoi na jednym pomoście i sięga następnego: cały ork ma na obu miejsce obok niej i na niej.
    for (const [k, x] of ladders.entries()) for (const { y, from, to } of [floors[k]!, floors[k + 1]!]) {
      expect([columns, rows, k, onLadder(x, body) >= from, onLadder(x, body) + body.wide <= to]).toEqual([columns, rows, k, true, true])
      expect(grid[y]!.slice(from, to)).not.toContain('.')
    }
  }
})

test('Krux walks the decks and climbs the ladders step by step, and gets to every deck', { timeoutMs: 30_000 }, () => {
  for (const body of BODIES) for (const [columns, rows] of SIZES) {
    const shaft = shaftOf(columns, rows, body)
    const visited = new Set<number>()
    const seats = new Set<number>()
    const kinds = new Set<string>()
    const wrong: unknown[] = []
    let me = firstClimber(0)
    // Z drzemkami jedna wyprawa trwa około minuty, a cel jest losowy: na każdy pomost po kilkanaście.
    for (let beat = 1; beat < 8000 * shaft.floors.length; beat += 1) {
      const before = me
      me = stepClimber(me, shaft, beat)
      kinds.add(me.act.kind)
      if (me.act.kind === 'hide') continue
      const deck = shaft.floors.findIndex(({ y, from, to }) => y === me.y && me.x >= from && me.x + body.wide <= to)
      const isOnLadder = shaft.ladders.some((x, k) => me.x === onLadder(x, body) && me.y <= shaft.floors[k]!.y && me.y >= shaft.floors[k + 1]!.y)
      if (isResting(me)) visited.add(deck)
      if (me.act.kind === 'sit') seats.add(me.x)
      // Nic nie pojawia się skokiem: najwyżej piksel na klatkę, a wchodzi od dołu.
      const isSmooth = before.act.kind === 'hide' ? me.act.kind === 'rise' && me.y === shaft.floors[0]!.y : Math.abs(me.x - before.x) + Math.abs(me.y - before.y) <= 1
      if (!isSmooth || !(me.act.kind === 'climb' ? isOnLadder : deck >= 0)) wrong.push([beat, me])
    }
    expect([columns, rows, wrong.slice(0, 3)]).toEqual([columns, rows, []])
    expect([columns, rows, [...visited].sort((a, b) => a - b)]).toEqual([columns, rows, shaft.floors.map((_, k) => k)])
    // Siada w różnych miejscach pomostu, nie zawsze pod drabiną.
    expect(seats.size).toBeGreaterThan(5)
    expect([...kinds]).toEqual(expect.arrayContaining(['rise', 'stand', 'walk', 'climb', 'sit', 'nap']))
  }
})

test('the fine Krux keeps two colours in a cell on every deck and halfway up every ladder', () => {
  const poses = new Set<string>()
  for (const [columns, rows] of [SIZES[0], SIZES[2]]) {
    const shaft = shaftOf(columns, rows, FINE_BODY)
    const wrong: unknown[] = []
    let me = firstClimber(0)
    for (let beat = 1; beat < 3000; beat += 1) {
      const before = me
      me = stepClimber(me, shaft, beat)
      if (me === before) continue
      const pose = fineClimberPose(me, 'calm', beat)
      if (me.act.kind === 'climb') poses.add(`${me.y % 2} ${pose!.rows.join('|')}`)
      const grid = fineShaftGrid(columns, rows, pose)
      const strange = [...new Set(grid.join(''))].filter(cell => cell !== '.' && FINE_COLORS[cell] === undefined)
      if (grid.length !== rows * 4 || grid.some(row => row.length !== columns * 2) || strange.length > 0 || crowded(grid).length > 0) wrong.push([beat, me, strange, crowded(grid)])
    }
    expect([columns, rows, wrong.slice(0, 3)]).toEqual([columns, rows, []])
  }
  // Dwa chwyty, każdy na siatce komórek i w pół komórki.
  expect(poses.size).toBe(4)
})

// Płótno na sztucznej powierzchni: liczy zapisy i pokazuje, czy na rysunku jest zielona skóra Kruxa.
function mounted(first: ShaftProps) {
  let tick = () => {}
  const seen = { writes: 0, posts: [] as unknown[] }
  let props = first
  let tree: unknown
  const surface = {
    state: undefined as unknown,
    // Silnik podaje rozmiar dopiero po ułożeniu ekranu, a deski mają stać od pierwszego rysunku.
    columns: 0,
    rows: 0,
    isWindowFocused: true,
    setState(next: unknown) { seen.writes += 1; surface.state = next; tree = Shaft(props, surface as never) },
    every(_ms: number, fn: () => void) { tick = fn; return () => {} },
    post(data: unknown) { seen.posts.push(data) },
    elements: { Box: (given: unknown) => ({ type: 'Box', given }), Text: (given: unknown) => ({ type: 'Text', given }) },
  }
  const draw = (next: Partial<ShaftProps> = {}) => { props = { ...props, ...next }; tree = Shaft(props, surface as never) }
  draw()
  return {
    seen,
    surface,
    draw,
    step: (frames: number) => { for (let i = 0; i < frames; i += 1) tick() },
    me: () => (surface.state as { me: Climber }).me,
    size: () => JSON.stringify(tree).length,
    isSeen: () => JSON.stringify(tree).includes(PALETTE.g!),
  }
}

const PROPS: ShaftProps = { columns: 20, rows: 26, mood: 'calm', light: false, octants: false, outing: 0, waits: true }

test('the shaft says once a turn that it stands, and while Krux is in the forge its decks cost nothing', () => {
  const shaft = mounted(PROPS)
  const { writes } = shaft.seen
  shaft.step(500)
  expect(shaft.seen).toEqual({ writes, posts: [{ isUp: true }] })
  expect(shaft.isSeen()).toBe(false)
  shaft.draw({ mood: 'proud' })
  expect(shaft.seen.posts.length).toBe(1)
  shaft.draw({ outing: 1 })
  shaft.draw({ waits: false })
  shaft.step(50)
  expect(shaft.seen.posts.length).toBe(2)
})

test('he needs the whole way from the forge, and work takes him off the ladder at once', () => {
  const shaft = mounted(PROPS)
  shaft.step(100)
  shaft.draw({ waits: false })
  shaft.step(WAY_FRAMES - 1)
  expect(shaft.isSeen()).toBe(false)
  shaft.step(12)
  expect(shaft.isSeen()).toBe(true)
  for (let i = 0; i < 2000 && shaft.me().act.kind !== 'climb'; i += 1) shaft.step(1)
  shaft.step(3)
  expect(shaft.me().act.kind).toBe('climb')
  // Praca: znika z tym samym rysunkiem, a po niej idzie od nowa z dołu.
  shaft.draw({ waits: true })
  expect(shaft.isSeen()).toBe(false)
  shaft.step(5)
  shaft.draw({ waits: false })
  expect(shaft.isSeen()).toBe(false)
  shaft.step(WAY_FRAMES - 6)
  expect(shaft.isSeen()).toBe(false)
  shaft.step(12)
  expect([shaft.isSeen(), shaft.me().y]).toEqual([true, 51])
})

test('a sitting or sleeping Krux asks for no drawing, and nobody looking means he stops after his move', () => {
  const shaft = mounted({ ...PROPS, waits: false })
  const rests = new Set<string>()
  for (let i = 0; i < 4000; i += 1) {
    const before = shaft.me()
    const { writes } = shaft.seen
    shaft.step(1)
    if (isResting(before) && shaft.me() === before) {
      rests.add(before.act.kind)
      expect(shaft.seen.writes).toBe(writes)
    }
  }
  expect([...rests]).toEqual(expect.arrayContaining(['sit', 'nap']))
  for (let i = 0; i < 4000 && shaft.me().act.kind !== 'climb'; i += 1) shaft.step(1)
  shaft.surface.isWindowFocused = false
  shaft.step(400)
  const place = shaft.me()
  expect(isResting(place)).toBe(true)
  shaft.step(2000)
  expect(shaft.me()).toBe(place)
  shaft.surface.isWindowFocused = true
  shaft.step(800)
  expect(shaft.me()).not.toBe(place)
})

test('a new canvas leads him another way each turn', () => {
  const ways = [1, 2, 3, 4, 5, 6].map(outing => {
    const shaft = mounted({ ...PROPS, outing, waits: false })
    shaft.step(WAY_FRAMES + 60)
    return `${shaft.me().x},${shaft.me().y}`
  })
  expect(new Set(ways).size).toBeGreaterThan(2)
})

test('the tallest shaft stays far under the limit of the tree', { timeoutMs: 30_000 }, () => {
  for (const octants of [false, true]) {
    const shaft = mounted({ ...PROPS, columns: SHAFT_MAX_COLUMNS, rows: UNDERLAY_MAX_ROWS, octants, waits: false })
    for (let i = 0; i < 400; i += 1) {
      shaft.step(1)
      expect(shaft.size()).toBeLessThan(60_000)
    }
    expect([octants, shaft.isSeen()]).toEqual([octants, true])
  }
})
