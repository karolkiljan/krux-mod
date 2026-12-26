import { expect, test } from 'claude-code/testing'

import { LINE_CELLS, LINE_MS, MATE_VOICE, mateStep } from '../hooks/mate-voice'
import { MATES } from '../hooks/roster'
import { BUBBLE_TEXT } from '../hooks/sprites'
import { graphemes, terminalText } from '../hooks/terminal-text'
import { describePhase, describeTool, describeToolAhead } from '../hooks/voice'
import type { KruxMate } from '../types'

const linesOf = (mate: KruxMate) => Object.entries(MATE_VOICE[mate].lines).flatMap(([job, lines]) => lines.map(line => ({ job, line })))

test('every mate speaks his own way: no line is empty, repeated or borrowed', () => {
  const all = MATES.flatMap(mate => [MATE_VOICE[mate].motto, ...linesOf(mate).map(({ line }) => line)])
  expect(all.filter((line, index) => all.indexOf(line) !== index)).toEqual([])
  for (const mate of MATES) for (const [job, lines] of Object.entries(MATE_VOICE[mate].lines)) expect([mate, job, lines.length > 0 && lines.every(line => line.trim() === line && line !== '')]).toEqual([mate, job, true])
})

test('a line leaves half of the bubble to its target, and one without a target stays as short as a thought', () => {
  const alone = new Set(['think', 'write', 'report'])
  for (const mate of MATES) {
    for (const { job, line } of linesOf(mate)) {
      const { columns } = terminalText(line, BUBBLE_TEXT)
      expect([mate, line, columns <= (alone.has(job) ? 28 : LINE_CELLS)]).toEqual([mate, line, true])
    }
  }
  expect(LINE_CELLS).toBeLessThanOrEqual(BUBBLE_TEXT / 2)
})

// Kumpel mówi, co robi. Wynik widać po minie, a rodzaju kumpla nikt nie zgaduje.
test('no line names a result, Krux or Morra, and none gives the mate a gender', () => {
  for (const mate of MATES) {
    for (const { line } of linesOf(mate)) {
      expect(line).not.toMatch(/Krux|Morr|smród|robak|gotow|zielon|czerwon|pękn|znale[źz]/iu)
      expect(line).not.toMatch(/\p{L}[aeiouyąęó]ł(?:a|em|am|eś|aś)?(?!\p{L})/iu)
    }
  }
})

test('a mate says the step his way and the target last, a nameless orc says the plain caption', () => {
  const read = describeTool('Read', { file_path: '/repo/src/api.ts' })
  for (const mate of MATES) expect(mateStep(mate, read)).toBe(`${MATE_VOICE[mate].lines.read[0]} api.ts`)
  expect(new Set(MATES.map(mate => mateStep(mate, read))).size).toBe(MATES.length)
  expect(mateStep(null, read)).toBe('czytać runy api.ts')
  expect(mateStep(null, describePhase('think'))).toBe('dumać')
  // Rogu Kruxa kumpel nie ma, więc wołanie hordy brzmi zwyczajnie.
  expect(mateStep('Grom', describeTool('Agent', { description: 'Niuch: zwiad' }))).toBe('wołać hordę Niuch: zwiad')
})

test('handing the report back has its own line, not the one for reading', () => {
  for (const mate of MATES) expect(MATE_VOICE[mate].lines.report).toContain(mateStep(mate, describeTool('SubagentHandback', {})))
  expect(mateStep(null, describeTool('SubagentHandback', {}))).toBe('oddawać meldunek')
})

test('the announced tool and its call say the same line, and later work brings another one', () => {
  const from = 7 * LINE_MS
  const ahead = mateStep('Piryt', { ...describeToolAhead('Read')!, startedAt: from })
  expect(mateStep('Piryt', { ...describeTool('Read', { file_path: 'a.ts' }), startedAt: from + LINE_MS - 1 })).toBe(`${ahead} a.ts`)
  const later = Array.from({ length: 6 }, (_, step) => mateStep('Piryt', { ...describeTool('Read', { file_path: 'a.ts' }), startedAt: from + step * LINE_MS }))
  expect(new Set(later).size).toBe(MATE_VOICE.Piryt.lines.read.length)
})

test('a typical step fits the bubble whole', () => {
  const steps = [describeTool('Read', { file_path: '/repo/hooks/register.ts' }), describeTool('Grep', { pattern: 'describeTool' }), describeTool('Bash', { command: 'npm test' }), describeTool('Bash', { command: 'rm -rf dist' })]
  for (const mate of MATES) for (const step of steps) for (let turn = 0; turn < 3; turn += 1) expect(graphemes(mateStep(mate, { ...step, startedAt: turn * LINE_MS })).length).toBeLessThanOrEqual(BUBBLE_TEXT)
})
