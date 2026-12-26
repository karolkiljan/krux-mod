import { localDate, MINUTE, toLocal } from './czas.js'

const HALF_HOUR = 30 * MINUTE

function isPeak(ms) {
  const { hour, weekday } = toLocal(ms)
  return weekday >= 6 || hour > 18
}

export function price({ start, end }, { halfHour, peakPercent = 0, dailyCap, memberPercent = 0 }, { isMember = false } = {}) {
  const perDay = new Map()
  for (let at = start; at < end; at += HALF_HOUR) {
    const cost = isPeak(at) ? (halfHour * (100 + peakPercent)) / 100 : halfHour
    const day = localDate(at)
    perDay.set(day, (perDay.get(day) ?? 0) + cost)
  }

  let total = 0
  for (const sum of perDay.values()) total += dailyCap === undefined ? sum : Math.min(sum, dailyCap)
  return isMember ? Math.floor((total * (100 - memberPercent)) / 100) : total
}
