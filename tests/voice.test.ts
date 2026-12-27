import { expect, test } from 'claude-code/testing'

import {
  DEFAULT_MODES,
  HELP,
  MODES,
  applyToggle,
  describeTool,
  describeToolAhead,
  fromPerson,
  modelNote,
  parseCommand,
  parsePhrase,
  restVerb,
  spinnerWord,
  statusLine,
  stripFrontmatter,
  workOf,
} from '../hooks/voice'

test('human origins include relayed words and UI follow-ups, not agent or plugin reports', async () => {
  for (const kind of ['composer', 'bridge', 'sdk', 'slack-ping', 'channel', 'auto-continuation']) {
    expect([kind, fromPerson({ kind })]).toEqual([kind, true])
  }
  expect(fromPerson({ kind: 'plugin', asUser: true })).toBe(true)
  expect(fromPerson({ kind: 'plugin' })).toBe(false)
  for (const kind of ['task-notification', 'peer', 'scheduled-trigger', 'unclassified']) {
    expect([kind, fromPerson({ kind })]).toEqual([kind, false])
  }
  expect(fromPerson(undefined)).toBe(false)
})

test('only the exact phrase switches the persona', async () => {
  expect(parsePhrase('wyłącz krux')).toEqual({ mode: 'persona', on: false })
  expect(parsePhrase('  Włącz KRUX ')).toEqual({ mode: 'persona', on: true })
  for (const text of ['wyłącz krux proszę', 'czy wyłącz krux działa?', 'włącz konkret', 'wyłącz flow']) expect([text, parsePhrase(text)]).toEqual([text, null])
})

test('/krux arguments map to toggles, status, the mine, help and the pane', async () => {
  expect(parseCommand('')).toEqual({ kind: 'open' })
  expect(parseCommand('status')).toEqual({ kind: 'status' })
  expect(parseCommand(' KOPALNIA ')).toEqual({ kind: 'mine' })
  expect(parseCommand('off')).toEqual({ kind: 'toggle', toggle: { mode: 'persona', on: false } })
  expect(parseCommand('persona on')).toEqual({ kind: 'toggle', toggle: { mode: 'persona', on: true } })
  expect(parseCommand('animacje off')).toEqual({ kind: 'toggle', toggle: { mode: 'animacje', on: false } })
  expect(parseCommand('kowal')).toEqual({ kind: 'toggle', toggle: { mode: 'kowal', on: 'flip' } })
  expect(parseCommand('tło on')).toEqual({ kind: 'toggle', toggle: { mode: 'tlo', on: true } })
  expect(parseCommand('dźwięk off')).toEqual({ kind: 'toggle', toggle: { mode: 'dzwiek', on: false } })
  // Zniesione tryby i karty odpowiadają pomocą, a nie ciszą.
  for (const gone of ['konkret', 'flow on', 'sztolnia off', 'audyt', 'dziennik', 'raport', 'kopać rudę']) {
    expect([gone, parseCommand(gone)]).toEqual([gone, { kind: 'help', unknown: gone }])
  }
})

test('help and status name every mode, and a flip changes one of them', async () => {
  for (const mode of MODES) if (mode !== 'persona') expect(HELP).toContain(`/krux ${mode}`)
  expect(HELP).toContain('/krux kopalnia')
  expect(statusLine(DEFAULT_MODES)).toBe('persona: on · animacje: on · kowal: on · spacer: off · tlo: off · dzwiek: on · czat: off')
  const next = applyToggle(DEFAULT_MODES, { mode: 'kowal', on: 'flip' })
  expect(next).toEqual({ ...DEFAULT_MODES, kowal: false })
  expect(applyToggle(next, { mode: 'kowal', on: 'flip' })).toEqual(DEFAULT_MODES)
})

test('the model hears only about the persona, the other modes are drawing', async () => {
  for (const on of [true, false]) {
    expect(modelNote('persona', on)).toMatch(on ? /włączony/u : /wyłączony/u)
    for (const mode of ['animacje', 'kowal', 'spacer', 'tlo', 'dzwiek', 'czat'] as const) expect(modelNote(mode, on)).toBe(null)
  }
})

