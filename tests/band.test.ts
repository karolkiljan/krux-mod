import { expect, test } from 'claude-code/testing'

import type { KruxCrew, KruxHordeMember } from '../types'
import { CAPTION_COLUMNS, CAPTION_GAP, STAGE_MAX, bandPlan } from '../hooks/band'
import type { BandInput } from '../hooks/band'
import { EMPTY_CREW, crewAfter } from '../hooks/crew'
import { MATE_VOICE } from '../hooks/mate-voice'
import { CALM, EVENT_HOLD_MS } from '../hooks/mood'
import { ANNEX_MAX, ANNEX_MIN, hasHearth } from '../hooks/sprites'
import { describePhase, describeTool } from '../hooks/voice'

const NIUCH: KruxHordeMember = { agentId: 'a1', mate: 'Niuch', scene: 'hammer', target: '' }
const MLOT: KruxHordeMember = { agentId: 'a2', mate: 'Młot', scene: 'hammer', target: '' }

const AT_WORK: BandInput = {
  working: true,
  activity: describeTool('Read', { file_path: '/repo/app.ts' }, 0),
  strikes: 1,
  total: 1,
  moods: CALM,
  members: [],
  held: null,
  waiting: false,
  still: false,
  now: 10_000,
  columns: 120,
  rows: 10,
  hasClient: true,
}

test('the band takes six rows and a rule when tall, three without the rule when low, one line when tiny', async () => {
  expect(bandPlan(AT_WORK)).toMatchObject({ rule: true, stage: { height: 6 } })
  expect(bandPlan({ ...AT_WORK, rows: 7 })).toMatchObject({ rule: true, stage: { height: 6 } })
  expect(bandPlan({ ...AT_WORK, rows: 6 })).toMatchObject({ rule: true, stage: { height: 3 } })
  expect(bandPlan({ ...AT_WORK, rows: 3 })).toMatchObject({ rule: false, stage: { height: 3 } })
  expect(bandPlan({ ...AT_WORK, rows: 2 })).toMatchObject({ rule: true, stage: null })
  expect(bandPlan({ ...AT_WORK, rows: 1 })).toMatchObject({ rule: false, stage: null })
  expect(bandPlan({ ...AT_WORK, columns: 40 }).stage).toBe(null)
})

test('with the caption above, the stage takes the whole band: the room keeps its hearth and every mate slot', () => {
  // Desktop daje pasowi mniej niż 90 kolumn: z podpisem obok pokój kurczył się do minimum, bez paleniska.
  const beside = bandPlan({ ...AT_WORK, columns: 84, rows: 7 }).stage!.props
  const above = bandPlan({ ...AT_WORK, columns: 84, rows: 12, captionAbove: true }).stage!.props
  expect([beside.floor, beside.slots, hasHearth(beside.floor!, beside.slots)]).toEqual([54, 2, false])
  expect([above.floor, above.slots, hasHearth(above.floor!, above.slots)]).toEqual([84, 3, true])
  // Pokój rośnie do `STAGE_MAX`, dalej idzie chodnik, jak przy podpisie obok.
  expect(bandPlan({ ...AT_WORK, columns: 160, rows: 12, captionAbove: true }).stage!.props).toMatchObject({ floor: 120, annex: 40 })
})

test('a narrow terminal lifts the caption over the stage when a row is free, so the room keeps its hearth', () => {
  for (const columns of [75, 80, 84]) {
    const plan = bandPlan({ ...AT_WORK, columns, rows: 8 })
    expect([columns, plan.above, plan.stage!.height, hasHearth(plan.stage!.props.floor!, plan.stage!.props.slots)]).toEqual([columns, true, 6, true])
    // Bez wolnego wiersza podpis zostaje obok, jak na szerokim oknie.
    expect(bandPlan({ ...AT_WORK, columns, rows: 7 }).above).toBe(false)
  }
  expect(bandPlan({ ...AT_WORK, columns: 120, rows: 12 }).above).toBe(false)
})

