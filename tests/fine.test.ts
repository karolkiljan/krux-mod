import { expect, test } from 'claude-code/testing'

import type { ForgeProps } from '../hooks/forge'
import Forge from '../hooks/forge'
import { bandPlan } from '../hooks/band'
import type { BandInput } from '../hooks/band'
import { FINE_H, FINE_PALETTE, FINE_W, SHORT_H, LINE_HEAD, fineFrame } from '../hooks/fine'
import { fineHearth } from '../hooks/fine-hearth'
import { FINE_COLORS, FINE_ROWS, fineBubble, fineFar, fineScene, skullCells } from '../hooks/fine-scene'
import { CALM } from '../hooks/mood'
import { OCTANTS, crowded, enlarge, octantRuns, overlay } from '../hooks/octant'
import { PALETTE } from '../hooks/palette'
import { MATES } from '../hooks/roster'
import type { Face } from '../hooks/apron'
import { SMOOTH_PALETTE, smooth } from '../hooks/smooth'
import { ACTS, annexGrid, duetFrames, duetPose, farPose, roomGrid, sliceRuns, withEffort, withTalk } from '../hooks/sprites'
import type { DuetKind } from '../hooks/sprites'
import { STAND, entryOf, moodOf, pad, walker } from '../hooks/stage'
import { drawsOctants } from '../hooks/terminal'
import { TILE_PALETTE, fineProps } from '../hooks/tiles'
import { drawHeadless, headless, svgOf } from '../hooks/vector'

const FACES: readonly Face[] = ['Krux', null, ...MATES]

// Siatka gotowa do druku: znane kolory, najwyżej dwa w komórce.
function clean(name: string, grid: readonly string[]): void {
  const strange = [...new Set(grid.join(''))].filter(cell => cell !== '.' && FINE_COLORS[cell] === undefined)
  if (strange.length > 0 || crowded(grid).length > 0) throw new Error(`${name}: ${strange.join('')} ${crowded(grid).join(' ')}`)
}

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

test('a cell in front shows the back only where two colours are enough', async () => {
  const back = ['bbbb', 'bbbb', 'bbbb', 'bbbb']
  expect(overlay(back, ['g.', '..', '..', 'gr'], 2, 0)).toEqual(['bbg.', 'bb..', 'bb..', 'bbgr'])
  expect(overlay(back, ['g.', '..', '..', 'gg'], 2, 0)).toEqual(['bbgb', 'bbbb', 'bbbb', 'bbgg'])
  expect(overlay(['bbbb', 'bbbb', 'bbbb', 'bbbt'], ['g.', '..', '..', 'g.'], 2, 0)).toEqual(['bbg.', 'bb..', 'bb..', 'bbg.'])
  expect(crowded(['gr', 'b.', '..', '..'])).toEqual([[0, 0, 'bgr.']])
  expect(crowded(enlarge(['gr', 'b.']))).toEqual([])
})

test('octant runs keep ink and ground and join neighbours of the same colours', async () => {
  const [line] = octantRuns(['gg..', 'gg..', 'rr..', 'rr..'], { g: '#00ff00', r: '#ff0000' })
  expect(line).toEqual([{ text: '▀', color: '#00ff00', backgroundColor: '#ff0000' }, { text: ' ' }])
})

// Osobny test na scenę i wysokość pasa: silnik testów daje każdemu 5 sekund.
for (const [scene, acts] of Object.entries(ACTS)) for (const short of [false, true]) {
  test(`every ${scene} act has a fine drawing${short ? ' on the low band' : ''} for every orc and mood, with at most two colours in a cell`, { timeoutMs: 30_000 }, async () => {
    const seen = new Set<string>()
    for (const act of acts) {
      const poses = [...entryOf(act), ...Array.from({ length: act.length }, (_, t) => act.loop(t, t))]
      const frames = poses.flatMap(rows => (['calm', 'grumpy', 'proud'] as const).map(mood => moodOf(pad(rows), mood, false)))
      for (const face of FACES) {
        if (act.who !== undefined && (face === null || !act.who.includes(face))) continue
        for (const rows of frames) {
          const key = `${face}|${rows.join('|')}`
          if (seen.has(key)) continue
          seen.add(key)
          const fine = fineFrame(rows, face, short)
          if (fine === null) throw new Error(`${act.name} (${face}): nie widać głowy`)
          if (fine.length !== (short ? SHORT_H : FINE_H) || fine.some(row => row.length !== FINE_W)) throw new Error(`${act.name} (${face}): zły rozmiar`)
          clean(`${act.name} (${face})`, fine)
        }
      }
    }
  })
}