test('frontmatter is stripped, the body kept', async () => {
  expect(stripFrontmatter('---\nname: x\n---\n\n## Body\n')).toBe('## Body')
  expect(stripFrontmatter('## Body')).toBe('## Body')
})

test('the spinner word is stable for one seed and orkish', async () => {
  const first = spinnerWord('tool-use', 'Sauteing')
  expect(spinnerWord('tool-use', 'Sauteing')).toBe(first)
  expect(['Harować', 'Robić swoje', 'Pracować', 'Mozolić się']).toContain(first)
})

test('while a tool runs, the spinner word follows its scene', async () => {
  expect(['Kopać', 'Drążyć sztolnię', 'Kruszyć skałę', 'Rąbać chodnik']).toContain(spinnerWord('tool-use', 'Sauteing', 'pick'))
  expect(['Świecić w szczeliny', 'Węszyć', 'Iść tropem', 'Zaglądać w kąty']).toContain(spinnerWord('tool-use', 'Sauteing', 'torch'))
  // Przed wywołaniem narzędzie jeszcze nieznane: scena poprzedniego nic nie mówi.
  expect(spinnerWord('tool-input', 'Sauteing', 'pick')).toBe(spinnerWord('tool-input', 'Sauteing'))
})

test('a seed picks a synonym, so the same work does not repeat word for word', async () => {
  const verbs = new Set([0, 1, 2].map(seed => describeTool('Read', { file_path: 'a.ts' }, seed).verb))
  expect(verbs.size).toBe(3)
  expect(describeTool('Read', { file_path: 'a.ts' }, 7).verb).toBe(describeTool('Read', { file_path: 'a.ts' }, 7).verb)
})

test('at rest the caption matches how much work the turn took', async () => {
  expect(restVerb(0, 0)).toBe('Krux tylko gadać')
  expect(restVerb(3, 0, true)).toBe('Krux odpoczywać przy ogniu')
  // Bez paleniska na rysunku podpis o ogniu nie mówi.
  for (let seed = 0; seed < 12; seed += 1) for (const strikes of [0, 3, 40]) expect(restVerb(strikes, seed)).not.toMatch(/ogni/u)
  expect(restVerb(40, 0)).toBe('Krux odsapnąć po szychcie')
  expect(restVerb(40, 5)).toBe(restVerb(40, 5))
})

test('tool activity is Krux at work, never an unsent mate', async () => {
  expect(describeTool('Read', { file_path: '/repo/src/app.ts' })).toEqual({ verb: 'Krux czytać runy', target: 'app.ts', scene: 'read' })
  expect(describeTool('Grep', { pattern: 'TODO' }).verb).toBe('Krux węszyć')
  expect(describeTool('Bash', { command: 'npm   test' }).target).toBe('npm test')
  expect(describeTool('mcp__github__get_issue', {}).target).toBe('github/get_issue')
  for (const tool of ['Read', 'Edit', 'Write', 'Grep', 'Bash', 'WebFetch', 'Other']) {
    expect(describeTool(tool, {}).verb.startsWith('Krux ')).toBe(true)
  }
})

test('each kind of work has its own scene', async () => {
  expect(describeTool('Grep', { pattern: 'x' }).scene).toBe('torch')
  expect(describeTool('Glob', { pattern: '*.ts' }).scene).toBe('scout')
  expect(describeTool('Read', { file_path: 'a.ts' }).scene).toBe('read')
  expect(describeTool('Skill', { skill: 'x' }).scene).toBe('read')
  expect(describeTool('TodoWrite', {}).scene).toBe('plan')
  expect(describeTool('ExitPlanMode', {}).scene).toBe('plan')
  expect(describeTool('WebFetch', { url: 'https://x' }).scene).toBe('raven')
  expect(describeTool('WebSearch', { query: 'x' }).scene).toBe('raven')
  expect(describeTool('AskUserQuestion', {}).scene).toBe('ask')
  expect(describeTool('Agent', { description: 'zwiad' }).scene).toBe('horn')
  expect(describeTool('Edit', {}).scene).toBe('hammer')
  expect(describeTool('mcp__github__get_issue', {}).scene).toBe('raven')
  for (const [command, scene] of [['npm test', 'test'], ['git commit -m done', 'seal'], ['npm run build', 'build'], ['rm old.txt', 'tear'], ['git status', 'torch'], ['./run.sh', 'pick']] as const) {
    expect([command, describeTool('Bash', { command }).scene]).toEqual([command, scene])
  }
})

