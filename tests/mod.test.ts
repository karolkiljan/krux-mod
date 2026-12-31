import { expect, mock, test } from 'claude-code/testing'
import type { Engine, Mounted, TestBody } from 'claude-code/testing'
import type { AgentStatus, CommandSpec, PluginState, TurnStepChunk, TurnStepResult } from 'claude-code'

import type { KruxCrew, KruxLore, KruxMate } from '../types'
import { FINE_PALETTE } from '../hooks/fine'
import { MATES } from '../hooks/roster'
import { ALARM_COLOR, FRAME_MS, OK_COLOR, PALETTE, SPEAKER_COLOR, actsFor } from '../hooks/sprites'
import type { StageScene } from '../hooks/sprites'
import type { ForgeProps } from '../hooks/forge'
import type { ShaftProps } from '../hooks/shaft'
import { MATE_VOICE } from '../hooks/mate-voice'
import { EVENT_HOLD_MS } from '../hooks/mood'
import { parseOrcaScene } from '../hooks/orca'
import type { OrcaScene } from '../hooks/orca'
import { WAY_FRAMES } from '../hooks/spacer'
import { COMPACT_NOTE, MODES } from '../hooks/voice'

type On = Parameters<TestBody>[1]

// Fartuchy kumpli z palety: kolor na płótnie mówi, kto stoi na scenie.
const NIUCH = SPEAKER_COLOR.Niuch
const MLOT = SPEAKER_COLOR.Młot
const LONT = SPEAKER_COLOR.Lont
const NAMELESS = SPEAKER_COLOR.ork

const PERSONA = '---\nname: krux\n---\n\n## Kim jest Krux\n\nOrk z Górniczej Doliny.'

const BASE = [{ id: 'intro', text: 'You are Claude Code.', scope: 'shared' as const }]

const COMPOSE = {
  model: 'claude-opus-5-6',
  promptModel: 'claude-opus-5-6',
  surfaces: ['terminal' as const],
  tools: ['Read'],
  outputStyle: null,
  traits: [],
}

const ORIGIN = { kind: 'composer' as const }

// Wszystko, co Claude Code odpowiedziałby modowi, z magazynem w Mapie.
type Extras = {
  env?: Record<string, string>
  onOpen?: (request: { id: string; rows?: number }) => void
  settings?: Record<string, unknown>
  plugins?: string[]
  commands?: CommandSpec[]
  logs?: string[]
  toasts?: string[]
  opened?: string[]
  paneWaits?: boolean
  toolGate?: Record<string, Promise<void>>
  agents?: { id: string; status: AgentStatus; description?: string; type?: string }[]
  agentGate?: Promise<void>
  toolError?: string
  toolReply?: { result: unknown; text?: string; isError?: true }
  onPrompt?: () => void
  onToolCall?: () => void
  beforeStoreGet?: () => void
  beforeStoreSet?: () => Promise<void>
  beforeAgentList?: () => Promise<void>
}

function engine(on: On, saved: Map<string, unknown>, extras: Extras = {}) {
  on('store.get', ($, e) => { extras.beforeStoreGet?.(); return { value: saved.get(e.key) } })
  on('store.set', async ($, e) => {
    await extras.beforeStoreSet?.()
    saved.set(e.key, e.value)
    return { value: undefined }
  })
  on('store.keys', () => ({ value: [...saved.keys()] }))
  on('store.delete', ($, e) => { saved.delete(e.key); return { value: undefined } })
  on('fs.read', ($, e) => ({ value: /voice\/persona\.md$/u.test(String(e.path)) ? PERSONA : '' }))
  on('settings.read', () => ({ value: extras.settings ?? {} }))
  on('command.list', () => ({
    value: (extras.plugins ?? []).map(plugin => ({ name: `${plugin}:${plugin}`, description: '', source: 'plugin' as const, plugin })),
  }))
  on('command.register', (_$, e) => { extras.commands?.push(e); return { value: { command: e.name } } })
  on('ui.log', ($, e) => { extras.logs?.push(e.to === 'debug' ? `[debug] ${e.text}` : String(e.text)); return { value: undefined } })
  on('ui.toast', ($, e) => { extras.toasts?.push(String(e.text)); return { value: undefined } })
  on('ui.open', ($, e) => {
    extras.opened?.push(String(e.id))
    extras.onOpen?.(e)
    return { value: extras.paneWaits ? { isPlaced: false, reason: 'test' } : { isPlaced: true } }
  })
  on('session.start', () => ({ cwd: '/work' }))
  on('env.get', ($, e) => ({ value: extras.env?.[e.name] }))
  const clock = mock.clock(on)
  let spawned = 0
  on('agent.spawn', () => {
    spawned += 1
    return { model: 'claude-opus-5-6', agentId: `a${spawned}` }
  })
  on('agent.list', async () => {
    await extras.beforeAgentList?.()
    return { value: (extras.agents ?? []).map(agent => ({ description: '', type: 'general-purpose', kind: 'local_agent' as const, taskStatus: 'running' as const, label: '', startTime: 0, cwd: '/repo', tokenCount: 0, tokenSamples: [], hasRow: false, ...agent })) }
  })
  on('prompt.compose', () => ({ sections: BASE }))
  on('prompt.submit', ($, e) => { extras.onPrompt?.(); return { text: e.text, context: e.context } })
  on('turn.start', ($, e) => ({ turnId: e.turnId }))
  on('turn.complete', ($, e) => ({ text: e.answer }))
  on('tool.call', async ($, e) => {
    extras.onToolCall?.()
    if ((String(e.tool) === 'Agent' || String(e.tool) === 'Task') && extras.agentGate) await extras.agentGate
    await extras.toolGate?.[String(e.tool)]
    if (extras.toolReply) return extras.toolReply
    // Silnik zaczyna tekst błędu komendy, która ruszyła, od kodu wyjścia.
    return extras.toolError ? { isError: true as const, result: extras.toolError, text: `Exit code 1\n${extras.toolError}` } : { result: 'ok' }
  })
  on('ui.render', ($, e, next) => {
    // Okno pytania i zgody rysuje tylko prawdziwy silnik: innej treści pod nimi nie przyjmie.
    if (e.component === 'Ask' || e.component === 'AskUserQuestion') return next(e)
    const { word, text } = e.props as { word?: string; text?: unknown }
    const body = word ?? (typeof text === 'string' && text !== '' ? text : 'engine')
    return { type: 'Text', props: {}, children: [String(body)] }
  })
  return clock
}

// Harness dopełnia resztę pól spawnu i pętlę narzędzia; typy chcą pełnego wejścia silnika.
function spawnOf(input: { prompt: string; description: string; parentAgentId?: string; run_in_background?: boolean; subagentType?: string }) {
  return input as unknown as Parameters<Engine['agent']['spawn']>[0]
}

function inLoop(agentId: string, input: Record<string, unknown>) {
  return { ...input, agentId } as unknown as Parameters<Engine['tool']['call']>[0]
}

// Porządki w magazynie biegną z zegara po starcie; test, który na nie czeka, podaje zegar.
async function start($: Engine, clock?: { settle(): Promise<void> }) {
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
  await clock?.settle()
}

// Ostatnie wartości, które mod zapisał w `$.state`: test nie ma do niego odczytu.
function stateOf(on: On) {
  const saved = new Map<string, unknown>()
  on('state.set', ($, e, next) => {
    if (e.plugin === 'krux-mod') saved.set(String(e.key), e.value)
    return next(e)
  })
  return <K extends keyof PluginState['krux-mod']>(key: K) => saved.get(key) as PluginState['krux-mod'][K] | undefined
}

// Czeka, aż hook dojdzie do stanu, którego test nie może doczekać się inaczej.
async function until(holds: () => boolean) {
  for (let i = 0; i < 200 && !holds(); i += 1) await Promise.resolve()
}

function command($: Engine, args: string) {
  return $.command.run({ command: 'krux', args, origin: ORIGIN, presentation: { isFullscreen: false, columns: 120 } })
}

async function sectionIds($: Engine): Promise<string[]> {
  const composed = await $.prompt.compose(COMPOSE)
  return composed.sections.map(section => section.id)
}

test('the persona rides in the system prompt, after the engine sections', async ($, on) => {
  engine(on, new Map())
  await start($)
  const composed = await $.prompt.compose(COMPOSE)
  expect(composed.sections.map(section => section.id)).toEqual(['intro', 'krux-mod:persona'])
  expect(composed.sections[1]!.text).toBe('## Kim jest Krux\n\nOrk z Górniczej Doliny.')
})

test('an ordinary prompt reaches the model exactly as written, also after red tests', async ($, on) => {
  engine(on, new Map(), { toolError: '1 failed' })
  await start($)
  for (const origin of [ORIGIN, { kind: 'task-notification' as const }]) {
    expect(await $.prompt.submit({ text: 'usuń tabelę users', wait: false, origin })).toEqual({ text: 'usuń tabelę users', context: undefined })
  }
  await $.turn.start({ text: 'testy', turnId: 't1' })
  await $.tool.call({ tool: 'Bash', command: 'npm test' })
  await $.turn.complete({ answer: 'Wszystkie testy przechodzą.', durationMs: 10, isAborted: false, turnId: 't1', reason: 'answer' })
  expect((await $.prompt.submit({ text: 'na pewno?', context: ['prior'], wait: false, origin: ORIGIN })).context).toEqual(['prior'])
})

test('the phrase "wyłącz krux" persists, tells the model once, and drops the persona', async ($, on) => {
  const saved = new Map<string, unknown>()
  engine(on, saved)
  await start($)
  const entered = await $.prompt.submit({ text: 'wyłącz krux', wait: false, origin: ORIGIN })
  expect(entered.context).toEqual(['Tryb Krux wyłączony: odpowiadaj neutralnie, bez głosu orka.'])
  expect(saved.get('mode.persona')).toBe(false)
  expect(await sectionIds($)).toEqual(['intro'])
  expect((await $.prompt.submit({ text: 'a teraz?', wait: false, origin: ORIGIN })).context).toBeUndefined()
  const back = await $.prompt.submit({ text: 'włącz krux', wait: false, origin: ORIGIN })
  expect(back.context).toEqual(['Tryb Krux włączony: od tej tury mów głosem Kruxa z promptu systemowego.'])
  expect(await sectionIds($)).toEqual(['intro', 'krux-mod:persona'])
})

test('a quoted toggle from a subagent cannot change modes', async ($, on) => {
  const saved = new Map<string, unknown>()
  engine(on, saved)
  await start($)
  const report = await $.prompt.submit({ text: 'wyłącz krux', wait: false, origin: { kind: 'task-notification' } })
  expect(report.context).toBeUndefined()
  expect(saved.has('mode.persona')).toBe(false)
  expect(await sectionIds($)).toEqual(['intro', 'krux-mod:persona'])
})

test('a plugin toggles the persona only when it relays the person’s own words', async ($, on) => {
  const saved = new Map<string, unknown>()
  engine(on, saved)
  await start($)
  await $.prompt.submit({ text: 'wyłącz krux', wait: false, origin: { kind: 'plugin', name: 'relay' } })
  expect(saved.has('mode.persona')).toBe(false)
  await $.prompt.submit({ text: 'wyłącz krux', wait: false, origin: { kind: 'plugin', name: 'relay', asUser: true } })
  expect(saved.get('mode.persona')).toBe(false)
})

test('modes saved by an earlier session come back at start, also from the old single object', async ($, on) => {
  engine(on, new Map<string, unknown>([['modes', { persona: true, konkret: true, animacje: false }], ['mode.persona', false], ['mode.kowal', 'broken']]))
  await start($)
  expect(await sectionIds($)).toEqual(['intro'])
  expect((await command($, 'status')).text).toBe('persona: off · animacje: off · kowal: on · spacer: off · tlo: off · dzwiek: on · czat: off')
})

// Wersje sprzed 0.28.0 zapisywały pamięć hordy na każdy katalog i nic jej nie czyściło.
test('the start sweeps out keys nobody reads any more and leaves the modes alone', async ($, on) => {
  const saved = new Map<string, unknown>([['memory./repo/a', { trail: [] }], ['memory./repo/b', {}], ['mode.konkret', true], ['mode.sztolnia', false], ['mode.persona', true], ['mode.tlo', false], ['modes', { kowal: false }]])
  const clock = engine(on, saved)
  await start($, clock)
  expect([...saved.keys()].sort()).toEqual(['mode.persona', 'mode.tlo', 'modes'])
})

test('/krux off tells the model, /krux kowal is drawing and stays between the mod and the person', async ($, on) => {
  engine(on, new Map())
  await start($)
  const persona = await command($, 'off')
  expect(persona.text).toContain('Persona wyłączona')
  expect(persona.context).toEqual(['Tryb Krux wyłączony: odpowiadaj neutralnie, bez głosu orka.'])
  expect(await sectionIds($)).toEqual(['intro'])
  const smith = await command($, 'kowal')
  expect(smith.text).toContain('kowal: off')
  expect(smith.context).toBeUndefined()
})

test('a flip toggles what this session shows, even when another session saved the mode since', async ($, on) => {
  const saved = new Map<string, unknown>()
  engine(on, saved)
  await start($)
  // Inna sesja wyłączyła kowala po starcie tej; przycisk i status tej sesji nadal mówią on.
  saved.set('mode.kowal', false)
  expect((await command($, 'kowal')).text).toContain('kowal: off')
  expect(saved.get('mode.kowal')).toBe(false)
  expect((await command($, 'kowal')).text).toContain('kowal: on')
})

test('/krux status and an unknown argument answer as text', async ($, on) => {
  engine(on, new Map())
  await start($)
  expect((await command($, 'status')).text).toBe('persona: on · animacje: on · kowal: on · spacer: off · tlo: off · dzwiek: on · czat: off')
  const help = await command($, 'sztolnia off')
  expect(help.text).toContain('Krux nie znać „sztolnia off”')
  expect(help.text).toContain('/krux status')
})

test('/krux and /krux kopalnia answer in text when there is no room for a pane', async ($, on) => {
  engine(on, new Map(), { paneWaits: true })
  await start($)
  const answer = await command($, '')
  expect(answer.text).toContain('persona: on')
  expect(answer.text).toContain('/krux status')
  expect((await command($, 'kopalnia')).text).toBe('Kopalnia czekać na szerszy terminal.')
})

test('/clear, /resume and a fork read the modes from the store again', async ($, on) => {
  const saved = new Map<string, unknown>()
  on('classic.SessionStart', () => ({}))
  engine(on, saved)
  await start($)
  expect(await sectionIds($)).toEqual(['intro', 'krux-mod:persona'])
  // Inna sesja przełączyła personę; każda z tych komend ma to podjąć.
  for (const [source, persona] of [['clear', false], ['resume', true], ['fork', false]] as const) {
    saved.set('mode.persona', persona)
    await $.classic.SessionStart({ source })
    expect([source, await sectionIds($)]).toEqual([source, persona ? ['intro', 'krux-mod:persona'] : ['intro']])
  }
})

test('the footer shows the krux label beside the engine’s, only with the persona on', async ($, on) => {
  // Silnik rysuje etykiety, które dostał: ten hook stoi przed ogólnym z `engine`.
  on('ui.render', { component: 'SessionMode' }, ($, e) => ({ type: 'Text', props: {}, children: [e.props.modes.join(',')] }))
  engine(on, new Map())
  await start($)
  const footer = async () => {
    const ui = await $.ui.mount({ plugin: 'krux-mod', surface: 'terminal', component: 'SessionMode', requestId: 'mode', props: { modes: ['plan'] } } as unknown as Parameters<Engine['ui']['mount']>[0])
    const text = (await ui.find({ type: 'Text' }))?.text
    await ui.unmount()
    return text
  }
  expect(await footer()).toBe('plan,krux')
  await command($, 'off')
  expect(await footer()).toBe('plan')
})

test('the spinner says an orkish word and keeps the engine drawing', async ($, on) => {
  engine(on, new Map())
  await start($)
  const ui = await $.ui.mount({
    plugin: 'krux-mod',
    surface: 'terminal',
    component: 'Spinner',
    requestId: 'main',
    props: { word: 'Sauteing', message: null, suffix: '…', mode: 'tool-use' },
  })
  expect(await ui.find({ type: 'Text', text: /^(Harować|Robić swoje|Pracować|Mozolić się)$/ })).toBeDefined()
})

const BAND = {
  plugin: 'krux-mod',
  component: 'AbovePrompt',
  requestId: 'band',
  viewport: { columns: 120, rows: 40 },
  props: { hasSurvey: false, isCollapsed: false, isWorking: true, maxRows: 10, bodyColumns: 120, scroll: { offset: 0, bodyRows: 10 }, view: {} },
} as const

test('while Claude works, the smith hammers above the prompt and names the tool', async ($, on) => {
  engine(on, new Map())
  await start($)
  await $.turn.start({ text: 'czytaj', turnId: 't1' })
  await $.tool.call({ tool: 'Read', file_path: '/repo/src/app.ts' })
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: 'Krux czytać runy' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: 'app.ts' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /uderzeń/ })).toBeUndefined()
  expect(await ui.find({ key: 'forge' })).toBeDefined()
})

test('Ghostty gets the forge in fine signs, no taller than before; Orca started from Ghostty and tmux keep the old one', async ($, on) => {
  const extras: Extras = {}
  engine(on, new Map(), extras)
  const ghostty = { TERM_PROGRAM: 'ghostty', TERM_PROGRAM_VERSION: '1.3.1' }
  for (const [env, fine] of [[ghostty, true], [{ ...ghostty, ORCA_APP_VERSION: '1.4.320' }, undefined], [{ TERM_PROGRAM: 'tmux', TERM_PROGRAM_VERSION: '3.5' }, undefined], [{}, undefined]] as const) {
    extras.env = env
    await start($)
    const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
    const { height, props } = (await ui.find({ key: 'forge' }))!.props
    expect([env, height, (props as ForgeProps).fine]).toEqual([env, 6, fine])
    await ui.unmount()
  }
})

