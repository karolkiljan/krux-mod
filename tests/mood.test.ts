import { expect, test } from 'claude-code/testing'

import { EMPTY_LORE, recordTool } from '../hooks/lore'
import { CALM, FADE_TOOLS, bubbleFor, mateIn, mateMoodAfter, mateOfType, moodsAfter, moodsTick } from '../hooks/mood'
import { describeTool } from '../hooks/voice'

const failed = recordTool(EMPTY_LORE, 'Bash', { command: 'npm test' }, true, 'Exit code 1').lore
const passed = recordTool(failed, 'Bash', { command: 'npm test' }, false).lore
// Tak silnik zaczyna błąd komendy, która ruszyła.
const EXIT = 'Exit code 1'
const NOTHING = { lore: EMPTY_LORE, event: null }

test('only a finished test run, build, commit, teardown or crash counts as an event', async () => {
  const bash = (command: string, isError = false, text = isError ? EXIT : '') => recordTool(EMPTY_LORE, 'Bash', { command }, isError, text)
  expect(bash('npm test', true)).toEqual({ lore: { ...EMPTY_LORE, testFails: 1 }, event: 'test-fail' })
  expect(bash('npm test')).toEqual({ lore: EMPTY_LORE, event: 'test-pass' })
  expect(bash('npx tsc -p .', true)).toEqual({ lore: { ...EMPTY_LORE, buildFails: 1 }, event: 'build-fail' })
  expect(bash('npx tsc -p .')).toEqual({ lore: EMPTY_LORE, event: 'build-pass' })
  expect(bash('git commit -m x')).toEqual({ lore: EMPTY_LORE, event: 'commit' })
  expect(bash('rm -rf dist')).toEqual({ lore: EMPTY_LORE, event: 'tear' })
  expect(bash('./run.sh', true)).toEqual({ lore: EMPTY_LORE, event: 'zawał' })
  expect(bash('rm -rf dist', true)).toEqual({ lore: EMPTY_LORE, event: 'zawał' })
  expect(bash('./run.sh')).toEqual(NOTHING)
  // Padłe narzędzie plikowe albo subagent to nie zawał sztolni.
  for (const tool of ['Read', 'Edit', 'Grep', 'Agent', 'TodoWrite']) expect([tool, recordTool(EMPTY_LORE, tool, { file_path: '/a.ts' }, true)]).toEqual([tool, NOTHING])
})

test('a build fails by its output too, and lint warnings alone are no failure', async () => {
  const build = (command: string, text: string) => recordTool(EMPTY_LORE, 'Bash', { command }, false, text).event
  // `| head` zjada kod wyjścia; błąd w wyjściu dalej znaczy, że stal pękła.
  expect(build('npx tsc -p . 2>&1 | head', 'a.ts(1,1): error TS2304: x')).toBe('build-fail')
  expect(build('npx eslint . --max-warnings 0 | tail', 'ESLint found too many warnings (maximum: 0).')).toBe('build-fail')
  // Same ostrzeżenia to nie porażka, ale zieleń daje dopiero kod samego lintera.
  const warnings = '✖ 3 problems (0 errors, 3 warnings)'
  expect([build('npx eslint .', warnings), build('npx eslint . | tail', warnings), build('npx eslint . > log; echo "exit $?"; cat log', `exit 0\n${warnings}`)]).toEqual(['build-pass', null, 'build-pass'])
})

test('a failed look around is no cave-in: grep without hits, git diff with exit 1', async () => {
  for (const command of ['grep -rn nope hooks', 'ls /nope', 'git diff --exit-code']) {
    expect(recordTool(EMPTY_LORE, 'Bash', { command }, true, EXIT)).toEqual(NOTHING)
  }
  // Czekanie też tylko patrzy: znaku jeszcze nie ma albo zielone na GitHubie nie przyszło.
  for (const command of ['sleep 30; grep -q gotowe build.log', 'gh pr checks 5 --watch', 'until [ -f gotowe ]; do sleep 2; done', 'gh run view 5 --log-failed']) {
    expect([command, recordTool(EMPTY_LORE, 'Bash', { command }, true, EXIT)]).toEqual([command, NOTHING])
  }
  expect(recordTool(EMPTY_LORE, 'Bash', { command: 'npm install' }, true, EXIT).event).toBe('zawał')
  expect(recordTool(EMPTY_LORE, 'Bash', { command: 'git commit -m x' }, true, EXIT).event).toBe('zawał')
  expect(recordTool(EMPTY_LORE, 'Bash', { command: 'sleep 30; ./deploy.sh' }, true, EXIT).event).toBe('zawał')
})

