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
  shellKind,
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

test('shell commands are told apart by kind', async () => {
  expect(shellKind('npm test')).toBe('test')
  expect(shellKind('cd /repo && claude plugin test .')).toBe('test')
  expect(shellKind('CI=1 npx vitest run')).toBe('test')
  expect(shellKind('pnpm exec vitest run')).toBe('test')
  expect(shellKind('yarn jest --ci')).toBe('test')
  expect(shellKind('git status')).toBe('trail')
  expect(shellKind('git diff --check')).toBe('trail')
  expect(shellKind('git add . && git commit -m x')).toBe('seal')
  expect(shellKind('npm install')).toBe('install')
  expect(shellKind('npx -p typescript@5 tsc -p .')).toBe('build')
  expect(shellKind('tsc -p .')).toBe('build')
  expect(shellKind('rm -rf dist')).toBe('tear')
  expect(shellKind('ls -la | head')).toBe('look')
  expect(shellKind('./run.sh')).toBe('dig')
  // Próba stali także za `make`, menedżerem pakietów i opakowaniem na przedzie.
  expect(shellKind('make test')).toBe('test')
  expect(shellKind('make check')).toBe('test')
  expect(shellKind('make')).toBe('build')
  expect(shellKind('pnpm vitest run')).toBe('test')
  expect(shellKind('uv run pytest -q')).toBe('test')
  expect(shellKind('env CI=1 npm test')).toBe('test')
  expect(shellKind('git -C /repo commit -m x')).toBe('seal')
  expect(describeTool('Bash', { command: 'npm test' }).verb).toBe('Krux bić próbę stali')
  expect(describeTool('Bash', { command: './run.sh' }).verb).toBe('Krux walić kilofem')
})

// Bez rozpoznania czerwony przebieg wraca do kroniki jako zawał, a zielony ginie.
test('test runs behind wrappers, monorepo filters and other ecosystems are still test runs', () => {
  for (const command of [
    'timeout 300 npm test',
    'timeout -s KILL 120 pytest -x',
    'nice -n 10 npm test',
    'xvfb-run -a npm test',
    'npm t',
    'pnpm -r test',
    'pnpm --filter web test',
    'npm -w pkg test',
    'npm --workspace=pkg run test',
    'yarn workspace web test',
    './gradlew test',
    'mvn -q clean verify',
    './mvnw test',
    'vendor/bin/phpunit',
    './node_modules/.bin/jest',
    'php artisan test',
    'composer test',
    'tox -e py311',
    'tox',
    'nox -s tests',
    'cargo nextest run',
    'npx cypress run',
    'swift test',
    'flutter test',
    'bazel test //...',
    'ctest',
    'py.test',
    'make -C pkg test',
    'make tests',
    '(npm test)',
    'bin/rails test',
    '.venv/bin/pytest -q',
    'npx playwright test',
    'node --import tsx --test tests/a.test.ts',
    'npm run build && npm test -- --watch=false',
  ]) {
    expect([command, workOf('Bash', { command })]).toEqual([command, 'test'])
  }
  for (const [command, kind] of [
    ['./gradlew build -x test', 'dig'],
    ['npm -w pkg run build', 'dig'],
    ['npm install test-utils', 'install'],
    ['npx cypress open', 'dig'],
    ['make -j4', 'build'],
    ['timeout 5 ./deploy.sh', 'dig'],
    // Sesja tox/nox od lintu, typów albo dokumentacji to nie próba testów.
    ['tox -e lint', 'dig'],
    ['nox -s typecheck', 'dig'],
    ['tox -e docs', 'dig'],
    // Pytanie runnera o wersję, pomoc albo listę niczego nie sprawdza.
    ['npx vitest --version', 'dig'],
    ['pytest --collect-only -q', 'dig'],
    ['npx jest --listTests', 'dig'],
    ['npx playwright install', 'dig'],
    ['npx playwright test --list', 'dig'],
  ] as const) {
    expect([command, workOf('Bash', { command })]).toEqual([command, kind])
  }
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
  expect(describeTool('Bash', { command: 'ls' }).scene).toBe('torch')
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
  for (const [command, scene] of [['npm test', 'test'], ['git commit -m done', 'seal'], ['npm run build', 'build'], ['rm old.txt', 'tear'], ['git status', 'torch'], ['./run.sh', 'pick']]) {
    expect(describeTool('Bash', { command }).scene).toBe(scene)
  }
})

// Scena i podpis z tej samej decyzji co kronika: odczyt na przedzie nie ukrywa roboty.
test('a read at the head of a chain hides neither the work behind it nor its scene', async () => {
  expect(workOf('Bash', { command: 'ls && ./deploy.sh' })).toBe('dig')
  expect(describeTool('Bash', { command: 'ls && ./deploy.sh' })).toMatchObject({ verb: 'Krux walić kilofem', scene: 'pick' })
  expect(describeTool('Bash', { command: 'git status && git diff' }).scene).toBe('torch')
})

