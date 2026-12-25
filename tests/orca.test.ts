import { expect, test } from 'claude-code/testing'

import type { KruxScene } from '../types'
import { backdropValues } from '../hooks/backdrop'
import { bandPlan } from '../hooks/band'
import { CALM } from '../hooks/mood'
import { ORCA_SCENE_VERSION, orcaSceneText, parseOrcaScene } from '../hooks/orca'
import type { OrcaScene } from '../hooks/orca'

const AT_WORK: OrcaScene = {
  v: ORCA_SCENE_VERSION,
  session: 's1',
  root: '/repo',
  orcaSession: null,
  on: true,
  working: true,
  activity: { verb: 'Krux kuć', target: 'app.ts', scene: 'hammer', startedAt: 5 },
  strikes: 1,
  total: 1,
  moods: CALM,
  members: [{ agentId: 'a1', mate: 'Niuch', scene: 'torch', target: '', startedAt: 5 }],
  held: null,
  cues: [],
  waiting: false,
  still: false,
  red: false,
  blessed: false,
  backdrop: backdropValues({ working: true, red: false, mood: 'calm' }),
  ended: false,
  at: 10,
}

test('the scene file comes back as written, a broken or foreign one is no scene', () => {
  expect(parseOrcaScene(orcaSceneText(AT_WORK))).toEqual(AT_WORK)
  for (const text of ['', '{', 'null', JSON.stringify({ ...AT_WORK, v: ORCA_SCENE_VERSION + 1 })]) expect(parseOrcaScene(text)).toBeNull()
})

test('a panel older than the mod gets waiting in words it already knows', () => {
  // Sceny z pierwszej wersji pliku: starszy panel zna tylko te.
  const FIRST: readonly KruxScene[] = ['hammer', 'pick', 'test', 'seal', 'build', 'tear', 'torch', 'horn', 'read', 'plan', 'scout', 'raven', 'ask', 'think', 'write']
  const waits = { ...AT_WORK, activity: { ...AT_WORK.activity!, verb: 'Krux czekać', scene: 'wait' as const }, members: [{ ...AT_WORK.members[0]!, scene: 'wait' as const }] }
  const scene = parseOrcaScene(orcaSceneText(waits))!
  expect(FIRST).toContain(scene.activity!.scene)
  expect(FIRST).toContain(scene.members[0]!.scene)
  const { verb, stage } = bandPlan({ ...scene, now: 60_000, columns: 120, rows: 8, hasClient: true, captionAbove: true })
  expect(verb).toBe('Krux czekać')
  // Siedzi i się nie poci: wysiłek liczy się od `workAt`.
  expect(stage!.props.orcs.map(orc => [orc.key, orc.workAt])).toEqual([['krux', undefined], ['a1', undefined]])
  expect(stage!.props.orcs[0]!.scene).toBe('lounge')
})