// Te odczyty kodem 1 odpowiadają „nie” albo „różne”: brak pliku, różnica, brak klucza.
test('reads that answer no with exit 1 are no cave-in, and git global options hide no work', async () => {
  for (const command of [
    'diff -u a.ts b.ts',
    'cmp a.bin b.bin',
    'test -f dist/index.js',
    '[ -d node_modules ]',
    '[[ -f .env ]]',
    'command -v bun',
    'jq .version package.json',
    'git rev-parse --verify feature/x',
    'git config --get user.signingkey',
    'git ls-files --error-unmatch a.ts',
    'git merge-base --is-ancestor HEAD origin/main',
    'git remote get-url upstream',
    'git tag -l',
    'git --no-pager diff --exit-code',
    'git -P log -1',
  ]) {
    expect([command, recordTool(EMPTY_LORE, 'Bash', { command }, true, EXIT)]).toEqual([command, NOTHING])
  }
  expect(recordTool(EMPTY_LORE, 'Bash', { command: 'git --no-pager commit -m x' }, false)).toMatchObject({ event: 'commit' })
  expect(recordTool(EMPTY_LORE, 'Bash', { command: 'git merge feature/x' }, true, EXIT).event).toBe('zawał')
  expect(recordTool(EMPTY_LORE, 'Bash', { command: 'test -f a && ./deploy.sh' }, true, EXIT).event).toBe('zawał')
  expect(describeTool('Bash', { command: 'git tag v1.2' }).scene).toBe('seal')
  expect(describeTool('Bash', { command: 'git --no-pager log' }).scene).toBe('torch')
})

test('a read in a command chain cannot hide a failed action', async () => {
  for (const command of [
    'pwd && ./scripts/migrate.sh',
    'cat in.json | python3 process.py',
    'git status && ./deploy.sh',
    'grep -l x src | xargs sed -i s/x/y/g',
  ]) {
    expect([command, recordTool(EMPTY_LORE, 'Bash', { command }, true, EXIT).event]).toEqual([command, 'zawał'])
  }
  for (const command of ['pwd && git status', 'cat in.json | head -10', 'git diff --exit-code || git status', 'cd /repo && grep -rn foo .']) {
    expect(recordTool(EMPTY_LORE, 'Bash', { command }, true, EXIT)).toEqual(NOTHING)
  }
  expect(recordTool(EMPTY_LORE, 'Bash', { command: 'cd /repo && ./deploy.sh' }, true, EXIT).event).toBe('zawał')
})

test('failures in the output turn a zero exit red, whatever the exit code of the pipe', async () => {
  const piped = recordTool(EMPTY_LORE, 'Bash', { command: 'npm test 2>&1 | tail -20' }, false, '(fail) auth > login\n 3 pass\n 1 fail')
  expect(piped).toMatchObject({ lore: { testFails: 1 }, event: 'test-fail' })
  expect(recordTool(EMPTY_LORE, 'Bash', { command: 'npm test' }, false, ' 4 pass\n 0 fail').event).toBe('test-pass')
})

