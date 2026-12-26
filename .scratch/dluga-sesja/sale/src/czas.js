const format = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Europe/Warsaw',
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  weekday: 'short',
})
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const MINUTE = 60_000
export const HOUR = 60 * MINUTE

export function toLocal(ms) {
  const parts = Object.fromEntries(format.formatToParts(ms).map(part => [part.type, part.value]))
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    weekday: WEEKDAYS.indexOf(parts.weekday) + 1,
  }
}

// O ile czas lokalny wyprzedza UTC w danej chwili.
function offsetAt(ms) {
  const local = toLocal(ms)
  const whole = Math.floor(ms / MINUTE) * MINUTE
  return Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute) - whole
}

export function fromLocal({ year, month, day, hour = 0, minute = 0 }) {
  const wall = Date.UTC(year, month - 1, day, hour, minute)
  const before = offsetAt(wall - 24 * HOUR)
  const after = offsetAt(wall + 24 * HOUR)
  const late = wall - after
  return offsetAt(late) === after ? late : wall - before
}

export function addDays(ms, days) {
  const local = toLocal(ms)
  return fromLocal({ ...local, day: local.day + days })
}

export function localDate(ms) {
  const { year, month, day } = toLocal(ms)
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}