test('the fine orc keeps the look, the mood and the step of the pose', async () => {
  const calm = fineFrame(STAND)!
  expect(calm.join('').split('r').length - 1).toBe(8)
  expect(fineFrame(moodOf(STAND, 'calm', true))!.join('')).not.toContain('r')
  expect(fineFrame(moodOf(STAND, 'proud', false))!.join('')).toContain('y')
  expect(fineFrame(moodOf(STAND, 'grumpy', false))!.join('\n')).not.toBe(calm.join('\n'))
  expect(fineFrame(walker(0))!.join('\n')).not.toBe(fineFrame(walker(1))!.join('\n'))
  expect(fineFrame(walker(0, 'left'))!.join('\n')).not.toBe(fineFrame(walker(0, 'right'))!.join('\n'))
})

test('the low band keeps the same head, only the body is shorter, and furniture leaves no hole in the face', async () => {
  for (const face of FACES) for (const rows of [STAND, moodOf(STAND, 'grumpy', false), moodOf(STAND, 'proud', false), withTalk(STAND, 2)]) {
    const [tall, short] = [fineFrame(rows, face)!, fineFrame(rows, face, true)!]
    // Pędzel Ochry zaczyna się przy żuchwie, bo niżej nie ma na niego miejsca.
    if (face !== 'Ochra') expect(short.slice(0, 8)).toEqual(tall.slice(0, 8))
  }
  expect(fineFrame(walker(0), 'Krux', true)!.join('\n')).not.toBe(fineFrame(walker(1), 'Krux', true)!.join('\n'))
  // Krzak sięga brody: twarz zostaje cała.
  const bush = ACTS.scout.find(act => act.name === 'krzak')!.loop(0, 0)
  const chin = fineFrame(bush, 'Krux', true)!.slice(4, 8).map(row => row.slice(6, 14))
  expect(chin.join('')).not.toContain('.')
})

test('the fine palettes add colours and never repaint an old one', async () => {
  const letters = [PALETTE, FINE_PALETTE, SMOOTH_PALETTE, TILE_PALETTE].flatMap(palette => Object.keys(palette))
  expect(letters.filter((letter, i) => letters.indexOf(letter) !== i)).toEqual([])
})

test('the talking mouth opens between the fangs, and the sweat stays clean', async () => {
  const mouths = [0, 1, 2].map(t => fineFrame(withTalk(STAND, t))!.join('\n'))
  expect(new Set(mouths).size).toBe(3)
  for (const face of FACES) for (const age of [67, 72, 200, 202]) clean(`pot ${age} (${face})`, fineFrame(withEffort(STAND, age), face)!)
})

test('both orcs of every duet have a fine drawing', async () => {
  const kinds: readonly DuetKind[] = ['fence', 'pass', 'highfive', 'argue', 'toast', 'tale', 'debate', 'council', 'show', 'chat', 'dice', 'peek', 'gossip']
  const poses = kinds.flatMap(kind => Array.from({ length: duetFrames(kind) }, (_, t) => duetPose(kind, t)).flatMap(pose => [pose.host, pose.guest].map(rows => ({ kind, rows }))))
  const unique = [...new Map(poses.map(pose => [pose.rows.join('|'), pose])).values()]
  for (const face of FACES) {
    for (const { kind, rows } of unique) {
      for (const short of [false, true]) {
        const fine = fineFrame(rows, face, short)
        if (fine === null) throw new Error(`${kind} (${face}): nie widać głowy`)
        clean(`${kind} (${face})`, fine)
      }
    }
  }
})

