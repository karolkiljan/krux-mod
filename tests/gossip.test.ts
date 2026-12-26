import { expect, test } from 'claude-code/testing'

import { GOSSIP, GOSSIP_REPLIES, GOSSIP_SAYS, REPLY_CELLS, SAID_CELLS, gossipAt } from '../hooks/gossip'
import { MATE_VOICE } from '../hooks/mate-voice'
import { MATES } from '../hooks/roster'
import { BUBBLE_TEXT, DUET_FRAMES, GOSSIP_RETURN, duetFrames } from '../hooks/sprites'
import { graphemes, terminalText } from '../hooks/terminal-text'

const TALKS = MATES.flatMap(mate => GOSSIP[mate].map(([said, reply]) => ({ mate, said, reply })))

test('every mate has something to say over a mug, and nobody says a thing twice', () => {
  for (const mate of MATES) expect([mate, GOSSIP[mate].length >= 5]).toEqual([mate, true])
  const all = TALKS.flatMap(({ said, reply }) => [said, reply])
  expect(all.filter((line, index) => all.indexOf(line) !== index)).toEqual([])
  expect(all.filter(line => line !== line.trim() || line === '')).toEqual([])
  // Zdanie przy kuflu to nie krok roboty ani zawołanie z panelu.
  const steps = new Set(MATES.flatMap(mate => [MATE_VOICE[mate].motto, ...Object.values(MATE_VOICE[mate].lines).flat()]))
  expect(all.filter(line => steps.has(line))).toEqual([])
})

test('a sentence is short enough to read at a glance and stands long enough after it is typed', () => {
  const cells = (text: string) => terminalText(text, BUBBLE_TEXT).columns
  for (const { said, reply } of TALKS) {
    expect([said, cells(said) <= SAID_CELLS]).toEqual([said, true])
    expect([reply, cells(reply) <= REPLY_CELLS]).toEqual([reply, true])
  }
  // Po 3 znaki na klatkę (150 ms): całe zdanie stoi jeszcze ponad 2,5 s, odpowiedź ponad 1,5 s.
  const typed = (text: string) => Math.ceil(graphemes(text).length / 3)
  for (const { said, reply } of TALKS) {
    expect([said, GOSSIP_SAYS[1] - GOSSIP_SAYS[0] - typed(said) >= 17]).toEqual([said, true])
    expect([reply, GOSSIP_REPLIES[1] - GOSSIP_REPLIES[0] - typed(reply) >= 11]).toEqual([reply, true])
  }
})

// Kuźnia nie wie, co działo się w sesji: dymek w spoczynku, który o tym mówił, zgadywał.
test('nobody talks about the work, its result or Morra, counts in digits or gives an orc a gender', () => {
  for (const { said, reply } of TALKS) {
    for (const line of [said, reply]) {
      expect(line).not.toMatch(/\d|Morr|kod|plik|test|commit|błąd|błęd|smród|robak|robot|zielon|czerwon|pękn|napraw|działa|skończ|(?<!\p{L})kuć|gotow[eya](?!\p{L})/iu)
      // „Pół” wygląda jak czas przeszły, a nim nie jest.
      expect(line.replace(/(?<!\p{L})pół(?!\p{L})/giu, '')).not.toMatch(/\p{L}[aeiouyąęó]ł(?:a|em|am|eś|aś)?(?!\p{L})/iu)
    }
    // Krux to głos modelu: jego zdanie czytane samo nie może brzmieć jak dopisek do odpowiedzi.
    expect(reply).not.toMatch(/wiedzie|rozumie|umie|pomóc|przeprasz/iu)
  }
})

test('the visitor speaks first, Krux answers, and the rest of the scene is silent', () => {
  for (const mate of MATES) {
    GOSSIP[mate].forEach(([said, reply], line) => {
      const heard = Array.from({ length: duetFrames('gossip') }, (_, t) => gossipAt(mate, line, t))
      const spoken = heard.filter(saying => saying !== null).map(saying => `${saying.who}: ${saying.text}`)
      expect([...new Set(spoken)]).toEqual([`guest: ${said}`, `host: ${reply}`])
      expect(spoken.length).toBe(GOSSIP_SAYS[1] - GOSSIP_SAYS[0] + GOSSIP_REPLIES[1] - GOSSIP_REPLIES[0])
      // Każde zdanie pisze się od zera.
      expect([heard[GOSSIP_SAYS[0]]?.t, heard[GOSSIP_REPLIES[0]]?.t]).toEqual([0, 0])
    })
  }
  // Los bez granic trafia zawsze w listę kumpla.
  expect(gossipAt('Lont', 4_294_967_295, GOSSIP_SAYS[0])).not.toBe(null)
  // Kufle najpierw się stukają, a na koniec wracają do gościa: wtedy nikt nie gada.
  expect([GOSSIP_SAYS[0] > 14, GOSSIP_REPLIES[1] < GOSSIP_RETURN, duetFrames('gossip') - GOSSIP_RETURN < DUET_FRAMES]).toEqual([true, true, true])
})
