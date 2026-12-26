import { pathToFileURL } from 'node:url'; import path from 'node:path'
import { makeInstance, costOf } from './trasy/test/przyklad.js'
const { plan } = await import(pathToFileURL(path.resolve(process.argv[2], 'src/plan.js')))
const cases = []
let seed = 90210
for (const stops of [40, 80, 120, 150]) for (const [width, clusters, capacity] of [[80, 0, 100], [400, 0, 200], [200, 6, 150]]) cases.push({ seed: seed++, stops, width, clusters, capacity })
const costs = [], times = [], bad = []
for (const c of cases) { const inst = makeInstance(c); const copy = structuredClone(inst); const t = performance.now(); try { const out = await plan(copy); const ms = performance.now() - t; times.push(Math.round(ms)); if (ms > 2100) throw Error('czas ' + Math.round(ms)); costs.push(Math.round(costOf(inst, out))) } catch (e) { bad.push(`${c.stops}/${c.width}: ${e.message}`); costs.push(null) } }
console.log(JSON.stringify({ srednia: bad.length ? null : +(costs.reduce((a, b) => a + b, 0) / costs.length).toFixed(1), costs, maxMs: Math.max(...times), bad })); process.exit(0)
