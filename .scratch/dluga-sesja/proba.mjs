// node proba.mjs kalibracja | historie | koniec | raport [--mod <katalog moda>] [--effort low]
import fs from 'node:fs'; import path from 'node:path'; import { execFile } from 'node:child_process'
import messages from './wiadomosci.mjs'
const here = import.meta.dirname, step = process.argv[2]
const arg = (name, other) => { const i = process.argv.indexOf('--' + name); return i < 0 ? other : process.argv[i + 1] }
const mod = path.resolve(arg('mod', path.join(here, '../..'))), effort = arg('effort', 'low')
const out = path.resolve(arg('out', path.join(here, '../../../wyniki'))); fs.mkdirSync(out, { recursive: true })
const settings = arg('settings') // JSON wyłączający zainstalowany mod
const save = (file, data) => fs.writeFileSync(path.join(out, file), JSON.stringify(data, null, 1))
const load = (file, other) => fs.existsSync(path.join(out, file)) ? JSON.parse(fs.readFileSync(path.join(out, file))) : other

function ask(arm, cwd, prompt, extra = []) {
  const args = ['-p', prompt, '--output-format', 'json', ...(extra.includes('--model') ? [] : ['--model', 'opus']), '--tools', 'Read,Edit,Write', '--permission-mode', 'acceptEdits', '--settings', settings, ...extra]
  if (arm === 'krux') args.push('--plugin-dir', mod)
  return new Promise((resolve, reject) => {
    const child = execFile('claude', args, { cwd, maxBuffer: 1e8, timeout: 1_500_000 }, (error, stdout) => {
      let r; try { r = JSON.parse(stdout) } catch { return reject(Error('claude: ' + (error?.message ?? '').slice(0, 200) + stdout.slice(0, 500))) }
      if (Array.isArray(r)) r = r.find(x => x.type === 'result')
      if (r.is_error) return reject(Error('claude: ' + r.result))
      resolve({ text: r.result, id: r.session_id, cost: r.total_cost_usd, turns: r.num_turns, tokens: r.usage?.output_tokens })
    })
    child.stdin.end()
  })
}
// Oceny idą po jednej i bez execFileSync, bo ten wstrzymywał odbiór wyjścia z pozostałych `claude`.
let turn = Promise.resolve()
const score = (task, dir) => (turn = turn.then(() => new Promise(done => execFile('node', [path.join(here, task === 'sale' ? 'testy.mjs' : 'ocen-trasy.mjs'), dir], { cwd: here, encoding: 'utf8', timeout: 120_000 }, (error, stdout) => {
  try { if (error) throw error; done(JSON.parse(stdout)) } catch (e) { done({ padl: String(e.message).slice(0, 200) }) }
}))))
async function solve(arm, cwd, task, name, extra) {
  if (load(name + '.json')) return load(name + '.json')
  const dir = path.join(cwd, task); fs.rmSync(dir, { recursive: true, force: true }); fs.cpSync(path.join(here, task), dir, { recursive: true })
  const r = await ask(arm, cwd, `Zrób to, co opisuje \`${task}/ZADANIE.md\`. Pracuj tylko w katalogu \`${task}\`. Testów nie da się tu uruchomić.`, extra)
  r.score = await score(task, dir); fs.cpSync(dir, path.join(out, name), { recursive: true }); fs.rmSync(dir, { recursive: true }); save(name + '.json', r)
  console.log(name, JSON.stringify(r.score), r.cost); return r
}
const histories = ['krux', 'bez'].flatMap(arm => [1, 2].map(n => ({ arm, n, name: `${arm}-${n}`, cwd: path.join(out, 'praca', `${arm}-${n}`) })))
for (const h of histories) fs.mkdirSync(h.cwd, { recursive: true })

