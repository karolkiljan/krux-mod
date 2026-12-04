// Testy klatki panelu kuźni: `node scripts/orca-test.mjs`. Z `KRUX_SHOT_DIR` zapisują też
// klatki jako pliki SVG, żeby obejrzeć je bez Orca.
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'orca/testing'

import { CALM } from '../../hooks/mood.ts'
import { ORCA_SCENE_VERSION } from '../../hooks/orca.ts'
import type { OrcaScene } from '../../hooks/orca.ts'
import { FRAME_MS } from '../../hooks/sprites.ts'
import { klatka, plotna, tick } from './rysunek.ts'
import type { Klatka } from './rysunek.ts'

const NOON = new Date(2026, 5, 10, 12).getTime()

function sceneOf(fields: Partial<OrcaScene> = {}): OrcaScene {
  return {
    v: ORCA_SCENE_VERSION,
    session: 's1',
    root: '/work/krux-mod',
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
    at: NOON,
    ...fields,
  }
}

// Kilka klatek pod rząd, jak zegar panelu: tyknięcie, potem rysunek.
function frames(scene: OrcaScene | null, count: number, width = 380, mine = 300): Klatka[] {
  const canvases = plotna()
  const out: Klatka[] = []
  for (let i = 0; i < count; i += 1) {
    if (i > 0) tick(canvases)
    out.push(klatka(canvases, { scene, agentWorking: false }, NOON + i * FRAME_MS, width, mine, false))
  }
  return out
}

async function shot(name: string, frame: Klatka): Promise<void> {
  const dir = process.env.KRUX_SHOT_DIR
  if (dir === undefined) return
  await writeFile(join(dir, `${name}-pokoj.svg`), frame.band)
  if (frame.mine !== '') await writeFile(join(dir, `${name}-kopalnia.svg`), frame.mine)
}

test('a working scene draws Krux at the task in the room and a mine below, and the frames move', async () => {
  const scene = sceneOf({ working: true, activity: { verb: 'Krux czytać', target: 'src/app.ts', scene: 'read', startedAt: NOON }, backdrop: { heat: 1, dust: 0, gold: 0 } })
  const run = frames(scene, 12)
  const last = run.at(-1)!
  assert.equal(last.verb, 'Krux czytać')
  assert.equal(last.target, 'src/app.ts')
  assert.match(last.band, /^<svg [^>]*viewBox="0 0 76 /)
  assert.match(last.band, /<path fill="#5c9e3a"/)
  assert.match(last.mine, /^<svg /)
  assert.equal(new Set(run.map(frame => frame.band)).size > 1, true)
  assert.equal(last.source, 'Scena z sesji: krux-mod')
  await shot('praca', last)
})

test('a mate on the scene is counted, and a hidden one shows in the tally on a narrow panel', async () => {
  const members = (['Niuch', 'Młot', 'Piryt', 'Lont'] as const).map((mate, i) => ({ agentId: `a${i}`, mate, scene: 'scout' as const, target: '' }))
  const scene = sceneOf({ working: true, waiting: true, activity: { verb: 'Krux dąć w róg', target: '', scene: 'horn' }, members })
  const last = frames(scene, 30, 240).at(-1)!
  assert.equal(last.verb, 'Krux czekać na hordę')
  assert.match(last.tally, /^\+\d z hordy$/)
  await shot('horda', last)
})

test('without a scene from the mod Krux keeps watch and the panel says where the scene would come from', () => {
  const last = frames(null, 3).at(-1)!
  assert.match(last.band, /^<svg /)
  assert.equal(last.source, 'Bez sceny z moda Krux: kuźnia czuje tylko pracę agenta.')
})

test('reduced motion stops the frames', () => {
  const canvases = plotna()
  const view = { scene: sceneOf({ working: true, activity: { verb: 'Krux kuć', target: '', scene: 'hammer' } }), agentWorking: false }
  const first = klatka(canvases, view, NOON, 380, 300, true)
  for (let i = 0; i < 5; i += 1) tick(canvases)
  const later = klatka(canvases, view, NOON + 5 * FRAME_MS, 380, 300, true)
  assert.equal(later.band, first.band)
  assert.equal(later.mine, first.mine)
})

test('a narrow panel keeps the room and drops the mine below its minimum', () => {
  const last = frames(sceneOf(), 2, 220, 40).at(-1)!
  assert.match(last.band, /^<svg /)
  assert.equal(last.mine, '')
})
