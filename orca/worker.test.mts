// Testy workera kuźni: `orca plugin test .` z korzenia repo.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, mountWorker, test } from 'orca/testing'

import { CALM } from '../hooks/mood.ts'
import { ORCA_SCENE_DIR, ORCA_SCENE_VERSION, orcaSceneText } from '../hooks/orca.ts'
import type { OrcaScene } from '../hooks/orca.ts'
import * as worker from './worker.ts'
import { pickScene, statusOf } from './worker.ts'

function sceneOf(fields: Partial<OrcaScene> = {}): OrcaScene {
  return {
    v: ORCA_SCENE_VERSION,
    session: 's1',
    root: '/work/krux',
    orcaSession: null,
    on: true,
    working: false,
    activity: null,
    strikes: 0,
    total: 0,
    moods: CALM,
    members: [],
    held: null,
    cues: [],
    waiting: false,
    still: false,
    red: false,
    blessed: false,
    backdrop: { heat: 0.3, dust: 0, gold: 0 },
    ended: false,
    at: Date.now(),
    ...fields,
  }
}

let home = ''
let savedHome: string | undefined

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), 'krux-kuznia-'))
  savedHome = process.env.HOME
  process.env.HOME = home
  await mkdir(join(home, ORCA_SCENE_DIR), { recursive: true })
})

afterEach(async () => {
  worker.deactivate()
  process.env.HOME = savedHome
  await rm(home, { recursive: true, force: true })
})

async function put(scene: OrcaScene): Promise<void> {
  await writeFile(join(home, ORCA_SCENE_DIR, `${scene.session}.json`), orcaSceneText(scene))
}

test('the scene of the agent that moved last wins, then a working one, then the newest; an ended one never', () => {
  const old = sceneOf({ session: 'a', at: 1 })
  const busy = sceneOf({ session: 'b', at: 2, working: true })
  const fresh = sceneOf({ session: 'c', at: 3 })
  const done = sceneOf({ session: 'd', at: 4, ended: true })
  assert.equal(pickScene([old, busy, fresh, done], null)?.session, 'b')
  assert.equal(pickScene([old, fresh, done], null)?.session, 'c')
  assert.equal(pickScene([old, busy, fresh], 'a')?.session, 'a')
  assert.equal(pickScene([sceneOf({ session: 'e', orcaSession: 'orca-1' }), busy], 'orca-1')?.session, 'e')
  assert.equal(pickScene([done], null), null)
})

test('the status bar says what Krux does and turns red on red tests', () => {
  const reading = statusOf({ scene: sceneOf({ working: true, activity: { verb: 'Krux czytać', target: 'src/app.ts', scene: 'read' } }), agentWorking: false })
  assert.equal(reading.text, 'Krux czytać')
  assert.equal(reading.tone, 'accent')
  assert.match(reading.tooltip, /src\/app\.ts/)
  assert.equal(statusOf({ scene: sceneOf({ red: true }), agentWorking: false }).tone, 'danger')
  assert.equal(statusOf({ scene: sceneOf({ waiting: true, members: [{ agentId: 'a1', mate: 'Niuch', scene: 'scout', target: '' }] }), agentWorking: false }).text, 'Krux czekać na hordę · horda: 1')
  assert.equal(statusOf({ scene: null, agentWorking: true }).text, 'Krux kuć')
})

test('the worker reads the scene file the mod writes, answers the panel and sets the status bar', async () => {
  await put(sceneOf({ working: true, activity: { verb: 'Krux czytać', target: 'src/app.ts', scene: 'read' } }))
  const running = await mountWorker(worker)
  const view = (await running.request('krux.scena')) as { scene: OrcaScene | null; agentWorking: boolean }
  assert.equal(view.scene?.session, 's1')
  assert.equal(view.scene?.activity?.verb, 'Krux czytać')
  const status = running.host.callsOf('statusBar.update').at(-1) as { id: string; text: string }
  assert.deepEqual([status.id, status.text], ['krux', 'Krux czytać'])
  assert.equal(running.posts.at(-1)?.event, 'krux.scena')
  assert.deepEqual(running.refusals, [])
})

test('without a scene file the forge follows the agent status, and an old ended scene file is removed', async () => {
  await put(sceneOf({ session: 'gone', ended: true, at: Date.now() - 2 * 24 * 60 * 60 * 1000 }))
  const running = await mountWorker(worker)
  await running.emit('agent.status.changed', { workspaceId: null, paneKey: 'p1', state: 'working', receivedAt: Date.now() })
  const view = (await running.request('krux.scena')) as { scene: OrcaScene | null; agentWorking: boolean }
  assert.equal(view.scene, null)
  assert.equal(view.agentWorking, true)
  assert.deepEqual(await readdir(join(home, ORCA_SCENE_DIR)), [])
})