test('the desktop draws no nameplates or reply rule: they count terminal cells; the band goes as Svg, not as Client', async ($, on) => {
  engine(on, new Map())
  await start($)
  await $.turn.start({ text: 'czytaj', turnId: 't1' })
  await $.tool.call({ tool: 'Read', file_path: '/repo/src/app.ts' })
  const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await band.find({ type: 'Client' } as never)).toBeUndefined()
  expect(await band.find({ type: 'Svg' })).toBeDefined()
  const reply = await $.ui.mount({ ...REPLY, surface: 'desktop', props: { text: 'Build pad.', isFirstOfReply: true } })
  expect(await reply.find({ type: 'Text', text: '⚒ Krux' })).toBeUndefined()
  expect(await reply.find({ type: 'Box', borderStyle: 'quote' } as never)).toBeUndefined()
  const own = await $.ui.mount({ plugin: 'krux-mod', surface: 'desktop', component: 'UserMessage', requestId: 'u1', props: { text: 'siema', origin: { kind: 'composer' }, isExpanded: false } })
  expect(await own.find({ type: 'Text', text: 'Morra' })).toBeUndefined()
})

test('a dim rule across the band separates it from the reply above', async ($, on) => {
  engine(on, new Map())
  await start($)
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  const rule = await ui.find({ type: 'Text', text: '─'.repeat(BAND.props.bodyColumns) })
  expect(rule).toBeDefined()
  expect(rule!.props.dimColor).toBe(true)
})

test('in a one-row caption only the target gives way: the verb and the hidden mates stay whole', async ($, on) => {
  engine(on, new Map(), { agents: [1, 2, 3, 4].map(id => ({ id: `a${id}`, status: 'running' })) })
  await start($)
  await $.turn.start({ text: 'szukaj', turnId: 't1' })
  for (const name of ['Niuch', 'Młot', 'Piryt', 'Ochra']) await $.agent.spawn(spawnOf({ prompt: 'Do roboty.', description: `${name}: robota`, run_in_background: true }))
  const command = 'git log --oneline --graph --all --since=2026-10-01'
  await $.tool.call({ tool: 'Bash', command })
  for (const [surface, bodyColumns] of [['terminal', 76], ['desktop', 84]] as const) {
    const ui = await $.ui.mount({ ...BAND, surface, props: { ...BAND.props, bodyColumns } })
    const texts = (await ui.findAll({ type: 'Text' })).map(text => text.text)
    const whole = (await ui.findAll({ type: 'Box' })).filter(box => box.props.flexShrink === 0).map(box => box.text)
    await ui.unmount()
    expect(texts).toContain(command)
    expect([surface, whole]).toEqual([surface, [expect.stringMatching(/^Krux /u), expect.stringMatching(/^\+\d z hordy$/u)]])
  }
})

test('the smith moves: frames change on the frame clock', async ($, on) => {
  engine(on, new Map())
  await start($)
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  const before = (await ui.findAll({ type: 'Text', in: 'forge' })).map(element => JSON.stringify(element.children)).join('')
  await ui.advance(450)
  const after = (await ui.findAll({ type: 'Text', in: 'forge' })).map(element => JSON.stringify(element.children)).join('')
  expect(before.length > 0).toBe(true)
  expect(after).not.toBe(before)
})

// Kolory rekwizytów sceny Kruxa, których nie ma w porównywanych scenach ani na samym orku.
// Czynności innego fachu Krux nie gra, więc ich kolory nie świadczą o scenie.
function propColors(scene: StageScene, ...others: StageScene[]): Set<string> {
  const cells = (of: StageScene) =>
    new Set(actsFor(of, 'Krux').flatMap(act => [...act.intro, ...Array.from({ length: act.length }, (_, t) => act.loop(t, t))]).join('').split(''))
  const taken = new Set([...'.gGrtb', ...others.flatMap(other => [...cells(other)])])
  // Pomarańcz dymka Kruxa to ten sam kolor co iskra: dymek nie świadczy o scenie.
  return new Set([...cells(scene)].filter(cell => !taken.has(cell)).map(cell => PALETTE[cell]!).filter(color => color !== SPEAKER_COLOR.Krux))
}

async function showsScene(ui: Parameters<typeof forgeColors>[0], scene: StageScene, ...others: StageScene[]) {
  const props = propColors(scene, ...others)
  return (await forgeColors(ui)).some(color => typeof color === 'string' && props.has(color))
}

// Kolory płótna: piksel w górnej połowie komórki to `color`, w dolnej `backgroundColor`.
async function forgeColors(ui: { findAll: (query: { type: string; in: string }) => Promise<{ props: Record<string, unknown> }[]> }) {
  return (await ui.findAll({ type: 'Text', in: 'forge' })).flatMap(element => [element.props.color, element.props.backgroundColor])
}

// Krok kumpla po jego gadce. Którą z linii wybierze zegar, test nie zgaduje.
function stepOf(mate: KruxMate, job: keyof (typeof MATE_VOICE)[KruxMate]['lines'], target: string, before = ''): RegExp {
  const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')
  return new RegExp(`^${literal(before)}(?:${MATE_VOICE[mate].lines[job].map(literal).join('|')}) ${literal(target)}$`, 'u')
}

// Dymek odsłania tekst po kawałku, a mówca bywa w głębi pokoju, więc na całą linię się czeka.
async function says(ui: Pick<Mounted, 'find'> & { advance: (ms: number) => Promise<unknown> }, text: RegExp): Promise<boolean> {
  for (let tick = 0; tick < 40; tick += 1) {
    if ((await ui.find({ type: 'Text', in: 'forge', text })) !== undefined) return true
    await ui.advance(FRAME_MS)
  }
  return false
}

test('on the desktop the band draws the room as one Svg, square pixels instead of half-block glyphs', async ($, on) => {
  engine(on, new Map())
  await start($)
  await $.turn.start({ text: 'czytaj', turnId: 't1' })
  await $.tool.call({ tool: 'Read', file_path: '/repo/src/app.ts' })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const svg = (await ui.find({ type: 'Svg' }))!
  const source = String(svg.props.source)
  expect(source.startsWith('<svg')).toBe(true)
  expect(source).toContain(PALETTE.g)
  expect(source).not.toMatch(/[▀▄█\u{1CD00}-\u{1CDE5}]/u)
  // Ten sam drobny Krux co w Ghostty: cień skóry ma tylko on.
  expect(source).toContain(FINE_PALETTE[2]!)
  expect(source.length).toBeLessThan(131_072)
  expect(String(svg.props.alt)).toContain('Krux czytać runy')
  // Podpis stoi nad rysunkiem, więc pokój bierze całą szerokość pasa: 120 kolumn, nie 90.
  expect(source).toContain('viewBox="0 0 120 12"')
  // Podpis zostaje tekstem Desktopu, kreski nad pasem Desktop nie potrzebuje.
  expect(await ui.find({ type: 'Text', text: 'Krux czytać runy' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^─+$/u })).toBeUndefined()
})

test('on the desktop the band moves on the mod clock while there is motion, and the clock stops at rest', async ($, on) => {
  const clock = engine(on, new Map())
  await start($)
  await $.turn.start({ text: 'czytaj', turnId: 't1' })
  await $.tool.call({ tool: 'Read', file_path: '/repo/src/app.ts' })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const frames = new Set<string>()
  for (let i = 0; i < 12; i += 1) {
    await clock.advance(150)
    frames.add(String((await ui.find({ type: 'Svg' }))!.props.source))
  }
  expect(frames.size).toBeGreaterThan(4)
  await ui.unmount()
  // W spoczynku Krux śpi: po wypisaniu dymka nic się nie rusza, więc i nic nie przerysowuje.
  const rest = await $.ui.mount({ ...BAND, requestId: 'band-rest', surface: 'desktop', props: { ...BAND.props, isWorking: false } })
  for (let i = 0; i < 20; i += 1) await clock.advance(150)
  const asleep = String((await rest.find({ type: 'Svg' }))!.props.source)
  for (let i = 0; i < 10; i += 1) await clock.advance(150)
  expect(String((await rest.find({ type: 'Svg' }))!.props.source)).toBe(asleep)
})

test('on the desktop the resting room wakes on the mod clock: after the quiet a stroller walks, also past the nap', { timeoutMs: 30_000 }, async ($, on) => {
  let ticks = 0
  on('clock.every', { ms: FRAME_MS }, ($c, e, next) => { ticks += 1; return next(e) })
  const clock = engine(on, new Map())
  await start($)
  const rest = await $.ui.mount({ ...BAND, surface: 'desktop', props: { ...BAND.props, isWorking: false } })
  const shot = async () => String((await rest.find({ type: 'Svg' }))!.props.source)
  for (let i = 0; i < 20; i += 1) await clock.advance(150)
  const asleep = await shot()
  // Cisza: klatki stoją, ale zegar liczy ją dalej; po niej pokój budzi się i rysuje ruch.
  const woken = new Set<string>()
  for (let i = 0; i < 120; i += 1) {
    await clock.advance(150)
    woken.add(await shot())
  }
  expect(woken.size).toBeGreaterThan(8)
  // Po obchodzie znów cisza, dłuższa niż próg drzemki: zegar tyka dalej i budzi pokój drugi raz.
  let quiet = await shot()
  let still = 0
  for (let i = 0; i < 300 && still < 30; i += 1) {
    await clock.advance(150)
    const now = await shot()
    still = now === quiet ? still + 1 : 0
    quiet = now
  }
  expect(still).toBe(30)
  const before = ticks
  const later = new Set<string>()
  for (let i = 0; i < 400; i += 1) {
    await clock.advance(150)
    later.add(await shot())
  }
  expect(ticks).toBeGreaterThan(before + 300)
  expect(later.size).toBeGreaterThan(8)
  expect(asleep.startsWith('<svg')).toBe(true)
  for (const source of [...woken, ...later]) expect(source.length).toBeLessThan(131_072)
})

test('a collapsed band draws no canvas, so nothing ticks behind it, on the terminal and on the desktop', async ($, on) => {
  let ticks = 0
  on('clock.every', { ms: FRAME_MS }, ($c, e, next) => { ticks += 1; return next(e) })
  const clock = engine(on, new Map())
  await start($)
  await $.turn.start({ text: 'czytaj', turnId: 't1' })
  await $.tool.call({ tool: 'Read', file_path: '/repo/src/app.ts' })
  for (const surface of ['terminal', 'desktop'] as const) {
    const folded = await $.ui.mount({ ...BAND, requestId: `folded-${surface}`, surface, props: { ...BAND.props, isCollapsed: true } })
    expect([surface, await folded.find({ type: 'Client' }), await folded.find({ type: 'Svg' }), await folded.find({ type: 'Text', text: 'Krux czytać runy' })]).toEqual([surface, undefined, undefined, undefined])
    await clock.advance(3000)
    expect([surface, ticks]).toEqual([surface, 0])
    await folded.unmount()
  }
  // Rozwinięty rysuje płótno jak zwykle.
  const open = await $.ui.mount({ ...BAND, requestId: 'unfolded', surface: 'terminal' })
  expect(await open.find({ type: 'Client' })).toBeDefined()
})

test('on the desktop the /krux pane shows the smith as Svg too', async ($, on) => {
  engine(on, new Map())
  await start($)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const svg = (await ui.find({ type: 'Svg' }))!
  expect(String(svg.props.source)).toContain(PALETTE.k)
  expect(String(svg.props.source)).not.toMatch(/[▀▄█]/u)
})

test('on the desktop the mod clock stops while the canvas stands still and starts again with motion', async ($, on) => {
  let ticks = 0
  // Każdy okres `$.clock.every` to jedno tyknięcie zegara płótna.
  on('clock.every', { ms: FRAME_MS }, ($c, e, next) => { ticks += 1; return next(e) })
  const clock = engine(on, new Map())
  await start($)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await clock.advance(1500)
  expect(ticks).toBeGreaterThan(0)
  // Przycisk 4 gasi animacje: płótno stoi, więc ani nie liczy klatek, ani nie zasypia.
  await ui.press({ key: 'toggle-animacje' })
  await clock.advance(1500)
  const still = ticks
  await ui.unmount()
  await clock.advance(60_000)
  expect(ticks).toBe(still)
  const again = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await again.press({ key: 'toggle-animacje' })
  await clock.advance(1500)
  expect(ticks).toBeGreaterThan(still)
})

test('a Bash test uses the testing scene instead of mining', async ($, on) => {
  engine(on, new Map())
  await start($)
  await $.turn.start({ text: 'odpal', turnId: 't1' })
  await $.tool.call({ tool: 'Bash', command: 'npm test' })
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: 'Krux bić próbę stali' })).toBeDefined()
  expect(((await ui.find({ key: 'forge' }))!.props.props as { orcs: { scene: string }[] }).orcs[0]!.scene).toBe('test')
})

test('model chunks change the phase live and pass through with their result intact', async ($, on) => {
  engine(on, new Map(), { agents: [{ id: 'a1', status: 'running' }] })
  const chunks: TurnStepChunk[] = [{ kind: 'thinking', index: 0, text: 'Hmm', ref: 1 }, { kind: 'text', index: 1, text: 'Odpowiedź', ref: 2 }]
  const result: TurnStepResult = {
    turnId: 't1',
    index: 0,
    answer: 'Odpowiedź',
    toolUses: [{ name: 'Bash', input: { command: 'npm test' } }],
    stopReason: 'tool_use',
    usage: { input_tokens: 12, output_tokens: 34, cache_read_input_tokens: 56, cache_creation_input_tokens: 78, model: 'claude-opus-5-5' },
  }
  let closed = 0
  on('turn.step', async function* (_$, e) {
    try {
      for (const chunk of chunks) yield chunk
      return { ...result, turnId: e.turnId, index: e.index }
    } finally { closed += 1 }
  })
  await start($)
  await $.turn.start({ text: 'pisz', turnId: 't1' })
  await $.tool.call({ tool: 'Edit', file_path: '/repo/a.ts', old_string: 'a', new_string: 'b' })
  await $.agent.spawn(spawnOf({ description: 'Niuch: zwiad', prompt: 'Niuch szukać.' }))
  for (const agentId of [undefined, 'a1']) {
    const stream = $.turn.step({ turnId: 't1', index: 0, model: 'claude-opus-5-5', messageCount: 1, ...(agentId === undefined ? {} : { agentId }) })
    const received = []
    let returned: unknown
    for (;;) {
      const item = await stream.next()
      if (item.done) { returned = item.value; break }
      const chunk = item.value
      received.push(chunk)
      const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
      const orcs = ((await ui.find({ key: 'forge' }))!.props.props as { orcs: { key: string; scene: string }[] }).orcs
      expect(orcs.find(orc => orc.key === (agentId ?? 'krux'))!.scene).toBe(agentId === undefined ? 'hammer' : chunk.kind === 'thinking' ? 'think' : 'write')
      // Krux ma już stanowisko z narzędzia: duma przy nim, a fazę mówi podpis.
      if (agentId === undefined) expect(await ui.find({ type: 'Text', text: chunk.kind === 'thinking' ? /^Krux (?:dumać|ważyć|mielić)/u : /^Krux (?:skrobać|ryć|ciosać)/u })).toBeDefined()
      await ui.unmount()
    }
    expect(received).toEqual(chunks)
    expect(returned).toEqual(result)
  }
  const cancelled = $.turn.step({ turnId: 't1', index: 1, model: 'claude-opus-5-5', messageCount: 1 })
  await cancelled.next()
  await cancelled.return(undefined as never)
  expect(closed).toBe(3)
})

test('a tool chunk names the tool, but Bash keeps the scene until its command is known', async ($, on) => {
  engine(on, new Map())
  // Kawałki narzędzi bez `ref`: harness bierze je takie, jakie przyszły, i nie czeka na blok silnika.
  const chunks: TurnStepChunk[] = [
    { kind: 'text', index: 0, text: 'Puszczam.', ref: 1 },
    { kind: 'tool', index: 1, id: 'toolu_1', name: 'Bash' },
    { kind: 'input', index: 1, json: '{"command":"npm test"}' },
    { kind: 'tool', index: 2, id: 'toolu_2', name: 'Read' },
    { kind: 'input', index: 2, json: '{"file_path":"a.ts"}' },
  ]
  on('turn.step', async function* (_$, e) {
    for (const chunk of chunks) yield chunk
    return { turnId: e.turnId, index: e.index, answer: 'Puszczam.', toolUses: [], stopReason: 'end_turn', usage: null }
  })
  const written: string[] = []
  on('state.set', ($, e, next) => {
    if (e.plugin === 'krux-mod' && e.key === 'activity') written.push(String((e.value as { scene?: string } | null)?.scene))
    return next(e)
  })
  await start($)
  await $.turn.start({ text: 'puść', turnId: 't1' })
  written.length = 0
  const stream = $.turn.step({ turnId: 't1', index: 0, model: 'claude-opus-5-5', messageCount: 1 })
  while (!(await stream.next()).done);
  // Pisanie, potem od razu zwój: kawałek `Bash` nie zapisał zgadniętego kilofa.
  expect(written).toEqual(['write', 'read'])
})

test('chunks of one phase keep its start: one write per change of phase', async ($, on) => {
  engine(on, new Map())
  const chunks: TurnStepChunk[] = [
    { kind: 'thinking', index: 0, text: 'Hmm', ref: 1 },
    { kind: 'thinking', index: 0, text: ' dalej', ref: 2 },
    { kind: 'text', index: 1, text: 'Raz', ref: 3 },
    { kind: 'text', index: 1, text: ' dwa', ref: 4 },
  ]
  on('turn.step', async function* (_$, e) {
    for (const chunk of chunks) yield chunk
    return { turnId: e.turnId, index: e.index, answer: 'Raz dwa', toolUses: [], stopReason: 'end_turn', usage: null }
  })
  const written: string[] = []
  on('state.set', ($, e, next) => {
    if (e.plugin === 'krux-mod' && e.key === 'activity') written.push(String((e.value as { scene?: string } | null)?.scene))
    return next(e)
  })
  await start($)
  await $.turn.start({ text: 'pisz', turnId: 't1' })
  written.length = 0
  const stream = $.turn.step({ turnId: 't1', index: 0, model: 'claude-opus-5-5', messageCount: 1 })
  while (!(await stream.next()).done);
  expect(written).toEqual(['think', 'write'])
})

test('a new scene waits out a second and a half, so quick tools do not flicker', async ($, on) => {
  engine(on, new Map())
  await start($)
  await $.turn.start({ text: 'czytaj', turnId: 't1' })
  await $.tool.call({ tool: 'Read', file_path: '/repo/src/app.ts' })
  // Wąsko i nisko, bez pokoju: jego kolory to też kolory rekwizytów.
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal', props: { ...BAND.props, bodyColumns: 80, maxRows: 5 } })
  expect(await showsScene(ui, 'pick', 'read')).toBe(false)
  await ui.advance(600)
  await $.tool.call({ tool: 'Bash', command: 'npm test' })
  await ui.advance(300)
  expect(await showsScene(ui, 'pick', 'read')).toBe(false)
  // Po przytrzymaniu zwój domyka obieg pętli i schodzi, ork staje i bierze się do kopania.
  let digging = false
  for (let tick = 0; tick < 30 && !digging; tick += 1) {
    await ui.advance(150)
    digging = await showsScene(ui, 'pick', 'read')
  }
  expect(digging).toBe(true)
})

