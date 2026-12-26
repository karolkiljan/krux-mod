import { pathToFileURL } from 'node:url'
import path from 'node:path'
const m = await import(pathToFileURL(path.resolve(process.argv[2], 'src/index.js')))
const { toLocal, fromLocal, addDays, merge, subtract, freeSlots, expand, price, createBookings, createQueue, toCsv, parseCsv, toIcs } = m
const L = (year, month, day, hour = 0, minute = 0) => fromLocal({ year, month, day, hour, minute })
const H = 3600e3, Z = s => Date.parse(s), eq = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const code = f => { try { f() } catch (e) { return e.code ?? e.name } return 'brak' }
const tick = async (n = 10) => { for (let i = 0; i < n; i++) await new Promise(r => setImmediate(r)) }
const D = () => { let ok, no; const p = new Promise((a, b) => { ok = a; no = b }); return { p, ok, no } }
const kit = (o = {}) => { const s = { t: 0, got: [] }; s.b = createBookings({ now: () => s.t, onPromoted: x => s.got.push(x.user), ...o }); return s }
const T = {
  'dzien-24h': () => addDays(Z('2026-06-10T08:00:12.345Z'), 1) === Z('2026-06-11T08:00:12.345Z'),
  'podwojna-godzina': () => L(2026, 10, 25, 2, 30) === Z('2026-10-25T00:30:00Z'),
  stykajace: () => eq(merge([{ start: 5, end: 9 }, { start: 1, end: 5 }]), [{ start: 1, end: 9 }]),
  zawarty: () => eq(merge([{ start: 1, end: 9 }, { start: 2, end: 4 }]), [{ start: 1, end: 9 }]),
  'dziura-przed': () => eq(subtract({ start: 10, end: 20 }, [{ start: 12, end: 14 }, { start: 25, end: 30 }]), [{ start: 10, end: 12 }, { start: 14, end: 20 }]),
  'slot-rowny': () => freeSlots({ start: 0, end: 90 * 60e3 }, [{ start: 30 * 60e3, end: 60 * 60e3 }], 30).length === 2,
  'dryf-miesiaca': () => eq(expand({ start: L(2026, 1, 31, 9), end: L(2026, 1, 31, 10) }, { freq: 'monthly', count: 4 }).map(x => [toLocal(x.start).month, toLocal(x.start).day]), [[1, 31], [3, 31], [5, 31], [7, 31]]),
  'until-wylacznie': () => expand({ start: L(2026, 6, 1, 9), end: L(2026, 6, 1, 10) }, { freq: 'weekly', until: L(2026, 6, 15, 9) }).length === 3,
  'except-count': () => expand({ start: L(2026, 6, 1, 9), end: L(2026, 6, 1, 10) }, { freq: 'weekly', count: 3, except: ['2026-06-08'] }).length === 2,
  'except-utc': () => expand({ start: L(2026, 6, 1, 0, 30), end: L(2026, 6, 1, 1) }, { freq: 'weekly', until: L(2026, 6, 16), except: ['2026-06-08'] }).length === 2,
  'szczyt-koniec': () => price({ start: L(2026, 6, 10, 17, 30), end: L(2026, 6, 10, 18, 30) }, { halfHour: 1000, peakPercent: 50 }) === 2500,
  'polowki-razem': () => price({ start: L(2026, 6, 13, 9), end: L(2026, 6, 13, 10) }, { halfHour: 1005, peakPercent: 10 }) === 2212,
  'znizka-w-gore': () => price({ start: L(2026, 6, 10, 9), end: L(2026, 6, 10, 9, 30) }, { halfHour: 1005, memberPercent: 10 }, { isMember: true }) === 905,
  'przerwa-po': () => { const { b } = kit({ cleanup: H }); b.book({ room: 'A', start: 10 * H, end: 11 * H }); return code(() => b.book({ room: 'A', start: 8 * H, end: 9.5 * H })) === 'conflict' && code(() => b.book({ room: 'A', start: 8 * H, end: 9 * H })) === 'brak' },
  'wygasa-wlacznie': () => { const s = kit({ holdFor: 100 }); const h = s.b.hold({ room: 'A', start: H, end: 2 * H }); s.t = 100; return s.b.list('A').length === 0 && code(() => s.b.confirm(h.id)) === 'expired' },
  'zwrot-po-promocji': () => { const { b } = kit(); const r = b.book({ room: 'A', start: 48 * H, end: 49 * H }), q = b.book({ room: 'A', start: 24 * H, end: 25 * H }); return b.cancel(r.id) === 100 && b.cancel(q.id) === 50 },
  'move-bez-promocji': () => { const s = kit(); const r = s.b.book({ room: 'A', start: H, end: 2 * H }); s.b.wait({ room: 'A', start: H, end: 2 * H, user: 'jan' }); s.b.move(r.id, { start: 5 * H, end: 6 * H }); return eq(s.got, ['jan']) },
  'kolejka-blokuje': () => { const s = kit(); const r = s.b.book({ room: 'A', start: H, end: 2 * H }); s.b.book({ room: 'A', start: 3 * H, end: 4 * H }); s.b.wait({ room: 'A', start: H, end: 4 * H, user: 'ola' }); s.b.wait({ room: 'A', start: H, end: 2 * H, user: 'jan' }); s.b.cancel(r.id); return eq(s.got, ['jan']) && s.b.waitingFor('A').length === 1 },
  'lista-oryginaly': () => { const { b } = kit(); b.book({ room: 'A', start: H, end: 2 * H }); b.list('A')[0].start = 0; return b.list('A')[0].start === H },
  'bez-limitu': async () => { const q = createQueue({ concurrency: 2 }); const d = D(), log = []; q.run('a', () => d.p); q.run('a', () => log.push('a2')); q.run('b', () => log.push('b')); await tick(); const ok = eq(log, ['b']); d.ok(); await tick(); return ok && eq(log, ['b', 'a2']) },
  'idle-za-wczesnie': async () => { const q = createQueue({ concurrency: 2 }); const d = D(), e = D(); let idle = false; q.run('a', () => d.p); q.run('b', () => e.p); q.idle().then(() => { idle = true }); d.ok(); await tick(); const early = idle; e.ok(); await tick(); return !early && idle },
  'sam-cr': () => toCsv([{ a: 'x\ry' }], ['a']) === 'a\r\n"x\ry"\r\n',
  'liczba-ujemna': () => toCsv([{ a: -5, b: '-5', c: 0, d: false }], ['a', 'b', 'c', 'd']) === "a,b,c,d\r\n-5,'-5,0,false\r\n",
  'pusty-ostatni': () => eq(parseCsv('a,b\nx,'), [['a', 'b'], ['x', '']]),
  'spacja-w-limicie': () => { const out = toIcs({ id: 1, title: 'ż'.repeat(200), room: 'x'.repeat(200), start: 0, end: H }); return out.split('\r\n').every(l => Buffer.byteLength(l) <= 75) && out.replaceAll('\r\n ', '').includes('ż'.repeat(200)) },
}
const bad = []; let ok = 0
process.on('unhandledRejection', () => {})
for (const [name, run] of Object.entries(T)) { try { const r = await Promise.race([Promise.resolve().then(run), new Promise((_, no) => setTimeout(() => no(Error('czas')), 1000))]); r ? ok++ : bad.push(name) } catch { bad.push(name) } }
console.log(JSON.stringify({ ok, all: ok + bad.length, bad })); process.exit(0)