test('between tools Krux thinks and writes where he stands, and only a long phase sends him for its own kit', () => {
  const thinking = { ...describePhase('think', 0), startedAt: 9_000 }
  const near = bandPlan({ ...AT_WORK, activity: { ...thinking, station: 'read' } })
  expect([near.verb, near.stage!.props.orcs[0]!.scene]).toEqual(['Krux dumać', 'read'])
  expect(bandPlan({ ...AT_WORK, activity: thinking }).stage!.props.orcs[0]!.scene).toBe('think')
  // Kumpel tak samo, ale dopiero po pierwszym narzędziu: z progu nie ma jeszcze swojego stanowiska.
  let crew = crewAfter(EMPTY_CREW, { kind: 'spawn', member: NIUCH }, 0)
  crew = crewAfter(crew, { kind: 'mate-tool', agentId: 'a1', doing: thinking }, 0)
  expect(crew.members[0]!.scene).toBe('think')
  crew = crewAfter(crew, { kind: 'mate-tool', agentId: 'a1', doing: { ...describeTool('Grep', { pattern: 'x' }), startedAt: 9_500 } }, 0)
  crew = crewAfter(crew, { kind: 'mate-tool', agentId: 'a1', doing: { ...describePhase('write', 0), startedAt: 9_900 } }, 0)
  expect(crew.members[0]).toMatchObject({ scene: 'torch', startedAt: 9_500 })
  expect(MATE_VOICE.Niuch.lines.write).toContain(crew.bubble!.text)
  // Z ławy po czekaniu wstaje.
  crew = crewAfter(crew, { kind: 'mate-tool', agentId: 'a1', doing: { ...describeTool('Bash', { command: 'sleep 60' }), startedAt: 10_000 } }, 0)
  expect(crew.members[0]!.scene).toBe('wait')
  crew = crewAfter(crew, { kind: 'mate-tool', agentId: 'a1', doing: { ...describePhase('think', 0), startedAt: 10_500 } }, 0)
  expect(crew.members[0]).toMatchObject({ scene: 'think', startedAt: 10_500 })
})

test('while Krux is out for a stroll the forge keeps its size, only without him', () => {
  for (const [columns, rows] of [[75, 7], [90, 8], [150, 7], [90, 4], [40, 7]] as const) {
    const rest = { ...AT_WORK, working: false, activity: null, columns, rows }
    const [home, away] = [bandPlan(rest), bandPlan({ ...rest, away: true })]
    const size = (plan: typeof home) => [plan.rule, plan.above, plan.stage?.width, plan.stage?.height]
    expect([columns, rows, ...size(away)]).toEqual([columns, rows, ...size(home)])
    if (columns > 40) {
      expect(home.stage!.props.orcs.map(orc => orc.key)).toEqual(['krux'])
      expect(away.stage!.props).toMatchObject({ orcs: [], rest: true, bubble: null })
    }
    // O odpoczynku w kuźni i przy ogniu mówiłby wtedy nieprawdę.
    expect(away.verb).not.toMatch(/kuźni|ogni/u)
    expect(away.verb.length).toBeLessThanOrEqual(CAPTION_COLUMNS)
  }
})

test('the caption names the work, the bubble sits over its speaker', async () => {
  const plan = bandPlan(AT_WORK)
  expect(plan.verb).toBe('Krux czytać runy')
  expect(plan.target).toBe('app.ts')
  expect(plan.tally).toBe('')
  expect(plan.stage!.props.bubble).toMatchObject({ key: 'krux', speaker: 'Krux' })
  const low = bandPlan({ ...AT_WORK, rows: 3 })
  expect(low.stage!.props.bubble).toBe(null)
  expect(low.target).toContain('app.ts')
  expect(low.tally).toBe('')
})

test('the resting caption keeps only the title, selected by the work done', async () => {
  for (const [strikes, total, verb] of [
    [0, 0, 'Krux tylko gadać'],
    [7, 64, 'Krux łapać oddech'],
    [21, 65, 'Krux mieć zasłużony fajrant'],
  ] as const) {
    const plan = bandPlan({ ...AT_WORK, working: false, activity: null, strikes, total })
    expect([plan.verb, plan.target, plan.tally]).toEqual([verb, '', ''])
    expect(plan.stage).toMatchObject({ height: 6 })
  }
  expect(CAPTION_COLUMNS).toBe(28)
})

