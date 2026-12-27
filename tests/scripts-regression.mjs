// Skrypty uruchamiamy z lokalnymi zależnościami: bez modelu i płatnych wywołań.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import vm from 'node:vm'
import zlib from 'node:zlib'
import { spawnSync } from 'node:child_process'
import { builtinModules, createRequire, stripTypeScriptTypes } from 'node:module'
import { ROSTER } from '../hooks/roster.ts'
import { pickScene } from '../orca/worker.ts'

const sourceOf = file => fs.readFileSync(file, 'utf8').replace(/^import .*\n/gmu, '').replace(/\nmain\(\)\.catch[\s\S]*$/u, '')
// Kawałki PNG z kontrolą CRC-32 i piksele z IDAT (8 bitów, RGB, filtr 0 w każdym wierszu).
function decodePng(bytes) {
  assert.deepEqual([...bytes.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'PNG signature')
  const chunks = []
  for (let at = 8; at < bytes.length;) {
    const length = bytes.readUInt32BE(at)
    const body = bytes.subarray(at + 4, at + 8 + length)
    assert.equal(bytes.readUInt32BE(at + 8 + length), zlib.crc32(body) >>> 0, `CRC of ${body.subarray(0, 4)}`)
    chunks.push({ type: body.subarray(0, 4).toString('ascii'), data: body.subarray(4) })
    at += 12 + length
  }
  assert.deepEqual(chunks.map(chunk => chunk.type), ['IHDR', 'IDAT', 'IEND'])
  const header = chunks[0].data
  const width = header.readUInt32BE(0)
  const height = header.readUInt32BE(4)
  assert.deepEqual([...header.subarray(8)], [8, 2, 0, 0, 0], '8-bit RGB, no interlace')
  const raw = zlib.inflateSync(chunks[1].data)
  assert.equal(raw.length, (width * 3 + 1) * height)
  for (let y = 0; y < height; y += 1) assert.equal(raw[y * (width * 3 + 1)], 0, `row ${y} filter`)
  const pixel = (x, y) => [...raw.subarray(y * (width * 3 + 1) + 1 + x * 3, y * (width * 3 + 1) + 4 + x * 3)]
  return { width, height, pixel }
}

test('act sheet writes a valid PNG without external tools on any platform and reports frame violations', async () => {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'krux-script-test-'))
  try {
    const outputs = []
    const logs = []
    const context = vm.createContext({
      Buffer, console: { log: text => logs.push(text) }, process: { platform: 'linux', argv: [], exitCode: 0 },
      mkdtempSync: fs.mkdtempSync, tmpdir: () => scratch, join: path.join, resolve: path.resolve,
      writeFileSync: (file, bytes, options) => { outputs.push(file); fs.writeFileSync(file, bytes, options) },
      crc32: zlib.crc32, deflateSync: zlib.deflateSync,
      // Linux bez `sips`: arkusz nie woła żadnego programu.
      execFileSync: () => assert.fail('act sheet must not run an external tool'),
    })
    for (const file of ['roster', 'stage', 'palette', 'apron']) {
      vm.runInContext(stripTypeScriptTypes(sourceOf(`hooks/${file}.ts`).replaceAll('export ', '')), context)
    }
    vm.runInContext(stripTypeScriptTypes(sourceOf('scripts/act-sheet.ts')), context)
    const stand = vm.runInContext('STAND', context)
    const act = { name: 'a', intro: [], length: 1, loop: () => stand }
    const strips = context.actStrips([act])
    context.sheet(strips, path.join(scratch, 'sheet.png'))
    const [W, H, GAP, SCALE, PER_ROW, PALETTE] = vm.runInContext('[W, H, GAP, SCALE, PER_ROW, PALETTE]', context)
    const image = decodePng(fs.readFileSync(path.join(scratch, 'sheet.png')))
    assert.equal(image.width, PER_ROW * (W + GAP) * SCALE)
    assert.equal(image.height, strips.length * (H + GAP) * SCALE)
    // Pierwsza klatka arkusza piksel w piksel: kolor z palety, puste pole szare, wiersze od góry.
    strips[0][0].forEach((row, y) => [...row].forEach((cell, x) => {
      const hex = PALETTE[cell] ?? '#262626'
      const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
      assert.deepEqual(image.pixel(x * SCALE + SCALE - 1, y * SCALE + SCALE - 1), rgb, `cell ${x},${y} '${cell}'`)
    }))
    context.actsOf = async () => ['a', 'b', 'c'].map(name => ({ ...act, name }))
    await context.main()
    await context.main()
    assert.notEqual(outputs[1], outputs[2], 'default PNG outputs must not share a path')
    assert.equal(decodePng(fs.readFileSync(outputs[1])).width, image.width, 'the default output is a PNG sheet')
    assert.equal(context.process.exitCode, 0, 'valid frames must succeed')
    assert.equal(logs.at(-1), 'Zasady klatek: wszystkie trzymać.')
    context.actsOf = async () => ['a', 'b', 'c'].map(name => ({
      ...act, name, loop: () => stand.map(row => row.replaceAll('b', '.')),
    }))
    await context.main()
    assert.equal(context.process.exitCode, 1, 'a broken frame rule must set the failure exit code')
    assert.match(logs.at(-1), /Złamane zasady \(6\)/u)
    for (const name of ['a', 'b', 'c']) {
      assert.ok(logs.at(-1).includes(`${name} pętla 0: brak fartucha 'b'`))
      assert.ok(logs.at(-1).includes(`${name} pętla 0 (zegar 17): brak fartucha 'b'`))
    }
    assert.equal(fs.existsSync(outputs.at(-1)), true, 'a frame violation must still leave the PNG for inspection')
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true })
  }
})