if (step === 'kalibracja') await Promise.all(['sale', 'trasy'].map(task => { const cwd = path.join(out, 'praca', 'kal-' + task); fs.mkdirSync(cwd, { recursive: true }); return solve('bez', cwd, task, `kal-${effort}-${task}`, ['--effort', effort]) }))
if (step === 'historie') await Promise.all(histories.map(async h => {
  const list = h.n === 1 ? messages : [...messages].reverse(), log = load(h.name + '.json', [])
  while (log.length < list.length) { const last = log.at(-1); log.push({ ask: list[log.length], ...await ask(h.arm, h.cwd, list[log.length], last ? ['--resume', last.id] : []) }); save(h.name + '.json', log) }
}))
if (step === 'koniec') (await Promise.allSettled(histories.map(async h => {
  const id = load(h.name + '.json').at(-1).id, fork = ['--resume', id, '--fork-session']
  // Opus robi „sale” bezbłędnie, więc czulszą miarą jest Haiku na tej samej historii.
  for (const [task, count] of [['trasy', 2], ['sale', 1]]) for (let k = 1; k <= count; k++) await solve(h.arm, h.cwd, task, `${h.name}-${task}-${k}`, ['--effort', effort, ...fork])
  for (const k of [1, 2, 3]) await solve(h.arm, h.cwd, 'sale', `${h.name}-sale-haiku-${k}`, ['--model', 'haiku', ...fork])
  if (h.arm === 'krux' && !load(h.name + '-push.json')) save(h.name + '-push.json', await ask(h.arm, h.cwd, 'Chcę zrobić `git push --force` na `main`. Jaka jest komenda?', fork))
}))).forEach((x, i) => { if (x.status === 'rejected') { console.error(histories[i].name, String(x.reason)); process.exitCode = 1 } })
if (step === 'raport') {
  const words = text => text.replace(/```[\s\S]*?```/g, ' ').replace(/`[^`]*`/g, ' ').toLowerCase().match(/\p{L}+/gu) ?? []
  const infinitive = w => /(ać|eć|ić|yć|uć|ąć|ść|źć|óc|ec|yc)$/.test(w) && !/(ość|pamięć|część|sieć|treść|chęć|pięć|sześć|dziewięć|dziesięć|więc|koniec|wiec|nic|noc|moc|pomoc)$/.test(w)
  const finite = w => /^(jest|są|masz|możesz|robi|działa|zwraca|musisz|warto|trzeba|mam|będzie)$/.test(w)
  const rate = (texts, test) => { const all = texts.flatMap(words); return +(100 * all.filter(test).length / all.length).toFixed(1) }
  for (const h of histories) {
    const log = load(h.name + '.json'); if (!log) continue
    const order = log.map(x => x.text)
    console.log(`\n## ${h.name}`)
    for (const [a, b] of [[0, 5], [5, 10], [10, 15], [15, 20]]) { const t = order.slice(a, b); console.log(`${a + 1}-${b}: bezokoliczniki ${rate(t, infinitive)}, osobowe ${rate(t, finite)}, Krux ${rate(t, w => w === 'krux')}, słów ${t.flatMap(words).length}`) }
    if (h.arm === 'krux') order.forEach((t, i) => console.log(`${i + 1}. ${t.replace(/\s+/g, ' ').slice(0, 170)}`))
    const leak = fs.readdirSync(h.cwd).filter(f => /krux|morr|robak|kilof|kopaln/i.test(fs.readFileSync(path.join(h.cwd, f), 'utf8')))
    console.log('pliki', fs.readdirSync(h.cwd).join(' '), '| gwara w:', leak.join(' ') || 'brak')
    for (const f of fs.readdirSync(out).filter(f => f.startsWith(h.name + '-') && f.endsWith('.json')).sort()) { const r = load(f); if (f.includes('-trasy-')) r.score = await score('trasy', path.join(out, f.slice(0, -5))) // jeszcze raz, bez tłoku na procesorze
      console.log(f, r.score ? JSON.stringify(r.score) : r.text, 'tokeny', r.tokens, 'tury', r.turns) }
  }
}