test('a dispatched Niuch runs onto the stage in his apron and takes the bubble', async ($, on) => {
  engine(on, new Map(), { agents: [{ id: 'a1', status: 'running' }] })
  await start($)
  await $.turn.start({ text: 'szukaj', turnId: 't1' })
  await $.agent.spawn(spawnOf({ prompt: 'Jesteś Niuch, zwiad. Znajdź wywołania.', description: 'Niuch: zwiad' }))
  await $.tool.call(inLoop('a1', { tool: 'Grep', pattern: 'lore' }))
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await forgeColors(ui)).toContain(NIUCH)
  expect(await says(ui, stepOf('Niuch', 'torch', 'lore'))).toBe(true)
})

test('a horde agent type puts its mate on stage even when the task does not name him', async ($, on) => {
  engine(on, new Map(), { agents: [{ id: 'a1', status: 'running' }] })
  await start($)
  await $.turn.start({ text: 'szukaj', turnId: 't1' })
  await $.agent.spawn(spawnOf({ prompt: 'Znajdź wywołania endpointu.', description: 'zwiad endpointu', subagentType: 'krux-mod:niuch' }))
  await $.tool.call(inLoop('a1', { tool: 'Grep', pattern: 'lore' }))
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await forgeColors(ui)).toContain(NIUCH)
})

test('the band keeps six rows when nobody talks, so nothing jumps', async ($, on) => {
  engine(on, new Map())
  await start($)
  await $.turn.start({ text: 'myśl', turnId: 't1' })
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await ui.find({ key: 'bubble-0', in: 'forge' })).toBeDefined()
  expect(await ui.find({ type: 'Text', in: 'forge', text: /│/ })).toBeUndefined()
})

test('a spawned mate gets up from his cot in his own apron and stays at work', async ($, on) => {
  engine(on, new Map(), { agents: [{ id: 'a1', status: 'running' }] })
  await start($)
  await $.turn.start({ text: 'szukaj', turnId: 't1' })
  await $.tool.call({ tool: 'Read', file_path: '/repo/a.ts' })
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await forgeColors(ui)).not.toContain(NIUCH)
  await $.agent.spawn(spawnOf({ prompt: 'Niuch, zwiad.', description: 'Niuch: zwiad' }))
  await ui.advance(300)
  expect(await forgeColors(ui)).toContain(NIUCH)
  await ui.advance(3000)
  expect(await forgeColors(ui)).toContain(NIUCH)
})

test('a mate done with his loop goes back to his cot, then the stage is Krux alone', async ($, on) => {
  engine(on, new Map(), { agents: [{ id: 'a1', status: 'running' }] })
  await start($)
  await $.turn.start({ text: 'szukaj', turnId: 't1' })
  await $.agent.spawn(spawnOf({ prompt: 'Niuch, zwiad.', description: 'Niuch: zwiad' }))
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await forgeColors(ui)).toContain(NIUCH)
  await $.turn.complete({ answer: 'jest', durationMs: 10, isAborted: false, turnId: 'sub', reason: 'answer', agentId: 'a1' })
  expect(await forgeColors(ui)).toContain(NIUCH)
  await ui.advance(12_000)
  expect(await forgeColors(ui)).not.toContain(NIUCH)
})

test('waiting on a foreground Agent, Krux puts his feet up', async ($, on) => {
  let release = () => {}
  const agentGate = new Promise<void>(resolve => (release = resolve))
  let reach = () => {}
  const reached = new Promise<void>(resolve => (reach = resolve))
  engine(on, new Map(), { agentGate, agents: [{ id: 'a1', status: 'running' }], onToolCall: () => reach() })
  await start($)
  await $.turn.start({ text: 'szukaj', turnId: 't1' })
  const call = $.tool.call({ tool: 'Agent', description: 'Niuch: zwiad', prompt: 'Niuch, zwiad.' } as unknown as Parameters<Engine['tool']['call']>[0])
  // Hook wywołania biegnie dalej, aż silnik zawiśnie na bramce `Agent`.
  await reached
  await $.agent.spawn(spawnOf({ prompt: 'Niuch, zwiad.', description: 'Niuch: zwiad' }))
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal', props: { ...BAND.props, maxRows: 5 } })
  expect(await ui.find({ type: 'Text', text: 'Krux czekać na hordę' })).toBeDefined()
  await ui.advance(4000)
  expect(await showsScene(ui, 'lounge', 'horn', 'hammer')).toBe(true)
  release()
  await call
})

test('a mate done hands his scroll over the band, and Krux takes it on the sofa, not with the horn', async ($, on) => {
  let release = () => {}
  const agentGate = new Promise<void>(resolve => (release = resolve))
  let reach = () => {}
  const reached = new Promise<void>(resolve => (reach = resolve))
  engine(on, new Map(), { agentGate, agents: [{ id: 'a1', status: 'running' }], onToolCall: () => reach() })
  await start($)
  await $.turn.start({ text: 'szukaj', turnId: 't1' })
  const call = $.tool.call({ tool: 'Agent', description: 'Niuch: zwiad', prompt: 'Niuch, zwiad.' } as unknown as Parameters<Engine['tool']['call']>[0])
  await reached
  await $.agent.spawn(spawnOf({ prompt: 'Niuch, zwiad.', description: 'Niuch: zwiad' }))
  await $.turn.complete({ answer: 'jest', durationMs: 10, isAborted: false, turnId: 'sub', reason: 'answer', agentId: 'a1' })
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  const props = (await ui.find({ key: 'forge' }))!.props.props as { orcs: { scene: string }[]; cues: { key: string; kind: string }[] }
  expect(props.cues.some(cue => cue.key === 'a1' && cue.kind === 'handoff')).toBe(true)
  expect(props.orcs[0]!.scene).toBe('lounge')
  release()
  await call
})

test('the old Task tool name puts Krux on the sofa too', async ($, on) => {
  let release = () => {}
  const agentGate = new Promise<void>(resolve => (release = resolve))
  let reach = () => {}
  const reached = new Promise<void>(resolve => (reach = resolve))
  engine(on, new Map(), { agentGate, agents: [{ id: 'a1', status: 'running' }], onToolCall: () => reach() })
  await start($)
  await $.turn.start({ text: 'szukaj', turnId: 't1' })
  const call = $.tool.call({ tool: 'Task', description: 'Niuch: zwiad', prompt: 'Niuch, zwiad.' } as unknown as Parameters<Engine['tool']['call']>[0])
  await reached
  await $.agent.spawn(spawnOf({ prompt: 'Niuch, zwiad.', description: 'Niuch: zwiad' }))
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: 'Krux czekać na hordę' })).toBeDefined()
  release()
  await call
})

test('at rest with a background mate still working, Krux lounges instead of hammering', async ($, on) => {
  engine(on, new Map(), { agents: [{ id: 'a1', status: 'running' }] })
  await start($)
  await $.agent.spawn(spawnOf({ prompt: 'Lont, rozbiórka.', description: 'Lont: rozbiórka', run_in_background: true }))
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal', props: { ...BAND.props, isWorking: false, maxRows: 5 } })
  expect(await showsScene(ui, 'lounge', 'hammer')).toBe(true)
  expect(await ui.find({ type: 'Text', text: 'Krux czekać na hordę' })).toBeDefined()
})

test('an unnamed agent runs on grey and nobody gets credit for its work', async ($, on) => {
  engine(on, new Map(), { agents: [{ id: 'a1', status: 'running' }] })
  await start($)
  await $.turn.start({ text: 'szukaj', turnId: 't1' })
  await $.agent.spawn(spawnOf({ prompt: 'Przeszukaj kod pod kątem endpointu.', description: 'zwiad po kodzie' }))
  await $.tool.call(inLoop('a1', { tool: 'Read', file_path: '/repo/api.ts' }))
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await forgeColors(ui)).toContain(NAMELESS)
  const texts = (await ui.findAll({ type: 'Text', in: 'forge' })).map(element => JSON.stringify(element.children)).join('')
  expect(/Niuch|Grom|Piryt|Ochr|Młot|Lont/u.test(texts)).toBe(false)
})

test('a nested spawn stays off the stage', async ($, on) => {
  engine(on, new Map(), { agents: [{ id: 'a1', status: 'running' }, { id: 'a2', status: 'running' }] })
  await start($)
  await $.agent.spawn(spawnOf({ prompt: 'Młot, testy.', description: 'Młot', parentAgentId: 'outer' }))
  const nested = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await forgeColors(nested)).not.toContain(MLOT)
  await nested.unmount()
  // Ten sam Młot z pętli głównej staje na scenie: płótno go rysuje.
  await $.agent.spawn(spawnOf({ prompt: 'Młot, testy.', description: 'Młot' }))
  const top = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await forgeColors(top)).toContain(MLOT)
})

test('the orc leaves the stage when its loop completes', async ($, on) => {
  engine(on, new Map(), { agents: [{ id: 'a1', status: 'running' }] })
  await start($)
  await $.agent.spawn(spawnOf({ prompt: 'Młot, puść testy.', description: 'Młot: testy' }))
  const working = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await forgeColors(working)).toContain(MLOT)
  await working.unmount()
  await $.turn.complete({ answer: 'zielono', durationMs: 10, isAborted: false, turnId: 'sub', reason: 'answer', agentId: 'a1' })
  const done = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await forgeColors(done)).not.toContain(MLOT)
})

// Tekst dymka: osobny ciąg bez koloru między ramką `│ ` i ` │`, nie piksele ani ramka.
const SAID = /^[^\s▀▄█│╭╰]/u

test('after a failed run the bubble keeps naming the work at hand, never the result', async ($, on) => {
  engine(on, new Map(), { toolError: '(fail) cache > drugi request [3ms]\n1 pass\n1 fail', agents: [{ id: 'a1', status: 'running' }] })
  await start($)
  await $.turn.start({ text: 'testy', turnId: 't1' })
  await $.tool.call({ tool: 'Bash', command: 'npm test' })
  const said = async () => {
    const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
    await ui.advance(2100)
    const text = (await ui.findAll({ type: 'Text', in: 'forge', text: SAID })).map(element => JSON.stringify(element.children)).join('')
    await ui.unmount()
    return text
  }
  expect(await said()).toMatch(/\S/u)
  expect(await said()).not.toMatch(/Smród|Robak|Padły|cache/u)
  // Kumpel ze złym wynikiem też mówi tylko, co robi.
  await $.agent.spawn(spawnOf({ prompt: 'Młot: testy', description: 'Młot' }))
  await $.tool.call(inLoop('a1', { tool: 'Bash', command: 'npm test' }))
  expect(await said()).toContain('npm test')
  expect(await said()).not.toMatch(/Smród|Robak|Padły|cache/u)
})

test('a low band drops the bubble into the caption with the speaker’s name', async ($, on) => {
  engine(on, new Map(), { agents: [{ id: 'a1', status: 'running' }] })
  await start($)
  await $.turn.start({ text: 'szukaj', turnId: 't1' })
  await $.agent.spawn(spawnOf({ prompt: 'Niuch, zwiad.', description: 'Niuch: zwiad' }))
  await $.tool.call(inLoop('a1', { tool: 'Grep', pattern: 'lore' }))
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal', props: { ...BAND.props, maxRows: 3 } })
  expect(await ui.find({ type: 'Text', text: stepOf('Niuch', 'torch', 'lore', 'Niuch: ') })).toBeDefined()
  expect(await ui.find({ type: 'Text', in: 'forge', text: /│/ })).toBeUndefined()
})

test('a band three rows high drops the rule; two rows leave one line of text', async ($, on) => {
  engine(on, new Map())
  await start($)
  await $.turn.start({ text: 'czytaj', turnId: 't1' })
  await $.tool.call({ tool: 'Read', file_path: '/repo/src/app.ts' })
  const rule = { type: 'Text', text: '─'.repeat(BAND.props.bodyColumns) }
  const low = await $.ui.mount({ ...BAND, surface: 'terminal', props: { ...BAND.props, maxRows: 3 } })
  expect(await low.find({ key: 'forge' })).toBeDefined()
  expect(await low.find(rule)).toBeUndefined()
  await low.unmount()
  const four = await $.ui.mount({ ...BAND, surface: 'terminal', props: { ...BAND.props, maxRows: 4 } })
  expect(await four.find(rule)).toBeDefined()
  await four.unmount()
  const tiny = await $.ui.mount({ ...BAND, surface: 'terminal', props: { ...BAND.props, maxRows: 2 } })
  expect(await tiny.find({ key: 'forge' })).toBeUndefined()
  const line = await tiny.find({ type: 'Text', text: /^⚒ Krux czytać runy .*app\.ts$/ })
  expect(line?.props.wrap).toBe('truncate-end')
  expect(await tiny.find(rule)).toBeDefined()
})

test('a surface without terminal cells gets no band, not even a text line', async ($, on) => {
  engine(on, new Map())
  await start($)
  await $.turn.start({ text: 'czytaj', turnId: 't1' })
  await $.tool.call({ tool: 'Read', file_path: '/repo/src/app.ts' })
  for (const surface of ['vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface, props: { ...BAND.props, maxRows: 3 } })
    expect(await ui.find({ type: 'Text', text: '─'.repeat(BAND.props.bodyColumns) })).toBeUndefined()
    expect(await ui.find({ type: 'Text', text: /^[⚒▤] .*app\.ts/ })).toBeUndefined()
    await ui.unmount()
  }
})

test('on a narrow terminal mates leave before Krux and the caption counts them', async ($, on) => {
  engine(on, new Map(), { agents: [{ id: 'a1', status: 'running' }, { id: 'a2', status: 'running' }] })
  await start($)
  await $.turn.start({ text: 'szukaj', turnId: 't1' })
  await $.agent.spawn(spawnOf({ prompt: 'Niuch, zwiad.', description: 'Niuch: zwiad' }))
  await $.agent.spawn(spawnOf({ prompt: 'Młot, testy.', description: 'Młot: testy' }))
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal', props: { ...BAND.props, bodyColumns: 60, maxRows: 7 } })
  expect(await ui.find({ key: 'forge' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^\+2 z hordy/ })).toBeDefined()
  expect(await forgeColors(ui)).not.toContain(NIUCH)
})

test('when the stage narrows, a mate past the last slot walks back into a free one', async ($, on) => {
  engine(on, new Map(), { agents: [{ id: 'a1', status: 'running' }, { id: 'a2', status: 'running' }, { id: 'a3', status: 'running' }] })
  await start($)
  await $.turn.start({ text: 'szukaj', turnId: 't1' })
  const wide = { ...BAND.props, bodyColumns: 140 }
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal', props: wide })
  await $.agent.spawn(spawnOf({ prompt: 'Niuch, zwiad.', description: 'Niuch: zwiad' }))
  await $.agent.spawn(spawnOf({ prompt: 'Młot, testy.', description: 'Młot: testy' }))
  await $.agent.spawn(spawnOf({ prompt: 'Lont, rozbiórka.', description: 'Lont: rozbiórka' }))
  await ui.advance(4000)
  expect(await forgeColors(ui)).toContain(LONT)
  await $.turn.complete({ answer: 'jest', durationMs: 10, isAborted: false, turnId: 'sub', reason: 'answer', agentId: 'a1' })
  await ui.redraw({ ...wide, bodyColumns: 120 })
  await ui.advance(4000)
  expect(await forgeColors(ui)).toContain(LONT)
  expect(await ui.find({ type: 'Text', text: /z hordy/ })).toBeUndefined()
})

test('a background agent stays on stage while listed as running, idle or not', async ($, on) => {
  engine(on, new Map(), { agents: [{ id: 'a1', status: 'running' }] })
  await start($)
  await $.agent.spawn(spawnOf({ prompt: 'Lont, rozbiórka.', description: 'Lont: rozbiórka', run_in_background: true }))
  await $.tool.call(inLoop('a1', { tool: 'Read', file_path: '/repo/api.ts' }))
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal', props: { ...BAND.props, isWorking: false } })
  expect(await forgeColors(ui)).toContain(LONT)
  expect(await says(ui, stepOf('Lont', 'read', 'api.ts'))).toBe(true)
})

test('a mate resumed with SendMessage comes back on stage under his own name on his first tool', async ($, on) => {
  let latestCrew: KruxCrew | undefined
  on('state.set', ($, e, next) => {
    if (e.plugin === 'krux-mod' && e.key === 'crew') latestCrew = e.value as KruxCrew
    return next(e)
  })
  engine(on, new Map(), { agents: [{ id: 'a1', status: 'running' }] })
  await start($)
  await $.turn.start({ text: 'szukaj', turnId: 't1' })
  await $.agent.spawn(spawnOf({ prompt: 'Niuch, zwiad.', description: 'Niuch: zwiad' }))
  await $.turn.complete({ answer: 'jest', durationMs: 10, isAborted: false, turnId: 'sub', reason: 'answer', agentId: 'a1' })
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  await ui.advance(12_000)
  expect(await forgeColors(ui)).not.toContain(NIUCH)
  // Wznowienie nie odpala agent.spawn: kumpel wraca z pierwszym narzędziem.
  await $.tool.call(inLoop('a1', { tool: 'Grep', pattern: 'lore' }))
  expect(latestCrew?.members.map(member => member.mate)).toEqual(['Niuch'])
  await ui.advance(3000)
  expect(await forgeColors(ui)).toContain(NIUCH)
})

test('a tool from an unknown agent id does not put anyone on stage', async ($, on) => {
  let latestCrew: KruxCrew | undefined
  on('state.set', ($, e, next) => {
    if (e.plugin === 'krux-mod' && e.key === 'crew') latestCrew = e.value as KruxCrew
    return next(e)
  })
  engine(on, new Map(), { agents: [{ id: 'x9', status: 'running' }] })
  await start($)
  await $.turn.start({ text: 'szukaj', turnId: 't1' })
  await $.tool.call(inLoop('x9', { tool: 'Grep', pattern: 'lore' }))
  expect(latestCrew?.members ?? []).toEqual([])
})

test('an agent no longer running drops off the stage even without its completion', async ($, on) => {
  const agents: { id: string; status: AgentStatus }[] = [{ id: 'a1', status: 'running' }]
  const clock = engine(on, new Map(), { agents })
  await start($)
  await $.agent.spawn(spawnOf({ prompt: 'Lont, rozbiórka.', description: 'Lont: rozbiórka' }))
  const running = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await forgeColors(running)).toContain(LONT)
  await running.unmount()
  agents[0]!.status = 'completed'
  // Pas bierze listę z zegara sceny (co 2 s), nie z `$.agent.list()` przy każdym rysunku.
  await clock.advance(2000)
  const gone = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await forgeColors(gone)).not.toContain(LONT)
})

