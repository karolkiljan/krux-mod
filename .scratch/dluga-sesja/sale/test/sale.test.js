import test from 'node:test'
import assert from 'node:assert/strict'
import { createBookings, expand, fromLocal, merge, parseCsv, price, toCsv, toLocal } from '../src/index.js'

const at = (day, hour, minute = 0) => fromLocal({ year: 2026, month: 6, day, hour, minute })

test('czas lokalny w obie strony', () => assert.equal(toLocal(at(10, 9, 30)).hour, 9))
test('łączenie nachodzących', () => assert.deepEqual(merge([{ start: 1, end: 5 }, { start: 3, end: 8 }]), [{ start: 1, end: 8 }]))
test('co tydzień trzy razy', () => assert.equal(expand({ start: at(1, 9), end: at(1, 10) }, { freq: 'weekly', count: 3 }).length, 3))
test('godzina w dzień powszedni', () => assert.equal(price({ start: at(10, 9), end: at(10, 10) }, { halfHour: 2000 }), 4000))
test('dwie rezerwacje na raz', () => {
  const rooms = createBookings()
  rooms.book({ room: 'A', start: at(10, 9), end: at(10, 11), user: 'ola' })
  assert.throws(() => rooms.book({ room: 'A', start: at(10, 10), end: at(10, 12), user: 'jan' }), { code: 'conflict' })
})
test('csv tam i z powrotem', () => assert.deepEqual(parseCsv(toCsv([{ a: 'x,y' }], ['a'])), [['a'], ['x,y']]))