test('smoothing keeps the size and the place of the drawing', async () => {
  const wall = roomGrid(90, 3, true)
  const fine = smooth(wall)
  clean('ściana', fine)
  expect([fine.length, fine[0]!.length]).toEqual([wall.length * 2, wall[0]!.length * 2])
  // Piksel, którego nie było, nie przybywa.
  expect(wall.every((row, y) => [...row].every((cell, x) => cell !== '.' || [0, 1].every(dy => fine[y * 2 + dy]!.slice(x * 2, x * 2 + 2) === '..')))).toBe(true)
  expect(fineProps(['ssRRRss', '..sss..'], 4).join('')).toContain('J')
})

test('the hearth keeps to two colours a cell in every frame', async () => {
  for (let frame = 0; frame < 400; frame += 1) for (const short of [false, true]) clean(`palenisko ${frame}`, fineHearth(frame, short))
})

test('an orc deep in the room shrinks with the depth and keeps its apron and its step', async () => {
  for (const face of FACES) {
    const sizes = [0.2, 0.6, 1].map(depth => {
      const steps = [0, 1].map(step => fineFar(farPose(depth, 0, step, face).rows)!)
      steps.forEach(rows => clean(`głąb ${depth} (${face})`, rows))
      expect(steps[0]!.join('\n')).not.toBe(steps[1]!.join('\n'))
      return steps[0]!.length
    })
    expect(sizes).toEqual([12, 12, 8])
  }
  expect(fineFar(['j', 'h', 'h'])).toBe(null)
})

test('the fine room keeps the six rows of the old one, the corridor on the same floor as the orcs', async () => {
  const wall = roomGrid(90, 3, true).map((row, y) => row.padEnd(90, '.').slice(0, 90) + annexGrid(60, 3, { alive: true, red: false, feel: null })[y]!)
  const grid = fineScene({ wall, deep: [], fire: 3, grounded: [], placed: [{ rows: STAND, raw: STAND, face: 'Krux', x: 12, walking: false } as never], loads: [], signs: [] }, 90)
  clean('pokój', grid)
  expect([grid.length / 4, FINE_ROWS]).toEqual([6, 6])
  expect(grid.every(row => row.length === 300)).toBe(true)
  // Szyna leży w ostatnim wierszu, a stempel dochodzi do niej bez dziury.
  expect(grid[23]!.slice(180)).toContain('C')
  expect(grid.slice(0, 22).every(row => 'E'.includes(row[184]!))).toBe(true)
})

const AT_WORK: BandInput = {
  working: true, activity: { scene: 'hammer', verb: 'Krux kuć', target: '', startedAt: 0 }, strikes: 1, total: 1, moods: CALM,
  members: [{ agentId: 'a', mate: 'Grom', scene: 'pick', target: '' }, { agentId: 'b', mate: 'Niuch', scene: 'scout', target: '' }],
  held: null, waiting: false, still: false, now: 1_766_650_000_000, columns: 190, rows: 10, hasClient: true,
}

test('the band keeps its size with the fine drawing, tall or low', async () => {
  expect(bandPlan(AT_WORK).stage).toMatchObject({ height: 6 })
  expect(bandPlan(AT_WORK).stage!.props.fine).toBe(undefined)
  expect(bandPlan({ ...AT_WORK, fine: true }).stage).toMatchObject({ height: 6, props: { fine: true } })
  expect(bandPlan({ ...AT_WORK, fine: true, rows: 7 }).stage).toMatchObject({ height: 6, props: { fine: true } })
  expect(bandPlan({ ...AT_WORK, fine: true, rows: 5 }).stage).toMatchObject({ height: 3, props: { fine: true } })
  // Ten sam rozmiar w każdym oknie, więc kopalnia i szyb pod pasem nie wiedzą, który to rysunek.
  for (let rows = 1; rows <= 12; rows += 1) {
    for (let columns = 40; columns <= 200; columns += 1) {
      const plan = bandPlan({ ...AT_WORK, fine: true, rows, columns, members: [] })
      const plain = bandPlan({ ...AT_WORK, rows, columns, members: [] })
      expect([rows, columns, plan.stage?.width, plan.stage?.height, plan.above]).toEqual([rows, columns, plain.stage?.width, plain.stage?.height, plain.above])
    }
  }
})