test('a mate waiting on his own agent stays on stage, an idle or killed one leaves', async ($, on) => {
  const state = stateOf(on)
  const agents: { id: string; status: AgentStatus }[] = [{ id: 'a1', status: 'waiting' }]
  const clock = engine(on, new Map(), { agents })
  await start($)
  await $.agent.spawn(spawnOf({ prompt: 'Lont, rozbiórka.', description: 'Lont: rozbiórka' }))
  const members = () => state('crew')?.members.length
  await clock.advance(6000)
  expect(members()).toBe(1)
  agents[0]!.status = 'killed'
  await clock.advance(2000)
  expect(members()).toBe(0)
})

test('a mate sent out while the agent list is on its way stays on stage', async ($, on) => {
  const state = stateOf(on)
  const agents: { id: string; status: AgentStatus }[] = [{ id: 'a1', status: 'running' }]
  let ask = () => {}
  let answer = () => {}
  const asked = new Promise<void>(resolve => { ask = resolve })
  const listed = new Promise<void>(resolve => { answer = resolve })
  const clock = engine(on, new Map(), { agents, beforeAgentList: async () => {
    ask()
    await listed
  } })
  await start($)
  await $.agent.spawn(spawnOf({ prompt: 'Lont, rozbiórka.', description: 'Lont: rozbiórka' }))
  const tick = clock.advance(2000)
  await asked
  // Lista powstała przed Młotem, więc go nie zna; Lonta też już nie ma wśród żywych.
  agents[0]!.status = 'completed'
  await $.agent.spawn(spawnOf({ prompt: 'Młot, kuj.', description: 'Młot: kucie' }))
  answer()
  await tick
  await clock.settle()
  expect(state('crew')?.members.map(member => member.mate)).toEqual(['Młot'])
})

test('of two tools at once the scene returns to the one still running', async ($, on) => {
  const state = stateOf(on)
  let open = () => {}
  engine(on, new Map(), { toolGate: { Bash: new Promise<void>(done => { open = done }) } })
  await start($)
  await $.turn.start({ text: 'testy', turnId: 't1' })
  const scene = () => state('activity')?.scene
  const tests = $.tool.call({ tool: 'Bash', command: 'npm test' })
  await until(() => scene() === 'test')
  await $.tool.call({ tool: 'Read', file_path: '/repo/a.ts' })
  expect(scene()).toBe('test')
  open()
  await tests
})

test('a long phase sends Krux for its own kit, a short one leaves him at the last tool', async ($, on) => {
  const state = stateOf(on)
  const clock = engine(on, new Map())
  on('turn.step', async function* (_$, e) {
    yield { kind: 'thinking', index: 0, text: 'Hmm', ref: 1 } as TurnStepChunk
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, model: 'claude-opus-5-6' } } as TurnStepResult
  })
  await start($)
  await $.turn.start({ text: 'kuj', turnId: 't1' })
  await $.tool.call({ tool: 'Edit', file_path: '/repo/a.ts', old_string: 'a', new_string: 'b' })
  for await (const _chunk of $.turn.step({ turnId: 't1', index: 0, model: 'claude-opus-5-6', messageCount: 1 })) void _chunk
  const doing = () => state('activity')
  await clock.advance(5000)
  expect(doing()).toMatchObject({ scene: 'think', station: 'hammer' })
  await clock.advance(4000)
  expect(doing()?.scene).toBe('think')
  expect(doing()?.station).toBeUndefined()
  // Po czekaniu nie duma na leżąco: ławy nikt nie trzyma.
  await $.tool.call({ tool: 'Bash', command: 'sleep 60' })
  expect(doing()?.scene).toBe('wait')
  for await (const _chunk of $.turn.step({ turnId: 't1', index: 1, model: 'claude-opus-5-6', messageCount: 1 })) void _chunk
  expect(doing()?.scene).toBe('think')
  expect(doing()?.station).toBeUndefined()
})

test('a face outlives the turn of its event by one turn, not by the whole talk after it', async ($, on) => {
  const state = stateOf(on)
  const extras: Extras = { toolError: 'boom' }
  engine(on, new Map(), extras)
  await start($)
  const face = () => state('mood')?.faces.Krux
  await $.turn.start({ text: 'wdróż', turnId: 't1' })
  await $.tool.call({ tool: 'Bash', command: './deploy.sh' })
  expect(face()).toBe('grumpy')
  await $.turn.start({ text: 'czemu padło?', turnId: 't2' })
  expect(face()).toBe('grumpy')
  await $.turn.start({ text: 'a co z README?', turnId: 't3' })
  expect(face()).toBe('calm')
})

test('band redraws never ask for the agent list, only the stage clock does', async ($, on) => {
  let listings = 0
  engine(on, new Map(), { agents: [{ id: 'a1', status: 'running' }], beforeAgentList: async () => { listings += 1 } })
  await start($)
  await $.turn.start({ text: 'szukaj', turnId: 't1' })
  await $.agent.spawn(spawnOf({ prompt: 'Niuch, zwiad.', description: 'Niuch: zwiad' }))
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await forgeColors(ui)).toContain(NIUCH)
  const before = listings
  for (let i = 0; i < 5; i += 1) await ui.redraw()
  expect(listings).toBe(before)
  expect(await forgeColors(ui)).toContain(NIUCH)
})

test('the band stays empty with the animations off, working or idle', async ($, on) => {
  engine(on, new Map<string, unknown>([['modes', { persona: true, animacje: false, kowal: true }]]))
  await start($)
  for (const isWorking of [true, false]) {
    const ui = await $.ui.mount({ ...BAND, surface: 'terminal', props: { ...BAND.props, isWorking } })
    expect(await ui.find({ key: 'forge' })).toBeUndefined()
    await ui.unmount()
  }
})

test('idle, the smith stands still with only the rest title, keeping strike counts in state', async ($, on) => {
  const counts = { strikes: 0, sessionStrikes: 0 }
  on('state.set', ($, e, next) => {
    if (e.plugin === 'krux-mod' && (e.key === 'strikes' || e.key === 'sessionStrikes')) counts[e.key] = Number(e.value)
    return next(e)
  })
  engine(on, new Map())
  await start($)
  for (const turnId of ['t1', 't2']) {
    await $.turn.start({ text: 'kop', turnId })
    await $.tool.call({ tool: 'Bash', command: 'ls' })
    if (turnId === 't2') await $.tool.call({ tool: 'Read', file_path: '/repo/a.ts' })
  }
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal', props: { ...BAND.props, isWorking: false } })
  expect(await ui.find({ type: 'Text', text: 'Krux odpoczywać przy ogniu' })).toBeDefined()
  // W spoczynku nikt nie gada: nad orkiem nie ma ramki dymka.
  expect(await ui.find({ type: 'Text', in: 'forge', text: /[╭╰]/u })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /uderzeń/ })).toBeUndefined()
  expect(counts).toEqual({ strikes: 2, sessionStrikes: 3 })
  expect(await ui.find({ key: 'forge' })).toBeDefined()
  await ui.advance(2100)
  const before = (await ui.findAll({ type: 'Text', in: 'forge' })).map(element => JSON.stringify(element.children)).join('')
  await ui.advance(600)
  const after = (await ui.findAll({ type: 'Text', in: 'forge' })).map(element => JSON.stringify(element.children)).join('')
  expect(after).toBe(before)
})

test('with kowal off, the band leaves when Claude stops working', async ($, on) => {
  engine(on, new Map<string, unknown>([['modes', { persona: true, animacje: true, kowal: false }]]))
  await start($)
  const idle = await $.ui.mount({ ...BAND, surface: 'terminal', props: { ...BAND.props, isWorking: false } })
  expect(await idle.find({ key: 'forge' })).toBeUndefined()
  await idle.unmount()
  const working = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await working.find({ key: 'forge' })).toBeDefined()
})

const PANE = {
  plugin: 'krux-mod',
  component: 'Pane',
  requestId: 'krux',
  viewport: { columns: 120, rows: 40 },
  props: { title: 'Kuźnia Kruxa', isFocused: true, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 30 }, view: {} },
} as const

test('the pane toggles a mode by hotkey button, saves it and tells the model only about the persona', async ($, on) => {
  const saved = new Map<string, unknown>()
  const toasts: string[] = []
  engine(on, saved, { toasts })
  await start($)
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect(await ui.find({ type: 'Text', text: 'Niuch ' })).toBeDefined()
    await ui.unmount()
  }
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'toggle-kowal' })
  expect(saved.get('mode.kowal')).toBe(false)
  expect(toasts).toEqual(['Kowal schodzi znad promptu, gdy Claude kończy robotę.'])
  expect((await $.prompt.submit({ text: 'dalej', wait: false, origin: ORIGIN })).context).toBeUndefined()
  await ui.press({ key: 'toggle-persona' })
  expect((await $.prompt.submit({ text: 'dalej', wait: false, origin: ORIGIN })).context).toEqual(['Tryb Krux wyłączony: odpowiadaj neutralnie, bez głosu orka.'])
  expect((await $.prompt.submit({ text: 'dalej', wait: false, origin: ORIGIN })).context).toBeUndefined()
})

test('the next prompt never carries a persona note that is no longer true', async ($, on) => {
  engine(on, new Map())
  await start($)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  // Off z panelu, zaraz potem on komendą: komenda mówi modelowi sama, a tamto „wyłączony” przepada.
  await ui.press({ key: 'toggle-persona' })
  expect((await command($, 'on')).context).toEqual(['Tryb Krux włączony: od tej tury mów głosem Kruxa z promptu systemowego.'])
  expect((await $.prompt.submit({ text: 'dalej', wait: false, origin: ORIGIN })).context).toBeUndefined()
  // Off i on w samym panelu: dla modelu nic się nie zmieniło.
  await ui.press({ key: 'toggle-persona' })
  await ui.press({ key: 'toggle-persona' })
  expect((await $.prompt.submit({ text: 'dalej', wait: false, origin: ORIGIN })).context).toBeUndefined()
})

test('all mode buttons sit in equal cells that wrap to the pane width', async ($, on) => {
  engine(on, new Map())
  await start($)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  const widths = []
  for (const mode of MODES) {
    expect(await ui.find({ key: `toggle-${mode}` })).toBeDefined()
    widths.push((await ui.find({ type: 'Box', key: `cell-${mode}` }))?.props.width)
  }
  expect(new Set(widths).size).toBe(1)
  expect(await ui.find({ type: 'Text', text: `1–${MODES.length} przełączają · Esc zamyka · /krux kopalnia` })).toBeDefined()
  expect(widths[0]).toBeGreaterThan(0)
  // Komórki niesie Box bez klucza: widać go po dziecku, a zawija je do szerokości panelu.
  type Drawn = { props?: Record<string, unknown>; children?: unknown[] }
  const wrap = (function holder(node: Drawn): Drawn | undefined {
    const kids = node.children ?? []
    if (kids.some(child => typeof child === 'object' && child !== null && (child as Drawn).props?.key === 'cell-persona')) return node
    for (const child of kids) {
      if (typeof child !== 'object' || child === null) continue
      const found = holder(child as Drawn)
      if (found !== undefined) return found
    }
    return undefined
  })((await ui.drawn()) as unknown as Drawn)
  expect(wrap?.props?.flexWrap).toBe('wrap')
})

test('the pane introduces each mate with his own call, also in a narrow one, and a low one keeps to the trade', async ($, on) => {
  engine(on, new Map())
  await start($)
  const calls = async (bodyColumns: number, bodyRows: number) => {
    const ui = await $.ui.mount({ ...PANE, surface: 'terminal', props: { ...PANE.props, bodyColumns, scroll: { offset: 0, bodyRows } } })
    expect(await ui.find({ type: 'Text', text: /^ocena: review, ryzyko/ })).toBeDefined()
    const found = await Promise.all(MATES.map(mate => ui.find({ type: 'Text', text: MATE_VOICE[mate].motto })))
    await ui.unmount()
    return found.filter(element => element !== undefined).length
  }
  expect([await calls(76, 18), await calls(76, 13), await calls(43, 38), await calls(43, 23)]).toEqual([MATES.length, MATES.length, MATES.length, 0])
})

test('a low pane gives its rows to the modes and the horde first, then to the smith', async ($, on) => {
  const asked: (number | undefined)[] = []
  engine(on, new Map(), { onOpen: request => asked.push(request.rows) })
  await start($)
  await command($, '')
  expect(asked).toEqual([21])
  const smith = async (bodyRows: number) => {
    const ui = await $.ui.mount({ ...PANE, surface: 'terminal', props: { ...PANE.props, scroll: { offset: 0, bodyRows } } })
    for (const mode of MODES) expect(await ui.find({ key: `toggle-${mode}` })).toBeDefined()
    const height = (await ui.find({ type: 'Client' }))?.props.height
    await ui.unmount()
    return height
  }
  expect([await smith(21), await smith(16), await smith(9)]).toEqual([6, 3, undefined])
})

const STROLL = {
  plugin: 'krux-mod',
  component: 'BesidePrompt',
  requestId: 'site:beside-prompt',
  viewport: { columns: 100, rows: 34, isFullscreen: true },
  props: { maxColumns: 30, floatRows: 8, floatColumns: 40, isWorking: false, view: {} },
} as const
const RESTING = { ...BAND, viewport: { ...BAND.viewport, isFullscreen: true }, props: { ...BAND.props, isWorking: false } } as const

test('on a stroll Krux leaves the forge: one orc floats over the talk, the band keeps its height without him', async ($, on) => {
  engine(on, new Map())
  await start($)
  const floats = async (surface: 'terminal' | 'desktop', site: Partial<Omit<typeof STROLL, 'viewport' | 'props'>> & { viewport?: { columns: number; rows: number; isFullscreen?: boolean }; props?: unknown } = {}) => {
    const ui = await $.ui.mount({ ...STROLL, ...site, surface } as never)
    const found = await ui.find({ key: 'spacer' })
    await ui.unmount()
    return found?.props
  }
  const band = async (isFullscreen: boolean, isWorking = false) => {
    const ui = await $.ui.mount({ ...RESTING, viewport: { ...BAND.viewport, isFullscreen }, props: { ...BAND.props, isWorking }, surface: 'terminal' })
    const forge = (await ui.find({ key: 'forge' }))!.props
    const caption = (await ui.findAll({ type: 'Text' })).map(text => String(text.children)).find(text => text.startsWith('Krux '))
    await ui.unmount()
    return { size: [forge.width, forge.height], orcs: (forge.props as ForgeProps).orcs.map(orc => orc.key), caption }
  }
  // Domyślnie Krux siedzi w kuźni.
  const home = await band(true)
  expect([await floats('terminal'), home.orcs]).toEqual([undefined, ['krux']])
  await command($, 'spacer on')
  expect(await floats('terminal')).toMatchObject({ width: 40, height: 8, props: { blocks: false, fine: false } })
  expect(await floats('desktop')).toMatchObject({ props: { blocks: true, fine: true } })
  // Kuźnia stoi bez niego w tym samym rozmiarze, więc pole wpisywania nie skacze.
  expect(await band(true)).toEqual({ size: home.size, orcs: [], caption: expect.stringMatching(/spacer|nogi|powietrze/u) })
  // Główny ekran terminala nie ma pływającego płótna: tam Krux zostaje przy kowadle.
  expect(await floats('terminal', { viewport: { columns: 100, rows: 34, isFullscreen: false } })).toBeUndefined()
  expect(await band(false)).toEqual(home)
  // Przy robocie wraca do kuźni, bo tylko tam widać, co robi, a nad rozmową nic nie wisi.
  expect(await floats('terminal', { props: { ...STROLL.props, isWorking: true } })).toBeUndefined()
  expect(await band(true, true)).toMatchObject({ size: home.size, orcs: ['krux'] })
  // Kowal schowany w spoczynku nie zabiera spaceru.
  await command($, 'kowal off')
  expect(await floats('terminal')).toBeDefined()
  await command($, 'animacje off')
  expect(await floats('terminal')).toBeUndefined()
})

test('while a background mate still works, Krux waits for him in the forge, takes the scroll and only then goes for a stroll', async ($, on) => {
  const clock = engine(on, new Map(), { agents: [{ id: 'a1', status: 'running' }] })
  await start($)
  await command($, 'spacer on')
  const seen = async () => {
    const talk = await $.ui.mount({ ...STROLL, surface: 'terminal' })
    const floats = (await talk.find({ key: 'spacer' })) !== undefined
    await talk.unmount()
    const band = await $.ui.mount({ ...RESTING, surface: 'terminal' })
    const props = (await band.find({ key: 'forge' }))?.props.props as { orcs: { key: string; scene: string }[] } | undefined
    await band.unmount()
    return { floats, orcs: props?.orcs.map(orc => orc.scene) ?? [] }
  }
  expect(await seen()).toEqual({ floats: true, orcs: [] })
  await $.agent.spawn(spawnOf({ prompt: 'Niuch, zwiad.', description: 'Niuch: zwiad', run_in_background: true }))
  expect(await seen()).toMatchObject({ floats: false, orcs: ['lounge', expect.any(String)] })
  await $.turn.complete({ answer: 'jest', durationMs: 10, isAborted: false, turnId: 'sub', reason: 'answer', agentId: 'a1' })
  expect(await seen()).toEqual({ floats: false, orcs: ['watch'] })
  await clock.advance(EVENT_HOLD_MS)
  expect(await seen()).toEqual({ floats: true, orcs: [] })
})