// Ta sama robota wygląda tak samo, czy idzie narzędziem, czy powłoką: inaczej pół dnia czytania
// i przerabiania plików przez `sed`, `cat` i skrypty byłoby kopaniem.
test('a command that does what a tool does gets the scene of that tool', () => {
  const scene = (tool: string, input: Record<string, unknown>) => describeTool(tool, input).scene
  for (const [command, tool, input] of [
    ["sed -n '1,40p' hooks/a.ts", 'Read', { file_path: 'hooks/a.ts' }],
    ['cat a.ts | head -20', 'Read', { file_path: 'a.ts' }],
    ['grep -rn foo hooks', 'Grep', { pattern: 'foo' }],
    ['ls hooks', 'Glob', { pattern: 'hooks/*' }],
    ["sed -i '' 's/a/b/' a.ts", 'Edit', { file_path: 'a.ts' }],
    ["cat > a.ts <<'EOF'\nx\nEOF", 'Write', { file_path: 'a.ts' }],
    ["python3 - <<'EOF'\np='a.ts'\ns=open(p).read()\nopen(p,'w').write(s.replace('a','b'))\nEOF", 'Edit', { file_path: 'a.ts' }],
    ['curl -s https://example.com/a', 'WebFetch', { url: 'https://example.com/a' }],
    ['gh pr view 12', 'WebFetch', { url: 'https://example.com/a' }],
  ] as const) expect([command, scene('Bash', { command })]).toEqual([command, scene(tool, input)])
  // Cel też brzmi tak samo: nazwa pliku i adres bez protokołu.
  expect(describeTool('Bash', { command: "sed -n '1,40p' hooks/a.ts" })).toEqual(describeTool('Read', { file_path: 'hooks/a.ts' }))
  expect(describeTool('WebFetch', { url: 'https://www.example.com/a' }).target).toBe('example.com/a')
})

// Czekanie to nie kopanie: Krux siada. Kto tylko czeka, ten się nie poci (`tests/band.test.ts`).
test('waiting, a browser and a branch change have captions of their own', () => {
  expect(describeTool('Bash', { command: 'sleep 60 && gh pr checks 12' })).toEqual({ verb: 'Krux czekać na znak', target: 'gh pr checks 12', scene: 'wait' })
  expect(describeTool('Bash', { command: 'orca goto --page $P --url http://localhost:3000/login' })).toEqual({ verb: 'Krux patrzeć przez lunetę', target: 'localhost:3000/login', scene: 'scout' })
  expect(describeTool('Bash', { command: 'git switch -c nowa' })).toEqual({ verb: 'Krux zmieniać chodnik', target: 'git switch -c nowa', scene: 'plan' })
  expect(describeTool('Bash', { command: 'O="${ORCA_CLI_COMMAND:-orca}"; $O bot item show 12' })).toEqual({ verb: 'Krux słać kruka', target: 'orca bot item show 12', scene: 'raven' })
})

// Serwer MCP bywa przeglądarką, listą roboty albo samym identyfikatorem, który nikomu nic nie mówi.
test('an MCP tool shows a browser, a to-do list or a raven, and never a bare server id', () => {
  expect(describeTool('mcp__Claude_Browser__navigate', { url: 'https://example.com/a' })).toMatchObject({ target: 'example.com/a', scene: 'scout' })
  expect(describeTool('mcp__computer-use__app_click', { action: 'left_click' })).toMatchObject({ target: 'left_click', scene: 'scout' })
  expect(describeTool('mcp__playwright__browser_snapshot', {})).toMatchObject({ target: 'browser_snapshot', scene: 'scout' })
  expect(describeTool('mcp__hearthbot__update_progress_checklist', {})).toMatchObject({ target: '', scene: 'plan' })
  expect(describeTool('mcp__9366f266-8956-4dcf-bd4f-4de03072f62f__exec', {})).toMatchObject({ target: 'exec', scene: 'raven' })
  expect(describeTool('mcp__docs__create_floorplan', {})).toMatchObject({ target: 'docs/create_floorplan', scene: 'raven' })
})