for (const [name, room, height] of [['tall', 12, FINE_ROWS], ['low', 5, SHORT_H / 4]] as const) test(`the ${name} canvas in fine signs moves like the old one, on as many rows of the same width`, { timeoutMs: 30_000 }, async () => {
  const [fine, plain] = [headless(), headless()]
  const widths = new Set<number>()
  let heaviest = 0
  for (let frame = 0; frame < 120; frame += 1) {
    const at: BandInput = { ...AT_WORK, rows: room, activity: { scene: frame < 40 ? 'hammer' : 'raven', verb: 'Krux', target: '', startedAt: 0 }, now: AT_WORK.now + frame * 150 }
    const draw = (extra: Partial<BandInput>, surface: ReturnType<typeof headless>) => drawHeadless(Forge as never, bandPlan({ ...at, ...extra }).stage!.props as ForgeProps, surface)
    const tree = draw({ fine: true }, fine)
    draw({}, plain)
    heaviest = Math.max(heaviest, JSON.stringify(tree).length)
    // Drobny rysunek niczego nie zmienia w tym, kto gdzie jest i co robi.
    expect(JSON.stringify(fine.state)).toBe(JSON.stringify(plain.state))
    const rows = tree.props.children as unknown as { props: { children: { props: { children: string[] } }[] } }[]
    expect(rows.length).toBe(height)
    for (const row of rows) widths.add([...row.props.children.map(run => run.props.children.join('')).join('')].length)
    fine.tick?.()
    plain.tick?.()
  }
  expect(widths.size).toBe(1)
  // Silnik odrzuca drzewo ponad 100 000 znaków.
  expect(heaviest).toBeLessThan(80_000)
})

test('the bubble stands beside the fine orc and does not jump while the line is typed', async () => {
  const line = 'Hmm, ciekawe'
  const box = line.length + 4
  const edges = (rows: readonly string[]) => rows.map(row => [row.search(/\S/u), row.trimEnd().length])
  // Z prawej, bez miejsca z prawej z lewej, a w ciasnym oknie nad głową, ale w płótnie.
  expect(edges(fineBubble(line, line, 10, 90))[0]).toEqual([18, 18 + box])
  expect(edges(fineBubble(line, line, 70, 90))[0]).toEqual([68 - box, 68])
  expect(edges(fineBubble(line, line, 10, 30))[0]).toEqual([30 - box, 30])
  for (const x of [10, 70]) {
    const lefts = [...line].map((_, i) => edges(fineBubble(line.slice(0, i + 1), line, x, 90))[0]![0])
    expect(new Set(lefts).size).toBe(1)
  }
  for (const row of fineBubble(line, line, 10, 90)) expect(row.length).toBe(90)
})

test('a head stands in front of the lower edge of the bubble, and the words stay whole', async () => {
  expect([...skullCells([{ rows: STAND, raw: STAND, face: 'Krux', x: 12, walking: false } as never])]).toEqual([11, 12, 13, 14, 15, 16, 17, 18])
  // Wąski pokój: dymek nie mieści się po żadnej stronie i wchodzi nad głowę.
  const surface = headless()
  const said = 'Bardzo długie zdanie nad kuźnią hordy'
  const plan = bandPlan({ ...AT_WORK, members: [], columns: 76, fine: true })
  const props: ForgeProps = { ...plan.stage!.props, still: true, bubble: { key: 'krux', text: said, speaker: 'Krux' } }
  const tree = drawHeadless(Forge as never, props, surface)
  const rows = (tree.props.children as unknown as { props: { children: { props: { color?: string; children: string[] } }[] } }[]).map(row => row.props.children)
  const text = rows.map(row => row.map(run => run.props.children.join('')).join(''))
  expect(text[1]).toContain(said)
  expect(text[2]).toContain('─')
  // Oczy widać mimo ramki.
  expect(rows[2]!.some(run => [run.props.color, (run.props as { backgroundColor?: string }).backgroundColor].includes(PALETTE.r))).toBe(true)
  expect(new Set(text.map(row => [...row].length)).size).toBe(1)
})

// Piksele dokumentu z `svgOf`, w drobnej siatce: każdy prostokąt ścieżki z powrotem na płótno.
function painted(source: string): Map<string, string> {
  const out = new Map<string, string>()
  for (const [, color, d] of source.matchAll(/<path fill="(#[0-9a-f]{6})" d="([^"]*)"/gu)) {
    for (const [, x, y, wide, tall] of d!.matchAll(/M(\d+) (\d+)h(\d+)v(\d+)h-\d+z/gu)) {
      for (let dy = 0; dy < Number(tall); dy += 1) for (let dx = 0; dx < Number(wide); dx += 1) {
        const at = `${Number(x) + dx},${Number(y) + dy}`
        if (out.has(at)) throw new Error(`dwa razy ${at}`)
        out.set(at, color!)
      }
    }
  }
  return out
}