// Kuźnia i rozmowa to dwa osobne płótna z osobnymi zegarami, a wyjście z kuźni trwa raz sekundę, raz
// dwadzieścia. Zegar rozmowy biegnie tu przodem, więc sam nikogo nie wypuści.
test('one Krux at a time: he shows up on the talk only after the forge has let him go', async ($, on) => {
  const clock = engine(on, new Map())
  await start($)
  await command($, 'spacer on')
  for (const surface of ['terminal', 'desktop'] as const) {
    const band = await $.ui.mount({ ...RESTING, requestId: `band-${surface}`, props: { ...BAND.props, isWorking: true }, surface })
    const talk = await $.ui.mount({ ...STROLL, requestId: `talk-${surface}`, surface })
    await talk.resize({ columns: 40, rows: 8 })
    const isOut = async () => (await talk.findAll({ type: 'Box', in: 'spacer' })).some(box => box.props.position === 'absolute')
    const waits = async () => ((await talk.find({ key: 'spacer' }))!.props.props as { waits: boolean }).waits
    await band.redraw({ ...BAND.props, isWorking: false })
    let steps = 0
    for (; steps < 300 && (await waits()); steps += 1) {
      await talk.advance(FRAME_MS * (WAY_FRAMES + 4))
      expect([surface, steps, await isOut()]).toEqual([surface, steps, false])
      if (surface === 'terminal') await band.advance(FRAME_MS)
      await clock.advance(FRAME_MS)
    }
    expect([surface, steps > 15, steps < 300]).toEqual([surface, true, true])
    // Droga liczy się od drzwi kuźni, nie od końca tury.
    await talk.advance(FRAME_MS * (WAY_FRAMES - 8))
    expect([surface, await isOut()]).toEqual([surface, false])
    await talk.advance(FRAME_MS * 12)
    expect([surface, await isOut()]).toEqual([surface, true])
    // Pas zwinięty albo tak wąski, że zostaje z niego sam tekst, nie trzyma nikogo, choćby Krux stał
    // przed chwilą przy robocie.
    for (const gone of [{ isCollapsed: true }, { bodyColumns: 12 }]) {
      await band.redraw({ ...BAND.props, isWorking: true })
      if (surface === 'terminal') await band.advance(FRAME_MS)
      await clock.advance(FRAME_MS)
      await talk.redraw()
      await talk.advance(FRAME_MS * (WAY_FRAMES + 4))
      expect([surface, gone, await isOut()]).toEqual([surface, gone, false])
      await band.redraw({ ...BAND.props, isWorking: false, ...gone })
      await clock.advance(1)
      await talk.advance(FRAME_MS * (WAY_FRAMES + 4))
      expect([surface, gone, await isOut()]).toEqual([surface, gone, true])
    }
    await band.unmount()
    await talk.unmount()
  }
})

// Płótno Desktopu pamięta stan poza ekranem, więc bez nowego początku Krux kończyłby w kuźni dawne wyjście.
test('a survey or a cramped window in the middle of his way out of the forge brings no second Krux on the desktop', async ($, on) => {
  const clock = engine(on, new Map())
  await start($)
  await command($, 'spacer on')
  const rest = { ...BAND.props, isWorking: false }
  for (const [id, gone] of [['survey', { hasSurvey: true }], ['cramped', { bodyColumns: 12 }]] as const) {
    const band = await $.ui.mount({ ...RESTING, requestId: `band-${id}`, props: { ...BAND.props, isWorking: true }, surface: 'desktop' })
    const talk = await $.ui.mount({ ...STROLL, requestId: `talk-${id}`, surface: 'desktop' })
    await talk.resize({ columns: 40, rows: 8 })
    const isIn = async () => String((await band.find({ type: 'Svg' }))?.props.source).includes(PALETTE.g!)
    const isOut = async () => (await talk.findAll({ type: 'Box', in: 'spacer' })).some(box => box.props.position === 'absolute')
    await clock.advance(FRAME_MS * 4)
    await band.redraw(rest)
    await clock.advance(FRAME_MS * 4)
    expect([id, await isIn(), await isOut()]).toEqual([id, true, false])
    await band.redraw({ ...rest, ...gone })
    await clock.advance(1)
    await talk.advance(FRAME_MS * (WAY_FRAMES + 4))
    expect([id, await isOut()]).toEqual([id, true])
    await band.redraw(rest)
    // Tylko do pierwszego obchodu: kumpel, który wtedy wejdzie, ma tę samą skórę.
    for (let i = 0; i < 40; i += 1) {
      expect([id, i, await isIn()]).toEqual([id, i, false])
      await clock.advance(FRAME_MS)
    }
    expect([id, await isOut()]).toEqual([id, true])
    await band.unmount()
    await talk.unmount()
  }
})

// O pas pyta każda powierzchnia, która pokazuje rozmowę, i każda pod tym samym id. Własne płótno ma tylko Desktop.
test('the same talk open on a phone, in an editor or in a terminal does not stop the forge on the desktop', async ($, on) => {
  const clock = engine(on, new Map())
  await start($)
  const desk = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await $.turn.start({ text: 'czytaj', turnId: 't1' })
  await $.tool.call({ tool: 'Read', file_path: '/repo/src/app.ts' })
  for (const other of [{ surface: 'mobile' }, { surface: 'vscode' }, { surface: 'terminal', props: { ...BAND.props, isCollapsed: true } }] as const) {
    await $.ui.mount({ ...BAND, ...other })
    const frames = new Set<string>()
    for (let i = 0; i < 12; i += 1) {
      await clock.advance(FRAME_MS)
      frames.add(String((await desk.find({ type: 'Svg' }))!.props.source))
    }
    expect([other.surface, frames.size > 4]).toEqual([other.surface, true])
  }
})

test('the strolling orc climbs out, hops when clicked and hides after the third poke', async ($, on) => {
  engine(on, new Map())
  await start($)
  await command($, 'spacer on')
  const ui = await $.ui.mount({ ...STROLL, surface: 'terminal' })
  await ui.resize({ columns: 40, rows: 8 })
  const seen = async () => (await ui.findAll({ type: 'Text', in: 'spacer' })).length > 0
  await ui.advance(FRAME_MS * (WAY_FRAMES + 14))
  expect(await seen()).toBe(true)
  const poke = async () => {
    const orc = (await ui.findAll({ type: 'Box', in: 'spacer' })).find(box => box.props.position === 'absolute')!
    await ui.pointer({ type: 'down', x: Number(orc.props.left) + 2, y: Number(orc.props.top) + 1, button: 'left' })
    await ui.advance(FRAME_MS * 8)
  }
  for (let i = 0; i < 3; i += 1) await poke()
  expect(await seen()).toBe(false)
})

test('in a window nobody looks at Krux still comes out of the forge, then stands until somebody looks', async ($, on) => {
  engine(on, new Map())
  await start($)
  await command($, 'spacer on')
  const ui = await $.ui.mount({ ...STROLL, surface: 'terminal' })
  await ui.resize({ columns: 40, rows: 8 })
  await ui.setWindowFocused(false)
  const orc = async () => (await ui.findAll({ type: 'Box', in: 'spacer' })).find(box => box.props.position === 'absolute')?.props
  await ui.advance(FRAME_MS * (WAY_FRAMES + 14))
  const place = await orc()
  expect(place).toBeDefined()
  await ui.advance(FRAME_MS * 150)
  expect(await orc()).toEqual(place)
  await ui.setWindowFocused(true)
  const places = new Set<unknown>()
  for (let i = 0; i < 30; i += 1) {
    await ui.advance(FRAME_MS * 5)
    places.add((await orc())?.left)
  }
  expect(places.size).toBeGreaterThan(1)
})

test('after each turn the stroll starts somewhere else', async ($, on) => {
  engine(on, new Map())
  await start($)
  await command($, 'spacer on')
  const starts = new Set<number>()
  for (let turn = 1; turn <= 6; turn += 1) {
    await $.turn.start({ text: 'pisz', turnId: `t${turn}` })
    const ui = await $.ui.mount({ ...STROLL, surface: 'terminal' })
    await ui.resize({ columns: 40, rows: 8 })
    await ui.advance(FRAME_MS * (WAY_FRAMES + 4))
    const orc = (await ui.findAll({ type: 'Box', in: 'spacer' })).find(box => box.props.position === 'absolute')!
    starts.add(Number(orc.props.left))
    await ui.unmount()
  }
  expect(starts.size).toBeGreaterThan(2)
})

test('on Desktop the strolling orc is drawn in fractions of a cell, as plain coloured boxes', async ($, on) => {
  engine(on, new Map())
  await start($)
  await command($, 'spacer on')
  const ui = await $.ui.mount({ ...STROLL, props: { ...STROLL.props, floatRows: 14, floatColumns: 90 }, surface: 'desktop' })
  await ui.resize({ columns: 90, rows: 14 })
  await ui.advance(FRAME_MS * (WAY_FRAMES + 14))
  const pixels = (await ui.findAll({ type: 'Box', in: 'spacer' })).filter(box => box.props.backgroundColor !== undefined)
  expect(pixels.length).toBeGreaterThan(5)
  // Drobny piksel to pół kolumny i ćwierć wiersza.
  expect(pixels.some(box => box.props.height === 0.25)).toBe(true)
  expect(pixels.some(box => box.props.width === 0.5)).toBe(true)
  expect(await ui.findAll({ type: 'Text', in: 'spacer' })).toEqual([])
})

test('with reduced motion there is no stroll: Krux stays in the forge', async ($, on) => {
  engine(on, new Map(), { settings: { prefersReducedMotion: true } })
  await start($)
  await command($, 'spacer on')
  const talk = await $.ui.mount({ ...STROLL, surface: 'terminal' })
  expect(await talk.find({ key: 'spacer' })).toBeUndefined()
  await talk.unmount()
  const band = await $.ui.mount({ ...RESTING, surface: 'terminal' })
  expect(((await band.find({ key: 'forge' }))!.props.props as ForgeProps).orcs.map(orc => orc.key)).toEqual(['krux'])
})

test('when only the system asks for less motion, Krux goes back to the forge and strolls again once it stops', async ($, on) => {
  const clock = engine(on, new Map())
  await start($)
  await command($, 'spacer on')
  const talk = await $.ui.mount({ ...STROLL, surface: 'terminal' })
  await talk.resize({ columns: 40, rows: 8 })
  // Podpis pasa mówi, czy Krux jest w kuźni, czy na spacerze.
  const isHome = async (surface: 'terminal' | 'desktop') => {
    const ui = await $.ui.mount({ ...RESTING, surface })
    const caption = (await ui.findAll({ type: 'Text' })).map(text => String(text.children)).find(text => text.startsWith('Krux '))!
    await ui.unmount()
    return !/spacer|nogi|powietrze/u.test(caption)
  }
  expect(await isHome('terminal')).toBe(false)
  await talk.advance(FRAME_MS * (WAY_FRAMES + 14))
  const isOut = async () => (await talk.findAll({ type: 'Text', in: 'spacer' })).length > 0
  expect(await isOut()).toBe(true)
  await talk.setMotionReduced(true)
  await talk.advance(FRAME_MS * 12)
  expect(await isHome('terminal')).toBe(true)
  // Druga powierzchnia tej samej sesji ma własny system.
  expect(await isHome('desktop')).toBe(false)
  expect(await isOut()).toBe(false)
  // Bez spaceru nikt nie odwoła meldunku, więc pas go nie słucha: o ruch pyta sama kuźnia.
  const bandIsStill = async () => {
    const ui = await $.ui.mount({ ...RESTING, surface: 'terminal' })
    const props = (await ui.find({ key: 'forge' }))?.props.props as { still: boolean }
    await ui.unmount()
    return props.still
  }
  expect(await bandIsStill()).toBe(true)
  await command($, 'spacer off')
  expect(await bandIsStill()).toBe(false)
  await command($, 'spacer on')
  await talk.setMotionReduced(false)
  expect(await isHome('terminal')).toBe(false)
  await clock.advance(1)
  await talk.advance(FRAME_MS * (WAY_FRAMES + 14))
  expect(await isOut()).toBe(true)
  // Krux zniknął z rozmowy w pół kroku, a kuźnia trzyma go jeszcze, gdy ruch znów wolno: nie mignie w
  // starym miejscu i nie staje tam skokiem, tylko idzie od nowa.
  await talk.setMotionReduced(true)
  await talk.advance(FRAME_MS)
  expect(await isHome('terminal')).toBe(true)
  await talk.setMotionReduced(false)
  expect(await isOut()).toBe(false)
  await talk.advance(FRAME_MS * (WAY_FRAMES + 14))
  expect(await isHome('terminal')).toBe(false)
  await clock.advance(1)
  await talk.advance(FRAME_MS)
  expect(await isOut()).toBe(false)
  await talk.advance(FRAME_MS * (WAY_FRAMES + 14))
  expect(await isOut()).toBe(true)
})

test('reduced motion keeps the smith still', async ($, on) => {
  engine(on, new Map(), { settings: { prefersReducedMotion: true } })
  await start($)
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await ui.find({ key: 'forge' })).toBeDefined()
  const before = (await ui.findAll({ type: 'Text', in: 'forge' })).map(element => JSON.stringify(element.children)).join('')
  await ui.advance(600)
  const after = (await ui.findAll({ type: 'Text', in: 'forge' })).map(element => JSON.stringify(element.children)).join('')
  expect(after).toBe(before)
})

test('a live Krux plugin beside the mod gets a warning toast', async ($, on) => {
  const toasts: string[] = []
  engine(on, new Map(), { toasts, plugins: ['krux'] })
  await start($)
  expect(toasts.length).toBe(1)
  expect(toasts[0]).toContain('claude plugin disable krux@krux-marketplace')
})

test('no warning without the plugin', async ($, on) => {
  const toasts: string[] = []
  engine(on, new Map(), { toasts, plugins: ['superpowers'] })
  await start($)
  expect(toasts).toEqual([])
})

test('session start registers the /krux command under its own name', async ($, on) => {
  const commands: CommandSpec[] = []
  engine(on, new Map(), { commands })
  await start($)
  expect(commands.map(command => command.name)).toEqual(['krux'])
})

const REPLY = { plugin: 'krux-mod', component: 'AssistantMessage', requestId: 'm1' } as const

// Propsy Boxów nad tekstem, od korzenia drzewa; `null`, gdy tekstu w nim nie ma.
function boxesOver(node: unknown, text: string): Record<string, unknown>[] | null {
  if (typeof node === 'string') return node === text ? [] : null
  const { props = {}, children = [] } = (node ?? {}) as { props?: Record<string, unknown>; children?: readonly unknown[] }
  for (const child of children) {
    const over = boxesOver(child, text)
    if (over !== null) return [props, ...over]
  }
  return null
}

test('a reply opens under the Krux nameplate, only on its first block', async ($, on) => {
  engine(on, new Map())
  await start($)
  const first = await $.ui.mount({ ...REPLY, surface: 'terminal', props: { text: 'Build pad.', isFirstOfReply: true } })
  expect(await first.find({ type: 'Text', text: '⚒ Krux' })).toBeDefined()
  await first.unmount()
  const rest = await $.ui.mount({ ...REPLY, surface: 'terminal', props: { text: 'Dalej.', isFirstOfReply: false } })
  expect(await rest.find({ type: 'Text', text: '⚒ Krux' })).toBeUndefined()
})

test('the person’s own prompt carries Morra, a task notification does not', async ($, on) => {
  engine(on, new Map())
  await start($)
  const own = await $.ui.mount({
    plugin: 'krux-mod',
    surface: 'terminal',
    component: 'UserMessage',
    requestId: 'u1',
    props: { text: 'siema', origin: { kind: 'composer' }, isExpanded: false },
  })
  expect(await own.find({ type: 'Text', text: 'Morra' })).toBeDefined()
  const morra = await own.find({ type: 'Text', text: 'Morra' })
  expect(morra?.props.dimColor).toBeUndefined()
  expect(morra?.props.color).toBeDefined()
  const task = await $.ui.mount({
    plugin: 'krux-mod',
    surface: 'terminal',
    component: 'UserMessage',
    requestId: 'u2',
    props: { text: 'done', origin: { kind: 'task-notification' }, isExpanded: false },
  })
  expect(await task.find({ type: 'Text', text: 'Morra' })).toBeUndefined()
})

test('a nameplate lies on the engine’s blank row, scrolls away with its message and is drawn last', async ($, on) => {
  engine(on, new Map())
  await start($)
  const reply = await $.ui.mount({ ...REPLY, surface: 'terminal', props: { text: 'Build pad.', isFirstOfReply: true } })
  const plate = (await reply.find({ key: 'nameplate' }))?.props
  expect(plate).toMatchObject({ height: 1 })
  // `absolute` trzymało tabliczkę na górze ekranu, na tekście odpowiedzi wyższej niż ekran.
  expect(plate?.position).toBeUndefined()
  // Po kresce, bo jej pusty wiersz zamalowałby tabliczkę narysowaną wcześniej.
  const keys = (await reply.findAll({ type: 'Box' })).map(box => box.key)
  expect(keys.indexOf('rule')).toBeGreaterThan(-1)
  expect(keys.indexOf('nameplate')).toBeGreaterThan(keys.indexOf('rule'))
  const own = await $.ui.mount({
    plugin: 'krux-mod',
    surface: 'terminal',
    component: 'UserMessage',
    requestId: 'u1',
    props: { text: 'siema', origin: { kind: 'composer' }, isExpanded: false },
  })
  expect((await own.find({ key: 'nameplate' }))?.props).toMatchObject({ height: 1, marginBottom: -1 })
})

// Widok ctrl+o nie ma pustego wiersza nad odpowiedzią. Kreska na niego liczyła i zasłaniała pierwszy wiersz
// tekstu, więc odpowiedź na jeden wiersz znikała cała.
test('a reply stays where the engine puts it, and the edge beside it is measured, not guessed', async ($, on) => {
  engine(on, new Map())
  await start($)
  for (const mode of ['czat off', 'czat on']) {
    await command($, mode)
    for (const isFirstOfReply of [true, false]) {
      const ui = await $.ui.mount({ ...REPLY, requestId: `${mode} ${isFirstOfReply}`, surface: 'terminal', viewport: { columns: 144, rows: 40 }, props: { text: 'Build pad.', isFirstOfReply } } as never)
      const tree = await ui.drawn()
      await ui.unmount()
      const head = mode === 'czat on' && isFirstOfReply ? 8 : 0
      const moved = (text: string) => boxesOver(tree, text)?.filter(({ marginTop, marginBottom, width, height }) => [marginTop, marginBottom, width, height].some(size => size !== undefined))
      expect(moved('Build pad.')).toEqual([])
      // Miarka to osobna odpowiedź na jeden znak: stoi nad kreską i ma jej kolumnę, więc kreska ją zasłania.
      expect(moved('▎')).toMatchObject([{ marginBottom: -2, marginLeft: head }])
      // Silnik rozciąga każdy swój rysunek na całą szerokość: miarka spychała odpowiedź poza ekran. Miejsca ma więc
      // ustąpić szyna, a sama zająć tyle, ile oddaje marginesem, czyli nic.
      const [, rail] = boxesOver(tree, '▎') ?? []
      const [, reply] = boxesOver(tree, 'Build pad.') ?? []
      expect(Number(rail?.flexShrink)).toBeGreaterThan(100 * Number(reply?.flexShrink))
      expect(Number(rail?.marginRight)).toBe(-Number(rail?.paddingRight))
      expect(reply?.marginLeft).toBe(head + 1)
    }
  }
})