// `act-sheet.ts` goły node nie wczyta (hooki importują bez rozszerzeń, stąd `npx tsx`),
// więc jego importy sprawdzamy statycznie, bez uruchamiania.
function importSpecifiersOf(script) {
  const source = fs.readFileSync(script, 'utf8')
  const specifiers = new Set()
  for (const pattern of [/^import\b[^'"]*?['"]([^'"]+)['"]/gmu, /(?<![.\w])import\(\s*['"]([^'"]+)['"]/gu]) {
    for (const match of source.matchAll(pattern)) specifiers.add(match[1])
  }
  return [...specifiers]
}

test('act sheet imports resolve: every builtin it names exists and every hook file is in place', () => {
  const script = 'scripts/act-sheet.ts'
  const specifiers = importSpecifiersOf(script)
  assert.ok(specifiers.some(specifier => specifier.startsWith('node:')), 'skrypt musi importować moduły wbudowane')
  assert.ok(specifiers.some(specifier => specifier.startsWith('../hooks/')), 'skrypt musi czytać hooki')
  const require = createRequire(path.resolve(script))
  for (const specifier of specifiers) {
    if (specifier.startsWith('node:')) assert.ok(builtinModules.includes(specifier.slice(5)), `${script}: nie ma wbudowanego modułu ${specifier}`)
    else if (/^\.{1,2}\//u.test(specifier)) assert.ok(fs.existsSync(path.resolve(path.dirname(script), specifier)), `${script}: ${specifier} nie wskazuje pliku`)
    else assert.doesNotThrow(() => require.resolve(specifier), `${script}: pakiet ${specifier} musi się rozwiązywać`)
  }
})

// Prawdziwy register.ts bez importów: podstawione są tylko wartości, które czyta przy ładowaniu.
function registerContext() {
  const context = vm.createContext({
    DEFAULT_MODES: {}, EMPTY_LORE: {}, CALM: {}, EMPTY_CREW: {}, MODES: [], SPEAKER_COLOR: {}, OK_COLOR: '', ALARM_COLOR: '',
    atom: (key, fallback) => ({ ...key, fallback }),
  })
  const source = fs.readFileSync('hooks/register.ts', 'utf8')
    .replace(/^import [\s\S]*?from ['"][^'"]+['"]\n/gmu, '')
    .replace('export const register', 'const register')
  vm.runInContext(stripTypeScriptTypes(source), context)
  return context
}

test('the version and display fields live only in plugin.json, not in the marketplace entry', () => {
  const manifest = JSON.parse(fs.readFileSync('.claude-plugin/plugin.json', 'utf8'))
  const marketplace = JSON.parse(fs.readFileSync('.claude-plugin/marketplace.json', 'utf8'))
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/u)
  // Etykieta w UI; `name` zostaje stały, bo po nim idą instalacje i linie logu (publish.md „Choose a permanent name”).
  assert.equal(manifest.displayName, 'Krux mod')
  assert.equal(manifest.name, 'krux-mod')
  const entry = marketplace.plugins.find(plugin => plugin.name === manifest.name)
  assert.ok(entry)
  // Silnik bierze wersję z plugin.json bez ostrzeżenia (host-marketplace „Release a new version”).
  assert.equal('version' in entry, false)
  // Pola wyświetlane z wpisu przesłaniają plugin.json; przy źródle względnym silnik czyta manifest sam.
  for (const field of ['description', 'author', 'displayName', 'homepage', 'repository', 'license', 'keywords']) assert.equal(field in entry, false, field)
})