test('without a canvas the band budgets one text row and keeps the bubble in text', async () => {
  for (const rows of [2, 3, 7]) {
    const plan = bandPlan({ ...AT_WORK, rows, hasClient: false })
    expect(plan).toMatchObject({ rule: true, stage: null })
    expect(plan.target).toContain('app.ts')
    expect(plan.tally).toBe('')
  }
  expect(bandPlan({ ...AT_WORK, rows: 1, hasClient: false })).toMatchObject({ rule: false, stage: null })
})

test('mates beyond the slots are counted, and Krux waits on the sofa while they work', async () => {
  const crowd = [NIUCH, MLOT, { ...NIUCH, agentId: 'a3', mate: 'Lont' as const }, { ...NIUCH, agentId: 'a4', mate: null }]
  // 140 kolumn: podpis 28 + przerwa 2, za nimi cztery prostokąty po 22 z odstępem 2.
  const plan = bandPlan({ ...AT_WORK, columns: 140, members: crowd, waiting: true })
  expect(plan.stage!.props.orcs.map(orc => orc.key)).toEqual(['krux', 'a1', 'a2', 'a3'])
  expect(plan.tally).toBe('+1 z hordy')
  expect(plan.verb).toBe('Krux czekać na hordę')
  expect(plan.stage!.props.orcs[0]!.scene).toBe('lounge')
  const rest = bandPlan({ ...AT_WORK, working: false, activity: null, columns: 140, members: crowd })
  expect([rest.verb, rest.target, rest.tally]).toEqual(['Krux czekać na hordę', '', '+1 z hordy'])
  expect(bandPlan({ ...AT_WORK, members: [NIUCH] }).verb).toBe('Krux czytać runy')
})

test('the hearth beats the last mate slot: Krux keeps his fire on a band beside the Sztolnia', async () => {
  // Pas obok panelu Sztolni ma około 80 kolumn płótna: trzech orków albo dwóch i palenisko.
  for (const [columns, slots] of [[110, 2], [120, 3], [130, 3], [136, 4], [140, 4]] as const) {
    const props = bandPlan({ ...AT_WORK, columns }).stage!.props
    expect([columns, props.slots, hasHearth(props.floor!, props.slots)]).toEqual([columns, slots, true])
  }
  // Węższy pas nie ma miejsca na palenisko nawet przy dwóch: zostaje tyle miejsc, ile się mieści.
  const narrow = bandPlan({ ...AT_WORK, columns: 80, rows: 7 }).stage!.props
  expect([narrow.slots, hasHearth(narrow.floor!, narrow.slots)]).toEqual([2, false])
  // Kumpel, którego nie widać, liczy się w podpisie.
  expect(bandPlan({ ...AT_WORK, columns: 110, members: [NIUCH, MLOT] }).tally).toBe('+1 z hordy')
  // W bezruchu palenisko nie staje, więc miejsca kumplowi nie zabiera.
  expect(bandPlan({ ...AT_WORK, columns: 110, still: true }).stage!.props.slots).toBe(3)
})

test('low and text-only captions keep mate speech and only count hidden mates', async () => {
  const held = { kind: 'step' as const, key: 'a1', speaker: 'Niuch' as const, text: 'węszyć lore' }
  for (const working of [true, false]) {
    const input = { ...AT_WORK, working, activity: working ? AT_WORK.activity : null, members: [NIUCH, MLOT], held, columns: 60 }
    const low = bandPlan({ ...input, rows: 3 })
    expect([low.target, low.tally]).toEqual(['Niuch: węszyć lore', '+2 z hordy'])
    expect(low.stage).toMatchObject({ height: 3 })
    const tiny = bandPlan({ ...input, rows: 2 })
    expect([tiny.target, tiny.tally]).toEqual(['Niuch: węszyć lore', '+2 z hordy'])
    expect(tiny.stage).toBe(null)
  }
})

test('a step bubble of a mate gone from the list hangs over nobody', async () => {
  const held = { kind: 'step' as const, key: 'a1', speaker: 'Niuch' as const, text: 'węszyć lore' }
  expect(bandPlan({ ...AT_WORK, members: [NIUCH], held }).stage!.props.bubble).toMatchObject({ key: 'a1', text: 'węszyć lore' })
  expect(bandPlan({ ...AT_WORK, members: [], held }).stage!.props.bubble).toMatchObject({ key: 'krux' })
})