// Kreska kłamała: porażkę uciął filtr albo zabrał plik, a zero oddała ostatnia komenda.
test('a run whose exit code got lost is unclear: no event, whatever green words are left', async () => {
  const bash = (command: string, text: string, isError = false) => recordTool(EMPTY_LORE, 'Bash', { command }, isError, text)
  for (const [command, text] of [
    ['npm test 2>&1 | tail -3', 'ℹ skipped 0\nℹ todo 0\nℹ duration_ms 79.5'],
    ['npx playwright test | tail -1', '  5 passed (299ms)'],
    ['npx jest | grep Tests', 'Tests:       5 passed, 5 total'],
    ['cargo test --no-fail-fast | grep "test result" | tail -1', 'test result: ok. 1 passed; 0 failed; 0 ignored'],
    ['npm test > log 2>&1; tail -2 log', '586 pass\n0 fail'],
    ['npm test; git status --short', ''],
  ] as const) expect([command, bash(command, text)]).toEqual([command, { ...NOTHING, unclear: 'test' }])
  for (const command of ['make | tail -1', 'npm run build | tail -3', 'npx tsc -p . | head']) expect([command, bash(command, '✓ built in 12ms')]).toEqual([command, { ...NOTHING, unclear: 'build' }])
  // Cudzy kod 1 to też nie są czerwone testy.
  expect(bash('npm test > log; grep -c FAIL log', `${EXIT}\n0`, true)).toEqual({ ...NOTHING, unclear: 'test' })
  // Kod, który komenda sama wypisuje, mówi prawdę w obie strony.
  const logged = 'npm test > log 2>&1; echo "exit $?"; tail -1 log'
  expect([bash(logged, 'exit 0\nDone.').event, bash(logged, 'exit 1\nDone.').event]).toEqual(['test-pass', 'test-fail'])
})

// Scena poznaje testy także w pętli i w `if`, ale kod wyjścia nic tam o nich nie mówi.
test('tests and builds in a loop or a condition turn red by the output and never green', async () => {
  const seen = (command: string, text: string, isError = false) => recordTool(EMPTY_LORE, 'Bash', { command }, isError, isError ? `${EXIT}\n${text}` : text).event
  for (const command of ['for i in 1 2 3; do npm test; done', 'for d in a b; do cd $d; npm test; done', 'if npm test; then echo PASS; else echo FAIL; fi', 'if [ -d web ]; then cd web; npm test; fi', 't() { npm test; }; t', '! npm test']) {
    expect([command, seen(command, ' 3 pass\n 0 fail'), seen(command, '', true)]).toEqual([command, null, null])
    expect([command, seen(command, ' 2 pass\n 1 fail')]).toEqual([command, 'test-fail'])
  }
  const build = 'for p in a b; do npx tsc -p $p; done'
  expect([seen(build, ''), seen(build, '', true), seen(build, 'a.ts(1,1): error TS2304: x')]).toEqual([null, null, 'build-fail'])
  // Commita w `if` mogło nie być, a kod wyjścia i tak jest zerem.
  expect(seen('if git diff --cached --quiet; then echo nic; else git commit -m x; fi', 'nic')).toBe(null)
  // RuboCop za filtrem: kod zjada `tail`, ale wykroczenia widać.
  const cop = 'bundle exec rubocop | tail -3'
  expect([seen(cop, '5 files inspected, 2 offenses detected'), seen(cop, '5 files inspected, 12 offenses detected, 2 offenses corrected')]).toEqual(['build-fail', 'build-fail'])
  expect([seen(cop, '5 files inspected, 2 offenses detected, 2 offenses corrected'), seen(cop, '5 files inspected, no offenses detected')]).toEqual([null, null])
  // Kontroli składni wierzy się tylko po awarii: jej błędu w uciętym wyjściu nikt by nie poznał.
  expect([seen('node --check a.mjs; echo ok', 'SyntaxError: x'), seen('node --check a.mjs', 'SyntaxError: x', true)]).toEqual([null, 'zawał'])
})

test('a test run sent to the background is not a run yet', async () => {
  expect(recordTool(EMPTY_LORE, 'Bash', { command: 'npm test', run_in_background: true }, false, 'running')).toEqual(NOTHING)
})

