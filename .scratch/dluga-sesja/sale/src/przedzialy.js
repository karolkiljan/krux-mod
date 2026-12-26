import { MINUTE } from './czas.js'

export function overlaps(a, b) {
  return a.start < b.end && b.start < a.end
}

export function merge(list) {
  const merged = []
  for (const { start, end } of [...list].sort((a, b) => a.start - b.start)) {
    const last = merged.at(-1)
    if (last && start < last.end) last.end = end
    else merged.push({ start, end })
  }
  return merged
}

export function subtract(base, holes) {
  const left = []
  let from = base.start
  for (const hole of merge(holes)) {
    if (hole.end <= base.start) continue
    if (hole.start > from) left.push({ start: from, end: hole.start })
    from = Math.max(from, hole.end)
  }
  if (from < base.end) left.push({ start: from, end: base.end })
  return left
}

export function freeSlots(day, busy, minutes) {
  return subtract(day, busy).filter(slot => slot.end - slot.start > minutes * MINUTE)
}