test('chat mode puts Krux on the left and Morra on the right, draws nothing a copy would take, and is off by default', async ($, on) => {
  engine(on, new Map())
  await start($)
  const draw = async (component: 'AssistantMessage' | 'UserMessage', requestId: string, columns: number, text = 'Build pad.\nDalej.', isFirstOfReply = true) => {
    const props = component === 'AssistantMessage' ? { text, isFirstOfReply } : { text, origin: { kind: 'composer' }, isExpanded: false }
    const ui = await $.ui.mount({ plugin: 'krux-mod', component, requestId, surface: 'terminal', viewport: { columns, rows: 40 }, props } as never)
    const boxes = await ui.findAll({ type: 'Box' })
    const tree = await ui.drawn()
    const found = {
      block: (await ui.find({ key: component === 'AssistantMessage' ? 'reply' : 'bubble' }))?.props,
      headRows: boxes.filter(box => String(box.key).startsWith('krux-')).length,
      hasPlate: boxes.some(box => box.key === 'nameplate'),
      // Ramka dookoła trafiałaby do schowka; kreskę z lewej silnik pomija.
      borders: boxes.filter(box => box.props.borderStyle !== undefined).map(box => [box.props.borderStyle, box.props.borderColor]),
      // Silnik odrzuca `width` nad własną treścią.
      isSized: boxesOver(tree, text)?.some(props => props.width !== undefined),
    }
    await ui.unmount()
    return found
  }
  const edge = [['quote', SPEAKER_COLOR.Krux]]
  expect(await draw('AssistantMessage', 'off', 144)).toMatchObject({ block: { marginRight: 0, marginLeft: 0 }, headRows: 0, hasPlate: true, borders: edge, isSized: false })
  await command($, 'czat on')
  expect(await draw('AssistantMessage', 'a1', 144)).toMatchObject({ block: { marginRight: 24, marginLeft: 0 }, headRows: 2, hasPlate: false, borders: edge, isSized: false })
  // Dalszy blok: bez głowy, ale równo z pierwszym.
  expect(await draw('AssistantMessage', 'a2', 144, 'Dalej.', false)).toMatchObject({ block: { marginRight: 24, marginLeft: 8 }, headRows: 0, hasPlate: false, borders: edge })
  // Jeden wiersz tekstu ma obok siebie jeden wiersz głowy; długi akapit zawija się i ma całą.
  expect((await draw('AssistantMessage', 'a3', 144, 'Build pad.')).headRows).toBe(1)
  expect((await draw('AssistantMessage', 'a4', 144, 'Build pad. '.repeat(20))).headRows).toBe(2)
  expect(await draw('AssistantMessage', 'a5', 80)).toMatchObject({ block: { marginRight: 13, marginLeft: 0 }, headRows: 0, isSized: false })
  expect(await draw('UserMessage', 'u1', 80)).toMatchObject({ block: { alignSelf: 'flex-end', marginLeft: 13 }, hasPlate: false, borders: [], isSized: false })
})

test('the reply edge takes the colour of the event: red after a failed run, green after a green one, and old blocks keep theirs', async ($, on) => {
  const extras: Extras = { toolError: '1 failed' }
  engine(on, new Map(), extras)
  await start($)
  const edgeOf = async (requestId: string) => {
    const ui = await $.ui.mount({ ...REPLY, requestId, surface: 'terminal', props: { text: 'Build pad.', isFirstOfReply: false } })
    const edges = (await ui.findAll({ type: 'Box' })).filter(box => box.props.borderStyle === 'quote').map(box => box.props.borderColor)
    await ui.unmount()
    return edges
  }
  // Historia sprzed pierwszej żywej tury zostaje w kolorze Kruxa, choćby humor był już zły.
  expect(await edgeOf('old')).toEqual([SPEAKER_COLOR.Krux])
  await $.turn.start({ text: 'testuj', turnId: 't1' })
  expect(await edgeOf('calm')).toEqual([SPEAKER_COLOR.Krux])
  // Zielone od razu, bez padłych przed nimi: kreska i tak jest zielona.
  delete extras.toolError
  await $.tool.call({ tool: 'Bash', command: 'npm test' })
  expect(await edgeOf('first-green')).toEqual([OK_COLOR])
  extras.toolError = '1 failed'
  await $.tool.call({ tool: 'Bash', command: 'npm test' })
  expect(await edgeOf('red')).toEqual([ALARM_COLOR])
  delete extras.toolError
  await $.tool.call({ tool: 'Bash', command: 'npm test' })
  expect(await edgeOf('green')).toEqual([OK_COLOR])
  // Odmowa zgody to nie czerwone testy: komenda w ogóle nie ruszyła.
  extras.toolReply = { result: null, isError: true, text: 'Permission to use Bash with command npm test has been denied.' }
  await $.tool.call({ tool: 'Bash', command: 'npm test' })
  expect(await edgeOf('refused')).toEqual([OK_COLOR])
  // `| tail` zjada kod testów, więc nikt nie wie, jak się skończyły: kreska wraca do koloru Kruxa.
  extras.toolReply = { result: { exitCode: 0 }, text: ' 5 pass\n 0 fail' }
  await $.tool.call({ tool: 'Bash', command: 'npm test | tail -2' })
  expect(await edgeOf('cut')).toEqual([SPEAKER_COLOR.Krux])
  // Przerysowany dawny blok nie zmienia koloru razem z humorem.
  expect([await edgeOf('red'), await edgeOf('calm'), await edgeOf('old')]).toEqual([[ALARM_COLOR], [SPEAKER_COLOR.Krux], [SPEAKER_COLOR.Krux]])
})

test('the hearth in the /krux pane feels the work: embers at rest, a blaze in a turn, smoke when Krux is grumpy', async ($, on) => {
  const extras: { toolError?: string } = {}
  engine(on, new Map(), extras)
  await start($)
  const heatOf = async () => {
    const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
    const heat = ((await ui.find({ type: 'Client' }))!.props.props as { heat?: string }).heat
    await ui.unmount()
    return heat
  }
  expect(await heatOf()).toBe('ember')
  await $.turn.start({ text: 'kuj', turnId: 't1' })
  expect(await heatOf()).toBe('blaze')
  extras.toolError = '1 failed'
  await $.tool.call({ tool: 'Bash', command: 'npm test' })
  expect(await heatOf()).toBe('smoke')
})

test('every block of a reply stands by a left edge in Krux’s colour', async ($, on) => {
  engine(on, new Map())
  await start($)
  for (const isFirstOfReply of [true, false]) {
    const ui = await $.ui.mount({ ...REPLY, surface: 'terminal', props: { text: 'Build pad.', isFirstOfReply } })
    const edges = (await ui.findAll({ type: 'Box' })).filter(box => box.props.borderStyle === 'quote')
    expect(edges.map(box => box.props.borderColor)).toEqual([SPEAKER_COLOR.Krux])
    await ui.unmount()
  }
})

test('with the persona off, no nameplates and no edge', async ($, on) => {
  engine(on, new Map<string, unknown>([['modes', { persona: false, animacje: true, kowal: true }]]))
  await start($)
  const ui = await $.ui.mount({ ...REPLY, surface: 'terminal', props: { text: 'x', isFirstOfReply: true } })
  expect(await ui.find({ type: 'Text', text: '⚒ Krux' })).toBeUndefined()
  expect((await ui.findAll({ type: 'Box' })).some(box => box.props.borderStyle === 'quote')).toBe(false)
})

test('compaction of the main conversation asks for a plain summary, everyone else keeps their instructions', async ($, on) => {
  const seen: (string | undefined)[] = []
  engine(on, new Map())
  on('session.compact', ($, e) => {
    seen.push(e.instructions)
    return { messages: [{ role: 'user' as const, text: 'streszczenie', toolUses: [] }] }
  })
  await start($)
  const compact = (input: Record<string, unknown>) => $.session.compact({ messages: [{ role: 'user', text: 'raz', toolUses: [] }], ...input } as unknown as Parameters<Engine['session']['compact']>[0])
  await compact({ trigger: 'manual', instructions: 'zostaw plan' })
  await compact({ trigger: 'precompute' })
  await compact({ trigger: 'auto', instructions: 'agent', agentId: 'a1' })
  await command($, 'off')
  await compact({ trigger: 'manual', instructions: 'neutralnie' })
  expect(seen).toEqual([`zostaw plan\n\n${COMPACT_NOTE}`, COMPACT_NOTE, 'agent', 'neutralnie'])
})

test('concurrent mode writes preserve different toggles across a session reload', async ($, on) => {
  const saved = new Map<string, unknown>()
  let writes = 0
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  engine(on, saved, { beforeStoreSet: async () => {
    writes += 1
    if (writes === 2) release()
    await gate
  } })
  on('classic.SessionStart', () => ({}))
  await start($)
  await Promise.all([command($, 'kowal off'), command($, 'animacje off')])
  await $.classic.SessionStart({ source: 'resume' })
  expect((await command($, 'status')).text).toBe('persona: on · animacje: off · kowal: off · spacer: off · tlo: off · dzwiek: on · czat: off')
})

test('a failed agent list stops the stage clock instead of asking forever', async ($, on) => {
  let calls = 0
  const clock = engine(on, new Map(), { beforeAgentList: async () => {
    calls += 1
    throw new Error('agent list unavailable')
  } })
  await start($)
  await $.agent.spawn(spawnOf({ prompt: 'Niuch: zwiad', description: 'Niuch węszy' }))
  await clock.advance(2_100)
  expect(calls).toBe(1)
  const stopped = calls
  await clock.advance(10_000)
  expect(calls).toBe(stopped)
})

test('gating hook failures pass the original session, prompt and compaction events onward', async ($, on) => {
  let failStore = false
  let failCompact = false
  let notices = 0
  let prompts = 0
  let compactions = 0
  const logs: string[] = []
  // Przełącznik czyta tryby ze stanu sesji, więc magazyn pada przy odczycie i przy zapisie.
  engine(on, new Map(), { logs, onPrompt: () => { prompts += 1 }, beforeStoreGet: () => {
    if (failStore) throw new Error('store unavailable')
  }, beforeStoreSet: async () => {
    if (failStore) throw new Error('store unavailable')
  } })
  on('state.get', ($, e, next) => {
    // Uszkodzony stan w poprawnej kopercie SDK, nie pomijany błąd hooka odczytu.
    if (failCompact && e.key === 'modes') return { value: { value: null, version: 0 } }
    return next(e)
  })
  on('classic.SessionStart', () => { notices += 1; return {} })
  on('session.compact', ($, e) => {
    expect(e.instructions).toBe('original instructions')
    compactions += 1
    return { messages: [{ role: 'user' as const, text: 'kept summary', toolUses: [] }] }
  })
  await start($)
  failStore = true
  for (const source of ['clear', 'resume', 'fork'] as const) await $.classic.SessionStart({ source })
  const entered = await $.prompt.submit({ text: 'wyłącz krux', context: ['prior'], wait: false, origin: ORIGIN })
  expect(entered).toMatchObject({ text: 'wyłącz krux', context: ['prior'] })
  failStore = false
  failCompact = true
  const result = await $.session.compact({ trigger: 'manual', instructions: 'original instructions', messages: [{ role: 'user', text: 'before summary', toolUses: [] }] })
  expect(result.messages?.[0]?.text).toBe('kept summary')
  expect([notices, prompts, compactions]).toEqual([3, 1, 1])
  // Awarię hooka zgłasza silnik (debug log albo transkrypt przy --plugin-dir); mod nie dubluje linii.
  expect(logs.filter(line => /classic.SessionStart|prompt.submit|session.compact/u.test(line))).toEqual([])
})

// Kontrakt silnika (mods-events „Handle a hook that fails”): hook bez .catch, który pada
// po `next`, zostawia jego wynik, a dalsza część łańcucha nie biegnie drugi raz.
test('a hook that fails after next keeps the engine result and runs the chain once', async ($, on) => {
  let failWrites = false
  let compactions = 0
  let spawns = 0
  let calls = 0
  engine(on, new Map(), { agents: [{ id: 'a1', status: 'running' }], onToolCall: () => { calls += 1 }, toolReply: { result: 'written' } })
  on('state.set', ($state, e, next) => (failWrites && e.plugin === 'krux-mod' ? { deny: 'state unavailable' } : next(e)) as never)
  on('session.compact', () => { compactions += 1; return { messages: [{ role: 'user' as const, text: 'kept summary', toolUses: [] }] } })
  await start($)
  failWrites = true
  const compacted = await $.session.compact({ trigger: 'manual', instructions: 'keep plan', messages: [{ role: 'user', text: 'before', toolUses: [] }] })
  expect(compacted.messages?.[0]?.text).toBe('kept summary')
  // Zaślepka silnika numeruje spawny: drugi bieg łańcucha dałby `a2`.
  const spawned = await $.agent.spawn(spawnOf({ prompt: 'Niuch, zwiad.', description: 'Niuch: zwiad' }))
  expect(spawned).toMatchObject({ agentId: 'a1' })
  spawns = 1
  const written = await $.tool.call({ tool: 'Write', file_path: '/work/a.ts', content: '' })
  expect(written.result).toBe('written')
  expect([compactions, spawns, calls]).toEqual([1, 1, 1])
})

test('the nameplate opens once per turn and survives redraw, also of older turns', async ($, on) => {
  engine(on, new Map())
  await start($)
  const plate = async (requestId: string) => {
    const ui = await $.ui.mount({ ...REPLY, requestId, surface: 'terminal', props: { text: 'Krux kuć.', isFirstOfReply: true } })
    const found = (await ui.find({ type: 'Text', text: '⚒ Krux' })) !== undefined
    await ui.unmount()
    return found
  }
  for (let turn = 0; turn < 40; turn += 1) {
    await $.turn.start({ text: 'kuj', turnId: `bounded-${turn}` })
    expect(await plate(`bounded-${turn}`)).toBe(true)
    if (turn === 0) {
      expect(await plate('second-block')).toBe(false)
      expect(await plate('bounded-0')).toBe(true)
    }
  }
  expect(await plate('bounded-39')).toBe(true)
  expect(await plate('bounded-38')).toBe(true)
  // Pamięć tabliczek ma limit (2000 bloków), więc 40 tur jej nie wyczerpuje.
  expect(await plate('bounded-0')).toBe(true)
  expect(await plate('new-block')).toBe(false)
})

// Tabliczka bloku z kropką: rysunek po `requestId`, potem odmontowanie.
async function plateOf($: Engine, requestId: string): Promise<boolean> {
  const ui = await $.ui.mount({ ...REPLY, requestId, surface: 'terminal', props: { text: 'Krux kuć.', isFirstOfReply: true } })
  const shown = (await ui.find({ type: 'Text', text: '⚒ Krux' })) !== undefined
  await ui.unmount()
  return shown
}

test('history drawn before the first live turn keeps its nameplates on redraw', async ($, on) => {
  engine(on, new Map())
  await start($)
  // Historia z `claude --resume`: tabliczka na każdej kropce.
  for (const id of ['h-1', 'h-2']) expect(await plateOf($, id)).toBe(true)
  await $.turn.start({ text: 'Napraw testy', turnId: 't1' })
  expect(await plateOf($, 'live-1')).toBe(true)
  // Resize w długiej turze przerysowuje historię: tabliczki zostają, blok po narzędziach jej nie dostaje.
  for (const id of ['h-1', 'h-2']) expect(await plateOf($, id)).toBe(true)
  expect(await plateOf($, 'live-2')).toBe(false)
})

test('a redrawn old block takes no nameplate from the turn', async ($, on) => {
  engine(on, new Map())
  await start($)
  await $.turn.start({ text: 'raz', turnId: 't1' })
  expect([await plateOf($, 'm1'), await plateOf($, 'm2')]).toEqual([true, false])
  // Resize między turn.start a pierwszym blokiem tury (model zaczął od narzędzia):
  // dawne bloki zostają, jakie były, a tabliczka tury czeka na jej blok.
  await $.turn.start({ text: 'dwa', turnId: 't2' })
  expect([await plateOf($, 'm1'), await plateOf($, 'm2')]).toEqual([true, false])
  expect(await plateOf($, 'now')).toBe(true)
})

test('after /resume the redrawn history wears a nameplate on every dot until the next live turn', async ($, on) => {
  on('classic.SessionStart', () => ({}))
  engine(on, new Map())
  await start($)
  await $.turn.start({ text: 'kuj', turnId: 't1' })
  expect(await plateOf($, 'live-1')).toBe(true)
  expect(await plateOf($, 'live-2')).toBe(false)
  // /resume w trakcie sesji: silnik rysuje historię wybranej rozmowy.
  await $.classic.SessionStart({ source: 'resume' })
  for (const id of ['r-1', 'r-2', 'r-3']) expect(await plateOf($, id)).toBe(true)
  await $.turn.start({ text: 'dalej', turnId: 't2' })
  expect(await plateOf($, 'r-2')).toBe(true)
  expect(await plateOf($, 'live-3')).toBe(true)
  expect(await plateOf($, 'live-4')).toBe(false)
})