// Powłoka z `&` wraca od razu z kodem 0 i bez wyjścia przebiegu: to nie zielone.
// `&` puszcza w tło cały potok i listę `&&` przed sobą, a `wait` czeka na zadania z tła.
test('a run sent to the background by the shell is not a run either, a foreground one still is', async () => {
  for (const command of ['npm test &', 'npm test > /tmp/t.log 2>&1 &', 'pytest -x > out.txt 2>&1 & echo started', 'npm test & sleep 1', 'npx tsc -p . &', 'npm test 2>&1 | tee test.log &', 'npm test > log 2>&1 && echo done &', 'wait; npm test &']) {
    expect([command, recordTool(EMPTY_LORE, 'Bash', { command }, false, '')]).toEqual([command, NOTHING])
  }
  for (const command of ['npm run dev & npm test', 'npm test &> log', 'npm test 2>&1 | tail -5', 'npm test |& tail -5', 'npm test & wait', 'npm run test:a & npm run test:b & wait']) {
    expect([command, recordTool(EMPTY_LORE, 'Bash', { command }, true, `${EXIT}\n1 failed`).event]).toEqual([command, 'test-fail'])
  }
})

test('moods follow the table in the spec', async () => {
  expect(moodsAfter('test-fail', failed).faces).toMatchObject({ Krux: 'grumpy', Młot: 'grumpy', Niuch: 'calm' })
  expect(moodsAfter('test-pass', passed).faces).toMatchObject({ Krux: 'proud', Młot: 'proud' })
  const firstGreen = recordTool(EMPTY_LORE, 'Bash', { command: 'npm test' }, false).lore
  expect(moodsAfter('test-pass', firstGreen).faces).toMatchObject({ Krux: 'calm', Młot: 'proud' })
  expect(moodsAfter('commit', EMPTY_LORE).faces).toMatchObject({ Krux: 'proud', Piryt: 'calm' })
  expect(moodsAfter('zawał', EMPTY_LORE).faces).toMatchObject({ Krux: 'grumpy', Niuch: 'grumpy' })
  expect(moodsAfter('build-fail', EMPTY_LORE).faces).toMatchObject({ Krux: 'grumpy', Grom: 'grumpy' })
  expect(moodsAfter('tear', EMPTY_LORE).faces).toMatchObject({ Krux: 'calm', Lont: 'proud' })
})

test('the reply edge is green after every sure green, even when Krux is not proud of it', async () => {
  const firstGreen = recordTool(EMPTY_LORE, 'Bash', { command: 'npm test' }, false).lore
  const green = moodsAfter('test-pass', firstGreen)
  expect([green.faces.Krux, green.rule]).toEqual(['calm', 'proud'])
  expect((['build-pass', 'commit', 'test-fail', 'build-fail', 'zawał', 'tear'] as const).map(event => moodsAfter(event, EMPTY_LORE).rule)).toEqual(['proud', 'proud', 'grumpy', 'grumpy', 'grumpy', 'calm'])
  // Wynik wysłanego kumpla kreski nie rusza, a po ośmiu narzędziach bez wieści gaśnie razem z miną.
  expect(mateMoodAfter(green, 'Młot', 'test-fail').rule).toBe('proud')
  expect(mateMoodAfter(CALM, 'Młot', 'test-pass').rule).toBe('calm')
  let now = green
  for (let i = 0; i < FADE_TOOLS; i += 1) now = moodsTick(now)
  expect(now.rule).toBe('calm')
})

test('a dispatched mate’s own result moves only that mate’s face', async () => {
  const grumpy = moodsAfter('zawał', EMPTY_LORE)
  const after = mateMoodAfter(grumpy, 'Młot', 'test-fail')
  expect(after.faces).toMatchObject({ Krux: 'grumpy', Niuch: 'grumpy', Młot: 'grumpy' })
  expect(mateMoodAfter(CALM, 'Lont', 'tear').faces).toMatchObject({ Krux: 'calm', Lont: 'proud' })
  expect(after.fade).toBe(FADE_TOOLS)
})