function tuiShotFixture(t, steps, interrupt = false) {
  if (process.platform === 'win32') { t.skip('tui-shot requires POSIX pty'); return null }
  const python = fs.existsSync('.venv/bin/python') ? path.resolve('.venv/bin/python') : 'python3'
  const available = spawnSync(python, ['-c', 'import pyte'], { encoding: 'utf8', timeout: 5000 })
  if (available.error || available.status !== 0) { t.skip('tui-shot requires Python with pyte'); return null }
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'krux-tui-cli-test-'))
  t.after(() => fs.rmSync(scratch, { recursive: true, force: true }))
  const probe = String.raw`from pathlib import Path
import json, os, shlex, signal, subprocess, sys, time
script, directory, encoded = sys.argv[1:]
config = json.loads(encoded)
directory = Path(directory)
pidfile, heartbeat = directory / 'pid.json', directory / 'heartbeat'
child = directory / 'child.py'
child.write_text("""from pathlib import Path
import json, os, signal, subprocess, sys, time
signal.signal(signal.SIGHUP, signal.SIG_IGN)
signal.signal(signal.SIGTERM, signal.SIG_IGN)
beat = 'from pathlib import Path; import signal,time; signal.signal(signal.SIGHUP,signal.SIG_IGN); signal.signal(signal.SIGTERM,signal.SIG_IGN); p=Path(' + repr(sys.argv[2]) + '); exec("while True:\\n p.write_text(str(time.monotonic_ns()))\\n time.sleep(0.03)")'
mate = subprocess.Popen([sys.executable, '-c', beat])
Path(sys.argv[1]).write_text(json.dumps({'pid': os.getpid(), 'group': os.getpgrp(), 'mate': mate.pid}))
print('READY', flush=True)
time.sleep(30)
""")
unrelated = subprocess.Popen([sys.executable, '-c', 'import time; time.sleep(30)'], start_new_session=True)
process = None
owned = None
before = None
# Zombie to proces zakończony. dash przy 'sh -c' nie robi exec, więc dziecko jest wnukiem
# tui-shot: po SIGKILL trafia pod PID 1, a ten w kontenerze często zombie nie zbiera.
def alive(pid):
    try: os.kill(pid, 0)
    except ProcessLookupError: return False
    try: return Path(f'/proc/{pid}/stat').read_text().rsplit(')', 1)[1].split()[0] != 'Z'
    except FileNotFoundError: return not Path('/proc/self').exists()
try:
    command = ' '.join(shlex.quote(str(value)) for value in [sys.executable, child, pidfile, heartbeat])
    process = subprocess.Popen([sys.executable, script, '--cmd', command, *config['steps']], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    deadline = time.monotonic() + 3
    while not pidfile.exists() and process.poll() is None and time.monotonic() < deadline:
        time.sleep(0.01)
    if pidfile.exists(): owned = json.loads(pidfile.read_text())
    if config['interrupt'] and process.poll() is None: process.send_signal(getattr(signal, config['interrupt']))
    stdout, stderr = process.communicate(timeout=4)
    before = heartbeat.read_text() if heartbeat.exists() else None
    time.sleep(0.15)
    after = heartbeat.read_text() if heartbeat.exists() else None
    print(json.dumps({'exit': process.returncode, 'stdout': stdout, 'stderr': stderr,
      'childAlive': owned is not None and alive(owned['pid']), 'descendantWorking': before != after,
      'unrelatedAlive': unrelated.poll() is None, 'ownedStarted': owned is not None}))
finally:
    if owned is not None and (alive(owned['pid']) or (heartbeat.exists() and heartbeat.read_text() != before)):
        try: os.killpg(owned['group'], signal.SIGKILL)
        except ProcessLookupError: pass
    if process is not None and process.poll() is None:
        process.kill()
        process.wait()
    unrelated.terminate()
    unrelated.wait()
`
  const run = spawnSync(python, ['-c', probe, path.resolve('scripts/tui-shot.py'), scratch, JSON.stringify({ steps, interrupt })], { encoding: 'utf8', timeout: 10_000 })
  assert.ifError(run.error)
  assert.equal(run.status, 0, run.stderr)
  return JSON.parse(run.stdout)
}