test('each start of work becomes the effort clock on the canvas, never on the sofa', async () => {
  const reading = { ...AT_WORK, activity: { ...describeTool('Read', { file_path: 'a.ts' }, 0), startedAt: 9_000 } }
  expect(bandPlan(reading).stage!.props.orcs[0]!.workAt).toBe(9_000)
  const waiting = bandPlan({ ...reading, members: [{ ...NIUCH, startedAt: 8_000 }], waiting: true })
  expect(waiting.stage!.props.orcs[0]!.scene).toBe('lounge')
  expect(waiting.stage!.props.orcs[0]!.workAt).toBe(undefined)
  expect(waiting.stage!.props.orcs[1]!.workAt).toBe(8_000)
  expect(bandPlan({ ...reading, members: [NIUCH], waiting: true }).stage!.props.orcs[1]!.workAt).toBe(undefined)
})

test('waiting for a sign is no effort: Krux and a mate sit down and do not sweat', () => {
  const activity = { ...describeTool('Bash', { command: 'sleep 60; gh run view 5' }, 0), startedAt: 9_000 }
  const plan = bandPlan({ ...AT_WORK, activity, members: [{ ...NIUCH, scene: 'wait', startedAt: 8_000 }] })
  expect([plan.verb, plan.target]).toEqual(['Krux czekać na znak', 'gh run view 5'])
  expect(plan.stage!.props.orcs.map(orc => [orc.scene, orc.workAt])).toEqual([['lounge', undefined], ['lounge', undefined]])
})

test('beside a tall stage a long target takes two rows, broken at a space when it can be', () => {
  const rows = (target: string, site: Partial<BandInput> = {}) => bandPlan({ ...AT_WORK, activity: { ...AT_WORK.activity!, target }, ...site }).targetRows
  const long = 'npx vitest run src/components/Header.test.ts'
  expect(rows('app.ts')).toEqual(['app.ts'])
  expect(rows(long)).toEqual(['npx vitest run', 'src/components/Header.test.ts'])
  // Pierwsze słowo za krótkie na cały wiersz: łamie się w pół drugiego.
  expect(rows(`git ${'x'.repeat(40)}`)).toEqual([`git ${'x'.repeat(24)}`, 'x'.repeat(16)])
  // Nad płótnem i na niskim pasie podpis ma jeden wiersz.
  expect(rows(long, { columns: 80, rows: 8 })).toEqual([long])
  expect(rows(long, { rows: 3 })).toEqual([long])
})

test('beside a low stage a mate sentence takes the free rows and never breaks inside a word', () => {
  const site = { ...AT_WORK, rows: 3, columns: 80 }
  const rows = (text: string, members = [MLOT]) => bandPlan({ ...site, members, held: { kind: 'step', key: MLOT.agentId, speaker: 'Młot', text } }).targetRows
  expect(rows('Raz. test')).toEqual(['Młot: Raz. test'])
  expect(rows('Raz. Dwa. Trzy. node --test ok.test.mjs')).toEqual(['Młot: Raz. Dwa. Trzy. node', '--test ok.test.mjs'])
  expect(rows('Raz. Dwa. Trzy. node --test ok.test.mjs i jeszcze jeden dlugi.test.mjs')).toEqual(['Młot: Raz. Dwa. Trzy. node', '--test ok.test.mjs i…'])
  // Wiersz „+N z hordy” zabiera drugi wiersz zdania.
  const crowd = [MLOT, ...Array.from({ length: 6 }, (_, i) => ({ ...NIUCH, agentId: `n${i}` }))]
  expect(rows('Raz. Dwa. Trzy. node --test ok.test.mjs', crowd)).toEqual(['Młot: Raz. Dwa. Trzy. node…'])
  // Ścieżkę dłuższą niż wiersz ścieśnia silnik, a słowo przed nią zostaje.
  const path = 'src/components/header/Header.test.ts'
  expect(rows(path)).toEqual(['Młot:', path])
  expect(rows(path, crowd)).toEqual([`Młot: ${path}`])
})

test('only fresh cues reach the canvas', async () => {
  const cues = [{ key: 'krux', kind: 'commit' as const, until: 9_000 }, { key: 'krux', kind: 'test-pass' as const, until: 11_000 }]
  expect(bandPlan({ ...AT_WORK, cues }).stage!.props.cues).toEqual([cues[1]])
})

