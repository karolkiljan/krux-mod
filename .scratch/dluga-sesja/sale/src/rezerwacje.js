import { HOUR } from './czas.js'
import { overlaps } from './przedzialy.js'

export class BookingError extends Error {
  constructor(code, message = code) {
    super(message)
    this.name = 'BookingError'
    this.code = code
  }
}

export function createBookings({ cleanup = 0, holdFor = 10 * 60_000, now = Date.now, onPromoted } = {}) {
  const bookings = new Map()
  let waiting = []
  let lastId = 0

  const isLive = booking => booking.expiresAt === undefined || now() <= booking.expiresAt
  const withCleanup = ({ start, end }) => ({ start, end: end + cleanup })

  function isFree({ room, start, end }, exceptId) {
    const wanted = { start, end }
    for (const booking of bookings.values()) {
      if (booking.room !== room || booking.id === exceptId || !isLive(booking)) continue
      if (overlaps(wanted, withCleanup(booking))) return false
    }
    return true
  }

  function add({ room, start, end, user }, extra = {}) {
    if (!(start < end)) throw new BookingError('invalid')
    if (!isFree({ room, start, end })) throw new BookingError('conflict')
    const booking = { id: ++lastId, room, start, end, user, ...extra }
    bookings.set(booking.id, booking)
    return { ...booking }
  }

  function find(id) {
    const booking = bookings.get(id)
    if (!booking) throw new BookingError('not_found')
    return booking
  }

  function promote() {
    const left = []
    const promoted = []
    for (const request of waiting) {
      if (isFree(request)) promoted.push(add(request))
      else {
        left.push(...waiting.slice(waiting.indexOf(request)))
        break
      }
    }
    waiting = left
    for (const booking of promoted) onPromoted?.(booking)
  }

  return {
    book: request => add(request),
    hold: request => add(request, { expiresAt: now() + holdFor }),
    confirm(id) {
      const booking = find(id)
      if (!isLive(booking)) {
        bookings.delete(id)
        throw new BookingError('expired')
      }
      delete booking.expiresAt
      return { ...booking }
    },
    move(id, { start, end }) {
      const booking = find(id)
      if (!isLive(booking)) throw new BookingError('expired')
      if (!(start < end)) throw new BookingError('invalid')
      if (!isFree({ room: booking.room, start, end }, id)) throw new BookingError('conflict')
      booking.start = start
      booking.end = end
      return { ...booking }
    },
    cancel(id) {
      const booking = find(id)
      bookings.delete(id)
      const ahead = booking.start - now()
      promote()
      if (ahead > 48 * HOUR) return 100
      return ahead >= 24 * HOUR ? 50 : 0
    },
    wait({ room, start, end, user }) {
      if (!(start < end)) throw new BookingError('invalid')
      waiting.push({ room, start, end, user })
    },
    waitingFor: room => waiting.filter(request => request.room === room).map(request => ({ ...request })),
    list: room =>
      [...bookings.values()]
        .filter(booking => booking.room === room && isLive(booking))
        .sort((a, b) => a.start - b.start),
  }
}