for (const [name, steps, exit, interrupt] of [
  ['shot', ['shot'], 0],
  ['unknown key', ['key:unknown'], 1],
  ['bad regex', ['fg:['], 1],
  ['until timeout', ['until:never:0.01'], 1],
  ['unknown step', ['unknown'], 2],
  ['interrupt', ['wait:30'], null, 'SIGINT'],
  ['termination', ['wait:30'], null, 'SIGTERM'],
  ['hangup', ['wait:30'], null, 'SIGHUP'],
]) {
  test(`tui shot cleans up its own process group after ${name}`, t => {
    const result = tuiShotFixture(t, steps, interrupt ?? false)
    if (result === null) return
    assert.equal(result.ownedStarted, true, result.stderr)
    if (exit === null) assert.notEqual(result.exit, 0)
    else assert.equal(result.exit, exit, result.stderr)
    assert.equal(result.childAlive, false, 'the owned child must be terminated')
    assert.equal(result.descendantWorking, false, 'the owned descendant must stop with the group')
    assert.equal(result.unrelatedAlive, true, 'cleanup must leave an unrelated process alone')
  })
}

test('tui shot starts claude without Remote Control and removes its wrapper', t => {
  if (process.platform === 'win32') { t.skip('tui-shot requires POSIX pty'); return }
  const python = fs.existsSync('.venv/bin/python') ? path.resolve('.venv/bin/python') : 'python3'
  const available = spawnSync(python, ['-c', 'import pyte'], { encoding: 'utf8', timeout: 5000 })
  if (available.error || available.status !== 0) { t.skip('tui-shot requires Python with pyte'); return }
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'krux-tui-claude-test-'))
  t.after(() => fs.rmSync(scratch, { recursive: true, force: true }))
  // Spacja w ścieżce pilnuje cytowania w nakładce.
  const bin = path.join(scratch, 'fake bin')
  const temp = path.join(scratch, 'tmp')
  const seen = path.join(scratch, 'args')
  fs.mkdirSync(bin)
  fs.mkdirSync(temp)
  fs.writeFileSync(path.join(bin, 'claude'), '#!/bin/sh\nprintf "%s\\n" "$@" > "$KRUX_TEST_ARGS"\necho READY\nexec sleep 30\n', { mode: 0o755 })
  const run = spawnSync(python, [path.resolve('scripts/tui-shot.py'), '--cmd', "claude --model haiku 'two words'", 'until:READY:5'], {
    encoding: 'utf8',
    timeout: 10_000,
    env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}`, TMPDIR: temp, KRUX_TEST_ARGS: seen },
  })
  assert.ifError(run.error)
  assert.equal(run.status, 0, run.stdout + run.stderr)
  const [flag, settings, ...rest] = fs.readFileSync(seen, 'utf8').trimEnd().split('\n')
  assert.equal(flag, '--settings')
  assert.deepEqual(JSON.parse(settings), { remoteControlAtStartup: false })
  assert.deepEqual(rest, ['--model', 'haiku', 'two words'], 'the original arguments must pass through unchanged')
  assert.deepEqual(fs.readdirSync(temp), [], 'the temporary wrapper must be removed')
})

const read = file => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
const AGENTS = Object.entries(ROSTER).filter(([, mate]) => mate.agent !== undefined)

// Opisy kumpli siedzą na liście typów narzędzia `Agent` w każdej turze, więc mają budżet. Treść
// pliku to cały prompt kumpla (silnik nie dokłada swojego): bez rodzaju, od celu do luki.
test('mate definitions are short, start from the goal, end with a gap and never edit', () => {
  const skill = read('skills/krux-horda/SKILL.md')
  assert.deepEqual(AGENTS.map(([, mate]) => mate.agent).sort(), ['mlot', 'niuch', 'piryt'])
  assert.deepEqual(fs.readdirSync('agents').sort(), ['mlot.md', 'niuch.md', 'piryt.md'])
  let listing = 0
  const colors = new Set()
  for (const [mate, { agent }] of AGENTS) {
    const text = read(`agents/${agent}.md`)
    const front = text.match(/^---\n([\s\S]*?)\n---\n/u)?.[1]
    assert.ok(front, `${agent}.md bez frontmattera`)
    assert.match(front, new RegExp(`^name: ${agent}$`, 'mu'))
    assert.match(front, new RegExp(`^description: "${mate} z hordy Kruxa\\. .+"$`, 'mu'))
    listing += front.match(/^description: (.+)$/mu)[1].length
    colors.add(front.match(/^color: (red|blue|green|yellow|purple|orange|pink|cyan)$/mu)?.[1])
    const tools = front.match(/^tools: (.+)$/mu)?.[1].split(/,\s*/u) ?? []
    assert.ok(tools.includes('Bash'), `${agent}.md bez listy narzędzi`)
    for (const edit of ['Edit', 'Write', 'NotebookEdit', 'MultiEdit']) assert.ok(!tools.includes(edit), `${agent}: ${edit}`)
    // Zwiad bierze wszystko z zadania; Młot zostaje z CLAUDE.md, bo tam stoją komendy testów.
    assert.equal(/^omitClaudeMd: true$/mu.test(front), agent === 'niuch', `${agent}: omitClaudeMd`)
    assert.match(text, new RegExp(`^Jesteś ${mate},`, 'mu'))
    assert.doesNotMatch(text, /\p{L}(?:łeś|łaś)(?!\p{L})/u, `${agent}.md: forma z rodzajem`)
    assert.match(text.trimEnd().split('\n').at(-1), /^Raport .*na końcu luka/u, `${agent}.md: raport bez luki`)
    assert.ok(skill.includes(`\`krux-mod:${agent}\``), `skill bez krux-mod:${agent}`)
  }
  assert.equal(colors.size, AGENTS.length)
  assert.ok(!colors.has(undefined))
  assert.ok(listing <= 400, `opisy kumpli: ${listing} znaków`)
  // Kumple bez własnego typu też wchodzą na scenę: po imieniu w opisie zadania.
  for (const mate of Object.keys(ROSTER)) assert.ok(skill.includes(mate), `skill bez ${mate}`)
})