// Model skleja odczyty nagłówkami, filtrami i pętlą: to dalej pochodnia, nie kilof.
test('a chain that only reads carries the torch, also with headings, filters, assignments and loops', () => {
  for (const command of ['ls a; echo ---; grep x b', 'S=/tmp/x; cat $S/a', 'cat a.txt | sort | uniq -c', 'for f in *.ts; do grep -c x $f; done', "awk '{print $1}' a | cut -c1-9", 'if [ -f a ]; then cat a; fi', "sed -n '1,9p' a", 'N=$(wc -l < a); echo $N', 'echo "ile: $(grep -c x a)"', 'ls | while read f; do cat $f; done', 'diff <(sort a) <(sort b)', 'echo x 2>/dev/null >&2', "awk '$1 > 3' a", 'echo "a > b"', 'grep x $(git ls-files)', 'echo $((1 + 2))', 'grep x a > /tmp/b']) {
    expect([command, workOf('Bash', { command })]).toEqual([command, 'look'])
  }
  expect(workOf('Bash', { command: 'echo log; git log -3' })).toBe('trail')
  for (const command of ['for f in *; do ./fix.sh $f; done', 'echo start; ./deploy.sh', 'sed -i s/a/b/ x', 'S=1', 'echo x | xargs ./run.sh', 'echo x > src/a.ts', 'printf "%s" x >> .env', 'sort -o a a', 'awk -i inplace 1 a', 'OUT=$(./deploy.sh); echo "$OUT"', 'OUT=$(npm test); echo "$OUT"', 'echo "$(./deploy.sh)"', 'echo `./deploy.sh`', 'echo $(ls $(./gen.sh))', 'for f in $(./gen.sh); do echo $f; done', 'sort-imports.sh', 'date-fix.py --write']) {
    expect([command, workOf('Bash', { command })]).toEqual([command, 'dig'])
  }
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

test('shell separators inside quotes or escapes do not invent commands', () => {
  for (const command of ["printf 'x; npm test'", 'printf "x&& npm test"', "printf 'x|| npm test'", "printf 'x| npm test'", "printf 'x\n npm test'", 'printf x\\; npm test', 'printf "x\\\"; npm test"']) {
    expect(shellKind(command)).toBe('look')
  }
  for (const command of ["printf 'x;' && npm test", 'printf "x;"; npm test', 'printf x\\\n; npm test', 'ls | npm test', 'ls || npm test', "printf 'x\\'; npm test"]) {
    expect(workOf('Bash', { command })).toBe('test')
  }
})

test('heredoc input is data, while real commands after its delimiter still choose the work', () => {
  const commands = [
    "cat <<'AUDIT_TEXT'\nnpm test\nAUDIT_TEXT",
    'cat <<"AUDIT_TEXT"\nnpm test\nAUDIT_TEXT',
    'cat <<\\AUDIT_TEXT\nnpm test\nAUDIT_TEXT',
    "cat <<AU'DIT'_TEXT\nnpm test\nAUDIT_TEXT",
    'cat <<-AUDIT_TEXT\n\tnpm test\n\tAUDIT_TEXT',
    "cat <<'END;TEXT'\nnpm test\nEND;TEXT",
    'cat <<ONE <<TWO\nnpm test\nONE\ngit commit -m fake\nTWO',
  ]
  for (const command of commands) {
    expect(shellKind(command)).toBe('look')
    expect(workOf('Bash', { command })).toBe('look')
    expect(describeTool('Bash', { command }).scene).toBe('torch')
    expect(shellKind(`${command}\nnpm test`)).toBe('test')
    expect(workOf('Bash', { command: `${command}\ngit commit -m real` })).toBe('seal')
  }
})

test('a heredoc marker inside a shell comment does not swallow real commands after the data', () => {
  const command = 'cat <<DATA # documentation mentions <<NOT_A_DOCUMENT\nnpm test\nDATA\nnpm test'
  expect(workOf('Bash', { command })).toBe('test')
})

test('arithmetic bit shifts are not heredocs and keep later test commands visible', () => {
  for (const command of [
    'workers=$((1 << 2))\nnpm test',
    '((workers = 1 << 2)); npm test',
    'workers=$(((1 + 2) << 1))\nnpm test',
    '((workers = (1 << 2)));\ncat <<DATA\ngit commit -m fake\nDATA\nnpm test',
  ]) {
    expect(workOf('Bash', { command })).toBe('test')
    expect(describeTool('Bash', { command }).scene).toBe('test')
  }
})