test('the desktop paints every fine pixel of the signs exactly once, in its own colour', async () => {
  const grid = fineFrame(STAND)!
  const rows = octantRuns(grid, FINE_COLORS).map(runs => ({ type: 'Box', props: { children: runs.map(({ text, ...colors }) => ({ type: 'Text', props: { ...colors, children: [text] } })) } }))
  const seen = painted(svgOf({ type: 'Box', props: { children: rows } }, 8).source)
  const wanted = new Map(grid.flatMap((row, y) => [...row].flatMap((cell, x) => (cell === '.' ? [] : [[`${x},${y}`, FINE_COLORS[cell]!] as const]))))
  expect(seen.size).toBe(wanted.size)
  for (const [at, color] of wanted) expect([at, seen.get(at)]).toEqual([at, color])
})

test('the bubble beside the fine orc is a rounded box on the desktop too, and never lies on a head', async () => {
  const draw = (columns: number, text: string) => {
    const plan = bandPlan({ ...AT_WORK, members: [], columns, captionAbove: true, fine: true })
    return svgOf(drawHeadless(Forge as never, { ...plan.stage!.props, still: true, bubble: { key: 'krux', text, speaker: 'Krux' } } as ForgeProps, headless()), 8).source
  }
  const box = (source: string) => /<rect x="[\d.]+" y="([\d.]+)" width="[\d.]+" height="([\d.]+)"/u.exec(source)!.slice(1).map(Number) as [number, number]
  const beside = draw(90, 'Zaraz stal.')
  const above = draw(46, 'Bardzo długie zdanie nad kuźnią hordy')
  for (const source of [beside, above]) expect(source).not.toMatch(/[╭╮╰╯│─┬]/u)
  expect(beside).toContain('>Zaraz stal.</text>')
  expect(box(beside)).toEqual([1, 4])
  // Głowa zaczyna się w wierszu `SKULL_ROW`, czyli 4 jednostki od góry.
  const [y, tall] = box(above)
  expect(y + tall).toBeLessThan(4)
})

test('cutting a row counts columns, so a fine sign is never torn in half', async () => {
  const sign = OCTANTS[0b0000_0100]!
  const runs = [{ text: sign.repeat(4), color: '#ffffff' }, { text: 'ab' }]
  expect(sliceRuns(runs, 1, 5)).toEqual([{ text: sign.repeat(3), color: '#ffffff' }, { text: 'a' }])
})

test('only Ghostty from 1.2 draws the octants itself', async () => {
  expect(drawsOctants({ program: 'ghostty', version: '1.3.1' })).toBe(true)
  expect(drawsOctants({ program: 'ghostty', version: '1.2.0-dev+abc' })).toBe(true)
  expect(drawsOctants({ program: 'ghostty', version: '2.0.0' })).toBe(true)
  expect(drawsOctants({ program: 'ghostty', version: '1.1.3' })).toBe(false)
  expect(drawsOctants({ program: 'ghostty' })).toBe(false)
  // Orca odpalona z Ghostty dziedziczy jego zmienne, ale rysuje po swojemu; tmux ma własną nazwę.
  expect(drawsOctants({ program: 'ghostty', version: '1.3.1', orca: '1.4.320' })).toBe(false)
  for (const program of ['tmux', 'Apple_Terminal', 'iTerm.app', 'vscode', '', null, undefined]) expect(drawsOctants({ program, version: '9.0' })).toBe(false)
})

test('the one-row head shows eyes and fangs, on the width of the whole head and with two colours a cell', () => {
  expect([LINE_HEAD.length, new Set(LINE_HEAD.map(row => row.length)).size, LINE_HEAD[0]!.length]).toEqual([4, 1, 16])
  expect(crowded(LINE_HEAD)).toEqual([])
  expect(LINE_HEAD.join('')).toMatch(/r[\s\S]*t/u)
})