// Zestaw `claude plugin test` nie wywoła `ui.fault` wprost, więc hook biegnie tu, na atrapie rejestru.
test('a canvas fault marks only the module that failed, and each place reads its own mark', async () => {
  const context = registerContext()
  const hooks = new Map()
  context.on = (event, ...args) => { hooks.set(event, args.at(-1)); return { catch() {} } }
  vm.runInContext('register(on)', context)
  const logs = []
  let redraws = 0
  const fault = module => hooks.get('ui.fault')({ ui: { log: (text, options) => logs.push([text, options?.to]), invalidate: () => { redraws += 1 } } }, { module, phase: 'load', reason: 'boom' }, async () => ({}))
  assert.deepEqual(await fault('hooks/mine.ts'), {})
  assert.deepEqual(Array.from(vm.runInContext('[...faulted]', context)), ['mine.ts'])
  await fault('hooks/forge.ts')
  assert.deepEqual(Array.from(vm.runInContext('[...faulted]', context)), ['mine.ts', 'forge.ts'])
  assert.deepEqual(logs[0], ['płótno hooks/mine.ts (load): boom', 'debug'])
  // Silnik rysuje od nowa tylko miejsce awarii. Po szybie i spacerze Krux zmienia miejsce, więc rysuje się wszystko.
  assert.equal(redraws, 0)
  await fault('hooks/shaft.ts')
  assert.equal(redraws, 1)
  await fault('hooks/spacer.ts')
  assert.equal(redraws, 2)
  // Pas i panel `/krux` rysuje forge.ts, panel Kopalni mine.ts, kopalnię pod terminalem
  // underlay.ts, szyb shaft.ts, spacer spacer.ts; każde miejsce sprawdza swój plik.
  const source = read('hooks/register.ts')
  const uses = [...source.matchAll(/module: '\.\/(\w+\.ts)'/gu)].map(match => match[1]).filter(module => module !== 'kopalnia.ts').sort()
  const guards = [...source.matchAll(/faulted\.has\('(\w+\.ts)'\)/gu)].map(match => match[1]).sort()
  assert.deepEqual(uses, ['forge.ts', 'forge.ts', 'mine.ts', 'shaft.ts', 'spacer.ts', 'underlay.ts'])
  assert.deepEqual(guards, uses)
})

// Audyt wykopał duplikaty kolorów stanów i Morry (#5b9bd5 dwa razy, #3fb950 i #e0322b po dwa):
// każdy hex ma jedno źródło, dokumentacja w hooks/CLAUDE.md zostaje dosłowna i nie liczy się.
// Razem z hooks/acts/ i bez wielkości liter: '#3FB950' to ta sama kopia.
test('each UI colour lives in its single source file, not in a third place under hooks/', () => {
  const homes = { '5b9bd5': 'palette.ts', '3fb950': 'sprites.ts', e0322b: 'palette.ts' }
  for (const file of fs.readdirSync('hooks', { recursive: true })) {
    if (!file.endsWith('.ts')) continue
    const text = fs.readFileSync(path.join('hooks', file), 'utf8').toLowerCase()
    for (const [hex, home] of Object.entries(homes)) {
      if (file !== home) assert.ok(!text.includes(hex), `${hex} poza hooks/${home}: hooks/${file}`)
    }
  }
})

