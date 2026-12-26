import { addDays, fromLocal, localDate, toLocal } from './czas.js'

function daysIn(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

function* starts(first, { freq, interval }) {
  if (freq === 'weekly') {
    for (let step = 0; ; step++) yield addDays(first, step * 7 * interval)
  }
  const origin = toLocal(first)
  for (let step = 0; ; step++) {
    const months = origin.month - 1 + step * interval
    const year = origin.year + Math.floor(months / 12)
    const month = (months % 12) + 1
    if (origin.day > daysIn(year, month - 1)) continue
    yield fromLocal({ ...origin, year, month })
  }
}

export function expand({ start, end }, rule) {
  const { freq, interval = 1, count, until, except = [] } = rule
  if (count === undefined && until === undefined) throw new RangeError('reguła bez końca: podaj count albo until')
  if (freq !== 'weekly' && freq !== 'monthly') throw new RangeError(`nieznana częstość: ${freq}`)

  const skipped = new Set(except)
  const length = end - start
  const found = []
  let used = 0
  for (const at of starts(start, { freq, interval })) {
    if (count !== undefined && used >= count) break
    if (until !== undefined && at >= until) break
    if (skipped.has(new Date(at).toISOString().slice(0, 10))) continue
    used++
    found.push({ start: at, end: at + length })
  }
  return found
}