// Scena i podpis z tej samej decyzji co kronika: odczyt na przedzie nie ukrywa roboty.
test('a read at the head of a chain hides neither the work behind it nor its scene', async () => {
  expect(workOf('Bash', { command: 'ls && ./run.sh' })).toBe('dig')
  expect(describeTool('Bash', { command: 'ls && ./run.sh' })).toEqual({ verb: 'Krux walić kilofem', target: './run.sh', scene: 'pick' })
  expect(describeTool('Bash', { command: 'git status && git diff' }).scene).toBe('torch')
})

test('until something arrives the spinner calls for the messenger, though the engine already says responding', () => {
  expect(spinnerWord('responding', 'Sauteing')).toBe(spinnerWord('requesting', 'Sauteing'))
  expect(['Skrobać runy', 'Gadać', 'Ciosać zdanie', 'Ryć w tabliczce', 'Składać meldunek', 'Wycinać zbędne słowa', 'Kleić słowa']).toContain(spinnerWord('responding', 'Sauteing', 'write'))
})

test('engine tools get scenes of their own instead of the default hammer', async () => {
  expect(describeTool('SubagentHandback', {})).toEqual({ verb: 'Krux oddawać meldunek', target: '', scene: 'read' })
  expect(describeTool('TaskCreate', {}).scene).toBe('plan')
  expect(describeTool('TaskUpdate', {}).scene).toBe('plan')
  expect(describeTool('TaskOutput', {}).scene).toBe('read')
  expect(describeTool('ReadNotifications', {}).scene).toBe('read')
  expect(describeTool('SendMessage', { summary: 'wznowienie zwiadu' })).toMatchObject({ target: 'wznowienie zwiadu', scene: 'raven' })
  expect(describeTool('Monitor', {}).scene).toBe('scout')
  expect(describeTool('Workflow', { name: 'przegląd' })).toEqual({ verb: 'Krux zwoływać całą hordę', target: 'przegląd', scene: 'horn' })
  expect(describeTool('SendUserFile', { files: ['/tmp/a/raport.md'] })).toMatchObject({ target: 'raport.md', scene: 'raven' })
  expect(describeTool('Nieznane', {})).toMatchObject({ target: 'Nieznane', scene: 'hammer' })
  for (const tool of ['SubagentHandback', 'TaskCreate', 'TaskOutput', 'SendMessage', 'Monitor']) {
    expect([tool, describeTool(tool, {}).verb.startsWith('Krux ')]).toEqual([tool, true])
  }
})

// Kawałek strumienia zna nazwę narzędzia, ale nie komendę: przy `Bash` scena by zgadywała.
test('a tool chunk names the tool, but Bash waits for its command', async () => {
  expect(describeToolAhead('Bash')).toBe(null)
  expect(describeToolAhead('Read')).toEqual(describeTool('Read', {}))
  expect(describeToolAhead('Agent', 3)).toEqual(describeTool('Agent', {}, 3))
})

test('a long caption is cut between whole characters, never inside an emoji', () => {
  for (let lead = 20; lead <= 60; lead += 1) {
    for (const { target } of [describeTool('Grep', { pattern: `${'a'.repeat(lead)}🙂👩‍🏭🙂🙂🙂🙂🙂` }), describeTool('Bash', { command: `echo ${'a'.repeat(lead)}🙂👩‍🏭🙂🙂🙂🙂🙂` })]) {
      expect(target).not.toMatch(/\p{Surrogate}|\u200d…/u)
    }
  }
})