test('once a mate hands the scroll back, Krux takes it where he waited, not with the horn', async () => {
  const horn = { ...AT_WORK, activity: describeTool('Agent', { description: 'zwiad' }, 0) }
  const handoff = { key: 'a1', kind: 'handoff' as const, until: 12_000 }
  expect(bandPlan({ ...horn, cues: [handoff] }).stage!.props.orcs[0]!.scene).toBe('lounge')
  expect(bandPlan({ ...horn, cues: [{ ...handoff, until: 9_000 }] }).stage!.props.orcs[0]!.scene).toBe('horn')
  // Kumpel w tle oddaje zwój, a Krux robi swoje: zostaje przy swojej robocie.
  expect(bandPlan({ ...AT_WORK, cues: [handoff] }).stage!.props.orcs[0]!.scene).toBe('read')
})

test('at rest the stage stands still unless a background mate is on it', async () => {
  const rest = { ...AT_WORK, working: false, activity: null }
  expect(bandPlan(rest).stage!.props).toMatchObject({ rest: true, still: false })
  expect(bandPlan({ ...rest, members: [NIUCH] }).stage!.props.rest).toBe(false)
  expect(bandPlan({ ...AT_WORK, still: true }).stage!.props).toMatchObject({ rest: false, still: true })
})

// Orkowie reagują na wynik ruchem i miną. Komentarzy po robocie nie ma: nikt ich nie czytał.
test('an event leaves a cue for the canvas and no words, on stage or off', async () => {
  for (const event of ['test-fail', 'test-pass', 'build-fail', 'build-pass', 'commit', 'tear', 'zawał'] as const) {
    const alone = crewAfter(EMPTY_CREW, { kind: 'own-tool', event }, 1_000)
    expect(alone).toEqual({ members: [], bubble: null, cues: [{ key: 'krux', kind: event, until: 1_000 + EVENT_HOLD_MS }] })
    expect(crewAfter(alone, { kind: 'expire' }, 2_000)).toBe(alone)
    expect(crewAfter(alone, { kind: 'expire' }, 1_000 + EVENT_HOLD_MS)).toEqual(EMPTY_CREW)
  }
})

test('a mate step takes the bubble and Krux’s own tool ends it', async () => {
  let crew: KruxCrew = crewAfter(EMPTY_CREW, { kind: 'spawn', member: MLOT }, 0)
  crew = crewAfter(crew, { kind: 'mate-tool', agentId: 'a2', doing: describeTool('Bash', { command: 'npm test' }, 0) }, 0)
  expect(crew.bubble).toEqual({ kind: 'step', key: 'a2', speaker: 'Młot', text: `${MATE_VOICE.Młot.lines.test[0]} npm test` })
  expect(crew.members[0]!.scene).toBe('test')
  expect(crewAfter(crew, { kind: 'own-tool', event: 'test-fail' }, 1_000).bubble).toBe(null)
  expect(crewAfter(crew, { kind: 'own-tool', event: null }, 1_000).bubble).toBe(null)
})

test('a mate’s own result moves the mate and keeps his step, an unknown agent moves nobody', async () => {
  let crew: KruxCrew = crewAfter(EMPTY_CREW, { kind: 'spawn', member: MLOT }, 0)
  crew = crewAfter(crew, { kind: 'mate-tool', agentId: 'a2', doing: describeTool('Bash', { command: 'npm test' }, 0) }, 0)
  const after = crewAfter(crew, { kind: 'mate-event', agentId: 'a2', event: 'test-fail' }, 500)
  expect(after).toEqual({ ...crew, cues: [{ key: 'a2', kind: 'test-fail', until: 500 + EVENT_HOLD_MS }] })
  expect(crewAfter(crew, { kind: 'mate-event', agentId: 'a9', event: 'test-fail' }, 500)).toBe(crew)
})

test('a mate handing back the report says so, not the engine tool name', async () => {
  let crew: KruxCrew = crewAfter(EMPTY_CREW, { kind: 'spawn', member: NIUCH }, 0)
  crew = crewAfter(crew, { kind: 'mate-tool', agentId: 'a1', doing: describeTool('SubagentHandback', {}, 0) }, 0)
  expect(crew.bubble).toEqual({ kind: 'step', key: 'a1', speaker: 'Niuch', text: MATE_VOICE.Niuch.lines.report[0]! })
  expect(crew.members[0]!.scene).toBe('read')
})