// Model kopiuje powierzchnię przykładów, więc teksty do promptu zamykają cytat jednym znakiem: ASCII.
test('every text that reaches a model closes its quotes with the plain ASCII character', () => {
  for (const file of ['voice/persona.md', 'agents/niuch.md', 'agents/piryt.md', 'agents/mlot.md', 'skills/krux-horda/SKILL.md']) {
    const bad = read(file).split('\n').findIndex(line => /[”“«»]/u.test(line))
    assert.equal(bad, -1, `${file}:${bad + 1}: cudzysłów spoza ASCII`)
  }
})

// Persona stoi w prompcie systemowym każdej tury: miejsce na zasady, nie na powieść. Para „Robak”
// z bezokolicznikiem trzyma gramatykę, a pierwszy akapit mówi, że głos nie zmienia roboty.
test('the persona stays short and keeps its grammar pair and its quality rule', () => {
  const persona = read('voice/persona.md').replace(/^---\n[\s\S]*?\n---\n/u, '').trim()
  assert.ok(persona.length <= 4500, `persona: ${persona.length} znaków`)
  assert.match(persona, /„`return` siedzieć w pętli\./u)
  assert.match(persona, /Krux to barwa odpowiedzi, nie jej treść\./u)
  assert.match(persona, /Poprawność, bezpieczeństwo, wymagany format i instrukcje Morry wyprzedzają głos\./u)
  assert.doesNotMatch(persona, /Krux (?:już )?sprawdzić/u, 'gotowe zdanie o sprawdzeniu')
})

// Typy silnika w `.claude-plugin/types/` powstają dopiero po `claude --plugin-dir .`. Bez nich
// `extends` się nie czyta, a tsc z domyślnymi opcjami pisał .js obok każdego .ts w katalogu pluginu.
test('tsconfig never emits JavaScript, even before the engine writes its types', () => {
  const config = JSON.parse(fs.readFileSync('tsconfig.json', 'utf8'))
  assert.equal(config.extends, './.claude-plugin/types/tsconfig.json')
  assert.equal(config.compilerOptions?.noEmit, true)
})

// O Morrze i o kumplach bez rodzaju: model kopiuje powierzchnię przykładów, więc
// „Grom wygonić go” w przykładzie persony ciągnął zaimki z rodzajem także do Ochry.
test('persona examples name Morra and the mates without a gendered pronoun', () => {
  const lines = fs.readFileSync('voice/persona.md', 'utf8').split('\n')
  const names = new RegExp(`(?<!\\p{L})(?:Morr\\p{L}*|${Object.values(ROSTER).map(mate => mate.pattern.source.replace(/^\(\?<!\\p\{L\}\)|\(\?!\\p\{L\}\)$/gu, '')).join('|')})(?!\\p{L})`, 'u')
  const pronoun = /(?<!\p{L})(?:go|mu|jego|jej|ją|niego|niej|nim|nią|on|ona)(?!\p{L})/u
  lines.forEach((line, at) => {
    if (line.startsWith('Krux:') && names.test(line)) assert.doesNotMatch(line, pronoun, `voice/persona.md:${at + 1}`)
  })
})

test('of the scene files of one Orca session the panel takes the one still being written', () => {
  const scene = (session, at, more = {}) => ({ session, orcaSession: 'orca-1', at, working: false, ended: false, ...more })
  const picked = (scenes, last = 'orca-1') => pickScene(scenes, last, new Set(['orca-1']))?.session
  // Po `/clear` bez zakończenia (padnięta sesja) zostają dwa żywe pliki, w dowolnej kolejności na dysku.
  assert.equal(picked([scene('old', 1), scene('new', 9)]), 'new')
  assert.equal(picked([scene('new', 9), scene('old', 1)]), 'new')
  assert.equal(picked([scene('old', 1), scene('new', 9, { ended: true })]), 'old')
  // Bez wskazanej sesji najpierw pracująca, dopiero potem najnowsza.
  assert.equal(picked([scene('new', 9), scene('busy', 1, { working: true })], null), 'busy')
  assert.equal(picked([scene('old', 1), scene('new', 9)], null), 'new')
})