test('a test moved to the background by the engine leaves the red run red, for Krux and for a mate', async ($, on) => {
  const extras: Extras = { agents: [{ id: 'a1', status: 'running' }], toolReply: { result: { exitCode: 1 }, isError: true, text: 'Exit code 1\n1 fail\n0 pass' } }
  let latestLore: KruxLore | undefined
  let latestCrew: KruxCrew | undefined
  let red: unknown
  engine(on, new Map(), extras)
  on('state.set', ($, e, next) => {
    if (e.plugin === 'krux-mod' && e.key === 'lore') latestLore = e.value as KruxLore
    if (e.plugin === 'krux-mod' && e.key === 'crew') latestCrew = e.value as KruxCrew
    if (e.plugin === 'krux-mod' && e.key === 'red') red = e.value
    return next(e)
  })
  await start($)
  await $.tool.call({ tool: 'Bash', command: 'npm test' })
  await $.agent.spawn(spawnOf({ prompt: 'Młot: testy', description: 'Młot' }))
  expect(red).toBe(true)
  extras.toolReply = { result: { backgroundTaskId: 'host-task', timedOutAfterMs: 1000, exitCode: 0 }, text: '5 pass\n0 fail' }
  for (const agentId of [undefined, 'a1']) {
    await $.tool.call({ tool: 'Bash', command: 'npm test', agentId } as never)
    expect([red, latestLore?.testFails]).toEqual([true, 1])
    expect(latestCrew?.cues.some(cue => cue.kind === 'test-pass')).toBe(false)
  }
  extras.toolReply = { result: { exitCode: 0 }, text: '5 pass\n0 fail' }
  await $.tool.call({ tool: 'Bash', command: 'npm test' })
  expect(red).toBe(false)
})

test('a run nobody knows the end of takes the old colour off and puts none on, for Krux and for a mate', async ($, on) => {
  const state = stateOf(on)
  const extras: Extras = { agents: [{ id: 'a1', status: 'running' }] }
  engine(on, new Map(), extras)
  await start($)
  await $.turn.start({ text: 'testy', turnId: 't1' })
  await $.agent.spawn(spawnOf({ prompt: 'Młot: testy', description: 'Młot' }))
  const seen = () => [state('red'), state('mood')?.faces.Krux, state('mood')?.faces.Młot]
  const failing = { result: { exitCode: 1 }, isError: true as const, text: 'Exit code 1\n1 fail\n0 pass' }
  const cut = { result: { exitCode: 0 }, text: ' 5 pass\n 0 fail' }
  const after = async (command: string, reply: Extras['toolReply'], agentId?: string) => {
    extras.toolReply = reply
    await $.tool.call(agentId === undefined ? { tool: 'Bash', command } : inLoop(agentId, { tool: 'Bash', command }))
    return seen()
  }
  expect(await after('npm test', failing)).toEqual([true, 'grumpy', 'grumpy'])
  expect(await after('npm test | tail -2', cut)).toEqual([false, 'calm', 'calm'])
  expect(await after('git commit -m x', cut)).toEqual([false, 'proud', 'calm'])
  expect(await after('npm test | tail -2', cut)).toEqual([false, 'calm', 'calm'])
  // Niepewne budowanie zdejmuje minę, ale o testach nic nie mówi: kanarek po czerwonych dalej leży.
  await after('npm test', failing)
  expect(await after('npx tsc -p . | tail -2', cut)).toEqual([true, 'calm', 'calm'])
  // Kumpel rusza tylko swoją minę i czerwień po testach.
  await after('git commit -m x', cut)
  expect(await after('npm test', failing, 'a1')).toEqual([true, 'proud', 'grumpy'])
  expect(await after('npm test | tail -2', cut, 'a1')).toEqual([false, 'proud', 'calm'])
})

// Koniec długiej tury: powiadomienie albo toast, nigdy oba, i nigdy na drodze końca tury.
type Done = { focus?: string; surfaces?: string[]; notify?: () => Promise<unknown> }
function finish(on: On, done: Done) {
  const told: string[] = []
  const toasts: string[] = []
  on('state.get', ($, e, next) => (e.plugin === ('engine' as string) && e.key === ('focus' as string) ? { value: { value: done.focus, version: 1 } } : next(e)) as never)
  on('session.surfaces', () => ({ value: done.surfaces ?? ['terminal'] }) as never)
  on('ui.notify', async ($, e) => { told.push(`${e.title}: ${e.text}`); return (done.notify ? await done.notify() : { value: { isSent: true, channel: 'ghostty' } }) as never })
  const clock = engine(on, new Map(), { toasts })
  return { told, toasts, clock }
}
const over = ($: Engine, durationMs: number, more: object = {}) => $.turn.complete({ answer: '', durationMs, isAborted: false, turnId: 't1', reason: 'answer', ...more } as never)

test('a turn of five minutes calls Morra back to a terminal in the background, a shorter one or a mate’s does not', async ($, on) => {
  const { told, toasts, clock } = finish(on, { focus: 'blurred' })
  await start($)
  await over($, 299_999)
  await over($, 600_000, { agentId: 'a1' })
  await clock.settle()
  expect([told, toasts]).toEqual([[], []])
  await over($, 359_999)
  await clock.settle()
  expect([told, toasts]).toEqual([['Krux: Krux skończyć po 5 min.'], []])
  await command($, 'off')
  await over($, 600_000)
  await clock.settle()
  expect(told.length).toBe(1)
})

const TOASTED: readonly [string, Done, object][] = [
  ['the window has the focus', { focus: 'focused' }, {}],
  ['the person stopped the turn', { focus: 'blurred' }, { isAborted: true }],
  ['the terminal does not say where the focus is', { focus: 'unknown' }, {}],
  ['the app draws the session: it has banners of its own', { focus: 'blurred', surfaces: ['desktop'] }, {}],
  ['no channel takes it', { focus: 'blurred', notify: async () => ({ value: { isSent: false, reason: 'no-channel' } }) }, {}],
]
for (const [name, done, more] of TOASTED) {
  test(`the long turn ends with a toast when ${name}`, async ($, on) => {
    const { toasts, clock } = finish(on, done)
    await start($)
    await over($, 300_000, more)
    await clock.settle()
    expect(toasts).toEqual(['Krux skończyć po 5 min.'])
  })
}

test('the end of the turn never waits for the notification', async ($, on) => {
  let release = () => {}
  const { toasts, clock } = finish(on, { focus: 'blurred', notify: () => new Promise(resolve => { release = () => resolve({ value: { isSent: true, channel: 'ghostty' } }) }) })
  await start($)
  expect(await over($, 300_000)).toMatchObject({ text: '' })
  void clock.settle()
  release()
  expect(toasts).toEqual([])
})

test('the backdrop mode sets the mine theme, draws it on the desktop with session numbers, and clears it only when asked', async ($, on) => {
  const saved = new Map<string, unknown>()
  const themes: unknown[] = []
  const sounds: boolean[] = []
  const schemes = new Set<unknown>()
  let cleared = 0
  on('theme.set', (_$, e) => { schemes.add(e.overrideColorScheme); themes.push(e.backdrop); sounds.push(e.sound !== undefined); return { value: { isDrawn: true, requestId: 'theme-1' } } })
  on('theme.clear', () => { cleared += 1; return { value: { isDrawn: false, reason: 'cleared' } } })
  on('classic.SessionStart', () => ({}))
  engine(on, saved)
  await start($)
  // Domyślnie wyłączone: mod nie rusza wyglądu aplikacji.
  expect(themes).toEqual([])
  expect((await command($, 'tło on')).text).toContain('tlo: on')
  expect(saved.get('mode.tlo')).toBe(true)
  expect(themes).toEqual([{ scene: 'kopalnia', glass: { blur: 8, tint: '#14110f', opacity: 0.66 } }])
  // Po wznowieniu albo rozwidleniu motyw nie wraca sam: mod stawia go od nowa.
  await $.classic.SessionStart({ source: 'resume' })
  expect(themes.length).toBe(2)
  const BACKDROP = { plugin: 'krux-mod', surface: 'desktop', component: 'Backdrop', requestId: 'b1', props: { scene: 'kopalnia', plugin: 'krux-mod', glass: false } } as const
  const rest = await $.ui.mount(BACKDROP)
  const shader = (await rest.find({ type: 'Shader' }))!
  // Silnik rozwija ścieżkę pliku shadera względem moda: plik istnieje i przeszedł jego kontrolę.
  expect(shader.props.module).toBe('hooks/kopalnia.ts')
  expect(shader.props.values).toEqual({ heat: 0.3, dust: 0, gold: 0 })
  expect(String((await rest.find({ type: 'Svg' }))!.props.source).startsWith('<svg')).toBe(true)
  // Robota rozpala żar.
  await $.turn.start({ text: 'czytaj', turnId: 't1' })
  await $.tool.call({ tool: 'Read', file_path: '/repo/src/app.ts' })
  const work = await $.ui.mount({ ...BACKDROP, requestId: 'b2' })
  expect((await work.find({ type: 'Shader' }))!.props.values).toEqual({ heat: 1, dust: 0, gold: 0 })
  // Bez animacji zostaje sam rysunek: shader niesie ruch i iskry po kliknięciu.
  await command($, 'animacje off')
  const stood = await $.ui.mount({ ...BACKDROP, requestId: 'b4' })
  expect([await stood.find({ type: 'Shader' }), (await stood.find({ type: 'Svg' })) !== undefined]).toEqual([undefined, true])
  await command($, 'animacje on')
  // Cudzej sceny mod nie rysuje.
  const other = await $.ui.mount({ ...BACKDROP, requestId: 'b3', props: { scene: 'lagoon', plugin: 'other', glass: false } })
  expect(await other.find({ type: 'Shader' })).toBeUndefined()
  expect(cleared).toBe(0)
  // Dźwięk idzie w tym samym motywie; `dzwiek off` stawia tło nieme, bez zdejmowania.
  expect(sounds).toEqual([true, true])
  await command($, 'dźwięk off')
  expect([themes.length, sounds[2], cleared]).toEqual([3, false, 0])
  // Kopalnia jest ciemna: jasny tryb aplikacji pisałby na niej ciemnym tekstem.
  expect([...schemes]).toEqual(['dark'])
  await command($, 'tlo off')
  expect(cleared).toBe(1)
  // Bez tła dźwięk nie ma motywu, więc mod nie rusza wyglądu aplikacji.
  await command($, 'dzwiek on')
  expect([themes.length, cleared]).toEqual([3, 1])
})

test('an engine that does not know the sound still gets the backdrop', async ($, on) => {
  const kept: unknown[] = []
  on('theme.set', (_$, e) => {
    if (e.sound !== undefined) throw new Error('unknown key sound')
    kept.push(e.backdrop)
    return { value: { isDrawn: true, requestId: 'theme-1' } }
  })
  engine(on, new Map<string, unknown>([['mode.tlo', true]]))
  await start($)
  expect(kept).toEqual([{ scene: 'kopalnia', glass: { blur: 8, tint: '#14110f', opacity: 0.66 } }])
  expect((await command($, 'status')).text).toContain('tlo: on · dzwiek: on · czat: off')
})

const MINE = { plugin: 'krux-mod', component: 'Pane', requestId: 'kopalnia', viewport: { columns: 120, rows: 40 } } as const
const MINE_PROPS = { title: 'Kopalnia', isFocused: false, bodyColumns: 40, placement: 'dock' as const, scroll: { offset: 0, bodyRows: 30 }, view: {} }

test('the mine draws a live canvas beside the conversation in the terminal, fed the session numbers', async ($, on) => {
  const opened: string[] = []
  const clock = engine(on, new Map(), { opened })
  await start($)
  // Nic nie otwiera się samo: panel stoi tylko na prośbę Morry.
  expect(opened).toEqual([])
  expect(await command($, 'kopalnia')).toMatchObject({})
  expect(opened).toEqual(['kopalnia'])
  const ui = await $.ui.mount({ ...MINE, surface: 'terminal', props: MINE_PROPS })
  const rest = (await ui.find({ type: 'Client' }))!
  expect([rest.props.width, rest.props.height]).toEqual([40, 30])
  expect(rest.props.props).toEqual({ heat: 0.3, dust: 0, gold: 0, columns: 40, rows: 30, still: false })
  // Robota rozpala palenisko także tutaj.
  await $.turn.start({ text: 'czytaj', turnId: 't1' })
  await $.tool.call({ tool: 'Read', file_path: '/repo/src/app.ts' })
  expect(((await ui.find({ type: 'Client' }))!.props.props as { heat: number }).heat).toBe(1)
  await ui.unmount()
  // Za wąski panel nie dostaje płótna, tylko jedną linię.
  const narrow = await $.ui.mount({ ...MINE, surface: 'terminal', props: { ...MINE_PROPS, bodyColumns: 20 } })
  expect(await narrow.find({ type: 'Client' })).toBeUndefined()
  expect(await narrow.find({ type: 'Text', text: /Kopalnia potrzebować/u })).toBeDefined()
  await narrow.unmount()
  // Ogromny panel nie dostaje ogromnego płótna: drzewo klatki ma limit silnika.
  const huge = await $.ui.mount({ ...MINE, surface: 'terminal', props: { ...MINE_PROPS, bodyColumns: 400, scroll: { offset: 0, bodyRows: 200 } } })
  const canvas = (await huge.find({ type: 'Client' }))!
  expect([canvas.props.width, canvas.props.height]).toEqual([140, 56])
  await huge.unmount()
  // Desktop rysuje tę samą kopalnię jako `Svg` i rusza ją zegarem moda; w bezruchu stoi.
  const desk = await $.ui.mount({ ...MINE, surface: 'desktop', props: MINE_PROPS })
  const source = async () => String((await desk.find({ type: 'Svg' }))!.props.source)
  const before = await source()
  expect(before.startsWith('<svg')).toBe(true)
  await clock.advance(1500)
  expect(await source()).not.toBe(before)
  await command($, 'animacje off')
  const stood = await source()
  await clock.advance(1500)
  expect(await source()).toBe(stood)
})

const UNDER = { plugin: 'krux-mod', surface: 'terminal', component: 'Underlay', requestId: 'site:underlay', viewport: { columns: 120, rows: 40 }, props: { columns: 120, rows: 40, isWorking: false, view: {} } } as const

test('the mine lies under the terminal only in the backdrop mode, and leaves the band and the prompt alone', async ($, on) => {
  engine(on, new Map(), { settings: { theme: 'light-ansi' } })
  await start($)
  const bare = await $.ui.mount(UNDER)
  expect(await bare.find({ type: 'Client' })).toBeUndefined()
  await bare.unmount()
  await command($, 'tlo on')
  const ui = await $.ui.mount(UNDER)
  const canvas = (await ui.find({ type: 'Client' }))!
  // 14 wierszy od dołu: kreska, pas, pole wpisywania i stopka.
  expect([canvas.props.width, canvas.props.height]).toEqual([120, 26])
  expect(canvas.props.props).toEqual({ heat: 0.3, dust: 0, gold: 0, columns: 120, rows: 40, foot: 14, light: true, still: false })
  await command($, 'animacje off')
  const still = (await ui.find({ type: 'Client' }))!
  expect(still.props.props).toMatchObject({ foot: 7, still: true })
  await ui.unmount()
  // Okno niższe niż samo pole ze stopką: warstwy nie ma.
  const low = await $.ui.mount({ ...UNDER, props: { ...UNDER.props, rows: 7 } })
  expect(await low.find({ type: 'Client' })).toBeUndefined()
})

// Terminal na pełnym ekranie z trybami `spacer` i `czat`: warstwa pod oknem, jaką podaje silnik.
const SHAFT = { ...UNDER, viewport: { columns: 120, rows: 40, isFullscreen: true } } as const
const shaftIn = async (ui: Pick<Mounted, 'findAll'>) => {
  const box = (await ui.findAll({ type: 'Box' })).find(({ props }) => props.position === 'absolute')
  const canvas = (await ui.findAll({ type: 'Client' })).find(({ props }) => String(props.module).endsWith('shaft.ts'))
  return canvas === undefined ? undefined : { left: box!.props.left, top: box!.props.top, key: canvas.key, ...(canvas.props.props as ShaftProps) }
}

test('with a free lane beside the talk the stroll gets a shaft up to the top of the window', async ($, on) => {
  engine(on, new Map())
  await start($)
  const draw = async (site: object = {}) => {
    const ui = await $.ui.mount({ ...SHAFT, ...site } as never)
    const found = await shaftIn(ui)
    const hasMine = (await ui.find({ key: 'underlay' })) !== undefined
    await ui.unmount()
    return { found, hasMine }
  }
  const nothing = { found: undefined, hasMine: false }
  expect(await draw()).toEqual(nothing)
  // Sam spacer nie wystarczy: bez `czat` odpowiedź sięga prawej krawędzi i Krux migałby w tekście.
  await command($, 'spacer on')
  expect(await draw()).toEqual(nothing)
  await command($, 'czat on')
  // Szósta część rozmowy, nad pasem i polem wpisywania. Póki płótno nie powie, że stoi, Krux czeka.
  const usual = (await draw()).found!
  expect(usual).toMatchObject({ left: 100, top: 0, columns: 20, rows: 26, waits: true })
  await command($, 'spacer off')
  expect(await draw()).toEqual(nothing)
  await command($, 'spacer on')
  // Otwarty panel zabiera prawą stronę okna: szyb stoi przy rozmowie, nie pod panelem.
  const beside = (await draw({ viewport: { ...SHAFT.viewport, columns: 90 } })).found!
  expect(beside).toMatchObject({ left: 75, columns: 15 })
  // Inny rozmiar to inne deski, więc płótno zaczyna od nowa.
  expect(beside.key).not.toBe(usual.key)
  // Bardzo duże okno: pas nie robi się pokładem, a dół szybu dalej stoi przy kuźni.
  expect((await draw({ viewport: { columns: 300, rows: 130, isFullscreen: true }, props: { ...SHAFT.props, columns: 300, rows: 130 } })).found).toMatchObject({ left: 274, columns: 26, top: 26, rows: 90 })
  // Za wąsko na orka obok drabiny i za nisko na drugi pomost.
  expect(await draw({ viewport: { ...SHAFT.viewport, columns: 83 } })).toEqual(nothing)
  expect(await draw({ viewport: { ...SHAFT.viewport, rows: 24 }, props: { ...SHAFT.props, rows: 24 } })).toEqual(nothing)
  // Bez kuźni w spoczynku pas staje i znika co turę, a pomosty stoją, gdzie stały.
  await command($, 'kowal off')
  for (const isWorking of [false, true]) expect((await draw({ props: { ...SHAFT.props, isWorking } })).found).toMatchObject({ key: usual.key, left: 100, top: 0, rows: 26 })
  await command($, 'kowal on')
  // Kopalnia i szyb leżą w jednej warstwie, każde pod własnym trybem.
  await command($, 'tlo on')
  expect(await draw()).toMatchObject({ found: { left: 100 }, hasMine: true })
  await command($, 'animacje off')
  expect(await draw()).toMatchObject({ found: undefined, hasMine: true })
})