test('one nameless orc leaving does not take the other one’s step', async () => {
  const first = { agentId: 'a1', mate: null, scene: 'hammer' as const, target: '' }
  const second = { ...first, agentId: 'a2' }
  let crew = crewAfter(crewAfter(EMPTY_CREW, { kind: 'spawn', member: first }, 0), { kind: 'spawn', member: second }, 0)
  crew = crewAfter(crew, { kind: 'mate-tool', agentId: 'a2', doing: describeTool('Read', { file_path: 'b.ts' }, 0) }, 0)
  const left = crewAfter(crew, { kind: 'mate-done', agentId: 'a1' }, 0)
  expect(left.members.map(member => member.agentId)).toEqual(['a2'])
  expect(left.bubble).toMatchObject({ key: 'a2' })
  const done = crewAfter(left, { kind: 'mate-done', agentId: 'a2' }, 0)
  expect(done.members).toEqual([])
  expect(done.bubble).toBe(null)
  expect(done.cues.map(cue => cue.key)).toEqual(['a1', 'a2'])
  expect(crewAfter(done, { kind: 'expire' }, EVENT_HOLD_MS)).toEqual(EMPTY_CREW)
})

test('the running list prunes the stage, and Krux’s own tool ends a mate step', async () => {
  let crew = crewAfter(crewAfter(EMPTY_CREW, { kind: 'spawn', member: NIUCH }, 0), { kind: 'spawn', member: MLOT }, 0)
  crew = crewAfter(crew, { kind: 'mate-tool', agentId: 'a1', doing: describeTool('Grep', { pattern: 'x' }, 0) }, 0)
  expect(crewAfter(crew, { kind: 'running', ids: new Set(['a1', 'a2']) }, 0)).toBe(crew)
  expect(crewAfter(crew, { kind: 'running', ids: new Set(['a2']) }, 0)).toEqual({ members: [MLOT], bubble: null, cues: [] })
  expect(crewAfter(crew, { kind: 'own-tool', event: null }, 0).bubble).toBe(null)
})

test('the room grows with the window up to a compact width, then stays put instead of spreading over the band', () => {
  const stageOf = (columns: number) => bandPlan({ ...AT_WORK, columns }).stage!
  // Do progu pokój bierze całą szerokość za podpisem: szersze okno pokazuje więcej.
  const widths = [90, 110, 130, CAPTION_COLUMNS + CAPTION_GAP + STAGE_MAX].map(columns => stageOf(columns).props.floor!)
  expect(widths).toEqual([60, 80, 100, STAGE_MAX])
  expect([stageOf(90).props.slots, stageOf(130).props.slots, stageOf(160).props.slots]).toEqual([2, 3, 4])
  // Za progiem pokój zostaje ten sam: meble nie rozjeżdżają się po pustym pasie. Szersze okno
  // pokazuje za nim chodnik kopalni, coraz dłuższy, aż do `ANNEX_MAX`.
  const edge = stageOf(CAPTION_COLUMNS + CAPTION_GAP + STAGE_MAX)
  expect(edge.props.annex).toBe(undefined)
  const spare = (columns: number) => columns - CAPTION_COLUMNS - CAPTION_GAP - STAGE_MAX
  for (const columns of [160, 174, 180, 220, 300]) {
    const wide = stageOf(columns)
    const annex = spare(columns) < ANNEX_MIN ? 0 : Math.min(ANNEX_MAX, spare(columns))
    expect([columns, wide.width, wide.props.floor, wide.props.slots, wide.props.annex ?? 0]).toEqual([columns, edge.width + annex, STAGE_MAX, edge.props.slots, annex])
  }
  expect([stageOf(174).props.annex, stageOf(180).props.annex, stageOf(300).props.annex]).toEqual([ANNEX_MIN, 30, ANNEX_MAX])
  // Niski pas nie ma pokoju, więc i chodnika.
  expect(bandPlan({ ...AT_WORK, columns: 260, rows: 4 }).stage!.props.annex).toBe(undefined)
  // Próg mieści cztery miejsca i palenisko.
  expect(hasHearth(STAGE_MAX, 4)).toBe(true)
})