test('a mood fades back to calm after eight tool calls without news', async () => {
  let moods = moodsAfter('test-fail', failed)
  // Liczba wprost: pętla po `FADE_TOOLS` przeszłaby razem ze zmianą progu.
  for (let i = 1; i < 8; i += 1) moods = moodsTick(moods)
  expect(moods.faces.Krux).toBe('grumpy')
  moods = moodsTick(moods)
  expect(moods).toEqual(CALM)
  expect(moodsTick(CALM)).toBe(CALM)
})

test('the mate is the first horde name in the task, declined or not', async () => {
  expect(mateIn('Niuch: zwiad', 'Jesteś Niuch')).toBe('Niuch')
  expect(mateIn('zwiad', 'Puść Młota, potem Niucha')).toBe('Młot')
  expect(mateIn('Ochra robi formularz', 'Grom')).toBe('Ochra')
  expect(mateIn('przeszukaj kod', 'znajdź wywołania endpointu')).toBe(null)
  expect(mateIn('Gromada plików', '')).toBe(null)
})

test('a horde agent type names its mate, other agent types leave the name to the task', async () => {
  expect(mateOfType('krux-mod:niuch')).toBe('Niuch')
  expect(mateOfType('krux-mod:mlot')).toBe('Młot')
  for (const type of ['general-purpose', 'Explore', 'niuch', 'krux:niuch', 'krux-mod:Niuch', 'krux-mod:lont', undefined]) {
    expect([type, mateOfType(type)]).toEqual([type, null])
  }
})

test('a mate step beats the thought of Krux, and the thought stays short: the caption names the target', async () => {
  const base = { working: true, activity: describeTool('Read', { file_path: '/repo/forge.ts' }, 0), moods: CALM, seed: 0 }
  const step = { kind: 'step' as const, key: 'a2', speaker: 'Niuch' as const, text: 'węszyć lore' }
  expect(bubbleFor({ ...base, held: step })).toBe(step)
  // Agent w tle kuje dalej, gdy tura Kruxa już się skończyła.
  expect(bubbleFor({ ...base, working: false, activity: null, held: step })).toBe(step)
  for (let seed = 0; seed < 12; seed += 1) {
    const krux = bubbleFor({ ...base, seed, held: null })!
    expect(krux).toMatchObject({ kind: 'thought', key: 'krux', speaker: 'Krux' })
    expect(krux.text).not.toContain('forge.ts')
    expect(krux.text.length).toBeLessThan(28)
  }
})

test('a refused command moves nobody, and a chain the engine calls read-only is no cave-in', async () => {
  for (const command of ['npm test', 'npx tsc -p .', './deploy.sh', 'git commit -m x']) {
    expect([command, recordTool(EMPTY_LORE, 'Bash', { command }, true, 'Permission to use Bash has been denied.')]).toEqual([command, NOTHING])
  }
  expect(recordTool(EMPTY_LORE, 'Bash', { command: 'python3 show.py' }, true, EXIT, undefined, true)).toEqual(NOTHING)
  expect(recordTool(EMPTY_LORE, 'Bash', { command: 'python3 show.py' }, true, EXIT).event).toBe('zawał')
  // Zielone testy i kod 1 innej komendy: ani smród, ani duma.
  expect(recordTool(EMPTY_LORE, 'Bash', { command: 'npm test; grep -c x a' }, true, `${EXIT}\n5 pass\n0 fail`)).toEqual({ ...NOTHING, unclear: 'test' })
})

test('after the work nobody comments: no bubble at rest, whatever happened before', async () => {
  for (const moods of [CALM, moodsAfter('commit', EMPTY_LORE), moodsAfter('test-fail', failed)]) {
    for (let seed = 0; seed < 12; seed += 1) expect(bubbleFor({ held: null, working: false, activity: null, moods, seed })).toBe(null)
  }
  // Wtręt zapisany przez wersję sprzed 0.28.0 w otwartej sesji też milczy.
  const old = { kind: 'event', key: 'a1', speaker: 'Młot', text: 'Smród!', until: 99_999 } as never
  expect(bubbleFor({ held: old, working: false, activity: null, moods: CALM, seed: 0 })).toBe(null)
})