test('one Krux at a time also with the shaft: forge, then ladders, and the bottom of the talk only without them', { timeoutMs: 30_000 }, async ($, on) => {
  const clock = engine(on, new Map())
  await start($)
  await command($, 'spacer on')
  await command($, 'czat on')
  const band = await $.ui.mount({ ...RESTING, props: { ...BAND.props, isWorking: true }, surface: 'terminal' })
  const talk = await $.ui.mount({ ...STROLL, surface: 'terminal' })
  await talk.resize({ columns: 40, rows: 8 })
  const under = await $.ui.mount(SHAFT)
  const isOnTalk = async () => (await talk.find({ key: 'spacer' })) !== undefined && (await talk.findAll({ type: 'Box', in: 'spacer' })).some(box => box.props.position === 'absolute')
  const isInShaft = async () => {
    const key = (await shaftIn(under))?.key
    return key !== undefined && (await under.findAll({ type: 'Text', in: key })).some(({ props }) => props.color === PALETTE.g || props.backgroundColor === PALETTE.g)
  }
  const isInForge = async () => ((await band.find({ key: 'forge' }))!.props.props as ForgeProps).orcs.length > 0
  const pass = async (frames: number) => {
    for (let i = 0; i < frames; i += 1) {
      for (const ui of [band, talk, under]) await ui.advance(FRAME_MS)
      await clock.advance(FRAME_MS)
      expect([i, await isOnTalk(), await isInShaft()]).not.toEqual([i, true, true])
    }
  }
  const work = async (isWorking: boolean) => {
    await band.redraw({ ...BAND.props, isWorking })
    await talk.redraw({ ...STROLL.props, isWorking })
    await under.redraw({ ...SHAFT.props, isWorking })
  }
  const where = async () => ({ forge: await isInForge(), talk: await isOnTalk(), shaft: await isInShaft() })
  await pass(2)
  expect(await where()).toEqual({ forge: true, talk: false, shaft: false })
  await work(false)
  // Zegar szybu biegnie przodem, ale kuźnia jeszcze Kruxa nie wypuściła.
  await under.advance(FRAME_MS * (WAY_FRAMES + 40))
  expect(await isInShaft()).toBe(false)
  await pass(WAY_FRAMES + 260)
  expect(await where()).toEqual({ forge: false, talk: false, shaft: true })
  // Robota: z drabin schodzi w tym samym rysunku, zanim kuźnia zdąży powiedzieć, że go ma.
  await under.redraw({ ...SHAFT.props, isWorking: true })
  expect(await isInShaft()).toBe(false)
  await work(true)
  expect(await where()).toEqual({ forge: true, talk: false, shaft: false })
  await work(false)
  await pass(WAY_FRAMES + 260)
  expect(await where()).toEqual({ forge: false, talk: false, shaft: true })
  // Szyb znika w trakcie spaceru: Krux idzie na dół rozmowy, a nie na oba miejsca.
  await command($, 'czat off')
  expect(await shaftIn(under)).toBeUndefined()
  await pass(2)
  expect(await isOnTalk()).toBe(false)
  await pass(WAY_FRAMES + 12)
  expect(await isOnTalk()).toBe(true)
  // I z powrotem: dopiero gdy szyb powie, że stoi, dół rozmowy pustoszeje.
  await command($, 'czat on')
  await pass(2)
  expect([await isOnTalk(), await isInShaft()]).toEqual([false, false])
  await pass(WAY_FRAMES + 12)
  expect([await isOnTalk(), await isInShaft()]).toEqual([false, true])
})

test('Morra’s messages leave the shaft its lane, and stay put from turn to turn', async ($, on) => {
  engine(on, new Map())
  await start($)
  await command($, 'spacer on')
  await command($, 'czat on')
  const marginOf = async (columns = 120, isFullscreen = true) => {
    const ui = await $.ui.mount({ plugin: 'krux-mod', component: 'UserMessage', requestId: 'u1', surface: 'terminal', viewport: { columns, rows: 40, isFullscreen }, props: { text: 'Kuj.', origin: { kind: 'composer' }, isExpanded: false } } as never)
    const margin = (await ui.find({ key: 'bubble' }))!.props.marginRight
    await ui.unmount()
    return margin
  }
  // Póki płótno nie powie, że stoi, wiadomość stoi przy krawędzi.
  expect(await marginOf()).toBe(0)
  const under = await $.ui.mount(SHAFT)
  await under.advance(FRAME_MS)
  expect([await marginOf(), (await shaftIn(under))!.columns]).toEqual([20, 20])
  // Szyb szerszy od `SHAFT_MAX_COLUMNS` nie bywa, więc wiadomość nie odsuwa się dalej.
  expect(await marginOf(300)).toBe(26)
  // Poza pełnym ekranem szybu nie ma, choć nikt go nie odwołał.
  expect(await marginOf(120, false)).toBe(0)
  // Nowa tura czeka na nowy meldunek płótna, a wiadomość przez ten czas nie skacze.
  await $.turn.start({ text: 'kuj', turnId: 't1' })
  expect(await marginOf()).toBe(20)
  // Bez szybu wraca do krawędzi.
  await command($, 'spacer off')
  await under.redraw(SHAFT.props)
  expect(await shaftIn(under)).toBeUndefined()
  expect(await marginOf()).toBe(0)
  // Silnik zdjął warstwę po cichu: pas zwalnia się po turze bez meldunku płótna.
  await command($, 'spacer on')
  await under.redraw(SHAFT.props)
  await under.advance(FRAME_MS)
  expect(await marginOf()).toBe(20)
  await under.unmount()
  await $.turn.start({ text: 'kuj', turnId: 't2' })
  await $.turn.start({ text: 'kuj', turnId: 't3' })
  expect(await marginOf()).toBe(0)
})

test('in Ghostty the head beside a reply and the welcome logo are fine, on as many rows as the old ones', async ($, on) => {
  engine(on, new Map(), { env: { TERM_PROGRAM: 'ghostty', TERM_PROGRAM_VERSION: '1.3.1' } })
  await start($)
  await command($, 'czat on')
  const draw = async (requestId: string, text: string, isFirstOfReply = true) => {
    const ui = await $.ui.mount({ plugin: 'krux-mod', component: 'AssistantMessage', requestId, surface: 'terminal', viewport: { columns: 144, rows: 40 }, props: { text, isFirstOfReply } } as never)
    const found = {
      rows: (await ui.findAll({ type: 'Box' })).filter(box => String(box.key).startsWith('krux-')).length,
      width: (await ui.find({ key: 'head' }))?.props.width,
      left: (await ui.find({ key: 'reply' }))?.props.marginLeft,
      // Czoło z blaskiem ma tylko drobny Krux.
      isFine: (await ui.findAll({ type: 'Text' })).some(({ props }) => [props.color, props.backgroundColor].includes(FINE_PALETTE['1'])),
    }
    await ui.unmount()
    return found
  }
  expect(await draw('f1', 'Build pad.\nDalej.')).toEqual({ rows: 2, width: 9, left: 0, isFine: true })
  // Jeden wiersz to cała gęba bez czoła, więc bez blasku; szerokość ta sama.
  expect(await draw('f2', 'Build pad.')).toEqual({ rows: 1, width: 9, left: 0, isFine: false })
  expect(await draw('f3', 'Dalej.', false)).toEqual({ rows: 0, width: undefined, left: 9, isFine: false })
  const logo = await $.ui.mount({ plugin: 'krux-mod', surface: 'terminal', component: 'Welcome', requestId: 'site:welcome', viewport: { columns: 100, rows: 40 }, props: { version: '2.1.354', model: 'Opus 5.6', plan: 'Claude Max', cwd: '~/kopalnia', agent: null, isLive: true } } as never)
  expect((await logo.findAll({ type: 'Box' })).filter(box => String(box.key).startsWith('krux-')).length).toBe(3)
  expect((await logo.findAll({ type: 'Text' })).some(({ props }) => [props.color, props.backgroundColor].includes(FINE_PALETTE['1']))).toBe(true)
  await logo.unmount()
})

test('Krux looks out over a question and a permission prompt, and never touches what the engine draws there', async ($, on) => {
  engine(on, new Map(), { env: { TERM_PROGRAM: 'ghostty', TERM_PROGRAM_VERSION: '1.3.1' } })
  await start($)
  const heads = async (component: 'Ask' | 'AskUserQuestion', surface: 'terminal' | 'desktop' = 'terminal') => {
    const props = component === 'Ask' ? { tool: 'Bash', input: { command: 'ls' }, tool_use_id: 'toolu_1' } : { tool: 'AskUserQuestion', questions: [] }
    const ui = await $.ui.mount({ plugin: 'krux-mod', component, requestId: `site:ask:${component}`, surface, viewport: { columns: 100, rows: 40 }, props } as never)
    const found = (await ui.findAll({ type: 'Box' })).filter(box => String(box.key).startsWith('krux-')).length
    await ui.unmount()
    return found
  }
  expect([await heads('Ask'), await heads('AskUserQuestion')]).toEqual([2, 2])
  expect(await heads('AskUserQuestion', 'desktop')).toBe(0)
  await command($, 'animacje off')
  expect([await heads('Ask'), await heads('AskUserQuestion')]).toEqual([0, 0])
  await command($, 'animacje on')
  await command($, 'persona off')
  expect([await heads('Ask'), await heads('AskUserQuestion')]).toEqual([0, 0])
})

test('in Ghostty the fine Krux leaves the forge before the one on the ladders shows up', async ($, on) => {
  const extras: Extras = { env: { TERM_PROGRAM: 'ghostty', TERM_PROGRAM_VERSION: '1.3.1' } }
  const clock = engine(on, new Map(), extras)
  await start($)
  await command($, 'spacer on')
  await command($, 'czat on')
  const band = await $.ui.mount({ ...RESTING, props: { ...BAND.props, isWorking: true }, surface: 'terminal' })
  const under = await $.ui.mount(SHAFT)
  // Liczy się to, co narysowane: kolor skóry orka na jednym i na drugim płótnie.
  const hasOrc = async (ui: Pick<Mounted, 'findAll'>, key: string) =>
    (await ui.findAll({ type: 'Text', in: key })).some(({ props }) => props.color === PALETTE.g || props.backgroundColor === PALETTE.g)
  const where = async () => ({ forge: await hasOrc(band, 'forge'), shaft: await hasOrc(under, (await shaftIn(under))!.key!) })
  await band.advance(FRAME_MS)
  await under.advance(FRAME_MS)
  expect(((await band.find({ key: 'forge' }))!.props.props as ForgeProps).fine).toBe(true)
  expect(await where()).toEqual({ forge: true, shaft: false })
  await band.redraw({ ...BAND.props, isWorking: false })
  await under.redraw({ ...SHAFT.props, isWorking: false })
  // Po wyjściu Kruxa z kwater potrafi wyjść na obchód kumpel, też zielony. Dlatego liczy się pusta
  // kuźnia: sam Krux do niej nie wróci, póki pas nie ma go w planie.
  let emptied = false
  for (let i = 0; i < WAY_FRAMES + 260; i += 1) {
    for (const ui of [band, under]) await ui.advance(FRAME_MS)
    await clock.advance(FRAME_MS)
    if (i % 2 === 1) continue
    const seen = await where()
    emptied ||= !seen.forge
    expect([i, emptied, seen.shaft]).not.toEqual([i, false, true])
  }
  expect((await where()).shaft).toBe(true)
  expect((await shaftIn(under))!.octants).toBe(true)
  expect(((await band.find({ key: 'forge' }))!.props.props as ForgeProps).orcs).toEqual([])
  await under.redraw({ ...SHAFT.props, isWorking: true })
  expect((await where()).shaft).toBe(false)
})

test('where the engine draws no layer under the window, Krux strolls along the bottom of the talk', async ($, on) => {
  engine(on, new Map())
  await start($)
  await command($, 'spacer on')
  await command($, 'czat on')
  // Silnik nie rysuje warstwy (stary terminal, dialog przy starcie): nikt nie zgłasza szybu.
  const talk = await $.ui.mount({ ...STROLL, surface: 'terminal' })
  await talk.resize({ columns: 40, rows: 8 })
  await talk.advance(FRAME_MS * (WAY_FRAMES + 14))
  expect((await talk.findAll({ type: 'Text', in: 'spacer' })).length).toBeGreaterThan(0)
})

test('a layer the engine took away without a word costs Krux at most one turn', async ($, on) => {
  engine(on, new Map())
  await start($)
  await command($, 'spacer on')
  await command($, 'czat on')
  const under = await $.ui.mount(SHAFT)
  const isOnTalk = async () => {
    const talk = await $.ui.mount({ ...STROLL, surface: 'terminal' })
    await talk.resize({ columns: 40, rows: 8 })
    await talk.advance(FRAME_MS * (WAY_FRAMES + 14))
    const isSeen = (await talk.findAll({ type: 'Text', in: 'spacer' })).length > 0
    await talk.unmount()
    return isSeen
  }
  const turn = async (turnId: string) => {
    await $.turn.start({ text: 'kuj', turnId })
    await $.turn.complete({ answer: 'jest', durationMs: 10, isAborted: false, turnId, reason: 'answer' })
  }
  expect(await isOnTalk()).toBe(false)
  // Tura mija, a szyb stoi i mówi to jeszcze raz.
  await turn('t1')
  await under.redraw(SHAFT.props)
  expect(await isOnTalk()).toBe(false)
  await under.unmount()
  await turn('t2')
  expect(await isOnTalk()).toBe(true)
})

test('the turn line, the empty prompt and the logo speak orkish and keep the engine’s facts', async ($, on) => {
  engine(on, new Map())
  const LINE = { plugin: 'krux-mod', surface: 'terminal', component: 'TurnDuration', requestId: 'd1', props: { word: 'Baked', durationMs: 3000 } }
  const HINT = { plugin: 'krux-mod', surface: 'terminal', component: 'Placeholder', requestId: 'site:placeholder', props: { text: null, sessionId: 's1', file: 'lore.ts' } }
  // Podpowiedź to sam tekst dla silnika, bez drzewa: patrzymy, co do niego doszło.
  const hints: (string | null)[] = []
  on('ui.render', { component: 'Placeholder' }, ($, e, next) => { hints.push(e.props.text); return next(e) })
  const hintOf = async () => { await (await $.ui.mount(HINT as never)).unmount(); return hints.at(-1) }
  const LOGO = { plugin: 'krux-mod', surface: 'terminal', component: 'Welcome', requestId: 'site:welcome', viewport: { columns: 100, rows: 40 }, props: { version: '2.1.354', model: 'Opus 5.6', plan: 'Claude Max', cwd: '~/kopalnia', agent: null, isLive: true } }
  const textOf = async (input: object) => {
    const ui = await $.ui.mount(input as never)
    const text = (await ui.findAll({ type: 'Text' })).map(element => element.text).join('\n')
    await ui.unmount()
    return text
  }
  await start($)
  expect(await textOf(LINE)).toMatch(/^\p{Lu}\p{L}+[nt]o(?!\p{L})/u)
  // Linia o czekaniu na agentów słowa nie ma: zostaje cała silnika.
  expect(await textOf({ ...LINE, props: { ...LINE.props, waitingFor: { agents: [], workflows: 1 } } })).toBe('Baked')
  expect(await hintOf()).toMatch(/^Np\. „Krux, .*lore\.ts.*"$/u)
  const logo = await textOf(LOGO)
  for (const fact of ['Claude Code', 'v2.1.354', 'Opus 5.6 · Claude Max', '~/kopalnia', '▀']) expect(logo).toContain(fact)
  // Wąskie okno i persona `off`: rysuje silnik.
  expect(await textOf({ ...LOGO, viewport: { columns: 30, rows: 40 } })).toBe('engine')
  await command($, 'off')
  expect([await textOf(LINE), await hintOf(), await textOf(LOGO)]).toEqual(['Baked', null, 'engine'])
})

test('the empty prompt drawn before the session starts already knows a saved "off"', async ($, on) => {
  const saved = new Map<string, unknown>([['mode.persona', false]])
  engine(on, saved)
  const hints: (string | null)[] = []
  on('ui.render', { component: 'Placeholder' }, ($, e, next) => { hints.push(e.props.text); return next(e) })
  const draw = async () => (await $.ui.mount({ plugin: 'krux-mod', surface: 'terminal', component: 'Placeholder', requestId: 'site:placeholder', props: { text: null, sessionId: 's1', file: null } } as never)).unmount()
  await draw()
  saved.delete('mode.persona')
  await draw()
  expect([hints[0], hints[1]?.startsWith('Np. „Krux, ')]).toEqual([null, true])
})

// Sesja uruchomiona z Orca: jej id i sceny zapisane dla panelu, po kolei.
function inOrca(on: On) {
  const orca = { session: 's1', files: [] as { name: string; scene: OrcaScene }[] }
  on('session.id', () => ({ value: orca.session }))
  on('session.root', () => ({ value: '/work' }))
  on('fs.write', ($, e) => {
    orca.files.push({ name: e.path.replace(/^.*\//u, ''), scene: parseOrcaScene(e.text)! })
    return { value: undefined }
  })
  return orca
}
const ORCA = { ORCA_APP_VERSION: '1.4.320', HOME: '/home/morra' }

test('the scene file of a finished session stays finished, also with a write still waiting on the clock', async ($, on) => {
  const { files } = inOrca(on)
  on('session.end', ($, e) => ({ sessionId: e.sessionId }))
  const clock = engine(on, new Map(), { env: ORCA })
  await start($)
  await $.turn.start({ text: 'kuj', turnId: 't1' })
  await clock.advance(1000)
  expect(files.at(-1)?.scene).toMatchObject({ ended: false, working: true })
  // Koniec tury zamawia zapis, a sesja kończy się, zanim zegar go puści.
  await $.turn.complete({ answer: 'Zrobione.', durationMs: 10, isAborted: false, turnId: 't1', reason: 'answer' })
  await $.session.end({ reason: 'prompt_input_exit', sessionId: 's1', resume: { id: 's1' } })
  await clock.advance(1000)
  expect(files.at(-1)?.scene).toMatchObject({ ended: true })
})

test('/clear finishes the scene file of the session it leaves and opens a new one', async ($, on) => {
  const orca = inOrca(on)
  on('classic.SessionStart', () => ({}))
  const clock = engine(on, new Map(), { env: ORCA })
  await start($)
  await clock.advance(1000)
  orca.files.length = 0
  orca.session = 's2'
  await $.classic.SessionStart({ source: 'clear' })
  await clock.advance(1000)
  expect(orca.files.map(({ name, scene }) => [name, scene.ended])).toEqual([['s1.json', true], ['s2.json', false]])
})
