// Krux poza kuźnią w drobnych znakach (`octant.ts`): stójka, marsz, skok, siedzenie, drzemka i drabina.
// Bez narzędzi i mebli, więc inaczej niż `fine.ts` rysuje pozę wprost, nie z dawnej klatki.
// Szerokość 16 drobnych pikseli, dół rysunku to stopy. Czyste funkcje, bez `$`.

import { headRows } from './fine'
import type { Head } from './fine'

export const FINE_ORC_W = 16

export type FineStance = 'apart' | 'together' | 'leap' | 'sit'

// Tułów pod głową: ręce po bokach, fartuch z klamrą i nogi.
const BODIES: Readonly<Record<FineStance, readonly string[]>> = {
  apart: ['...gbbbbbbbbg...', '..ggbbbbbbbbgg..', '.gggbbbbbbbbggg.', '.gggbbbbbbbbggg.', '.gg.bbyyyybb.gg.', '....bb....bb....', '....22....22....', '....22....22....'],
  together: ['...gbbbbbbbbg...', '..ggbbbbbbbbgg..', '.gggbbbbbbbbggg.', '.gggbbbbbbbbggg.', '.gg.bbyyyybb.gg.', '......2222......', '......2222......', '......2222......'],
  // W locie: ręce w bok, nogi podkulone.
  leap: ['gg.gbbbbbbbbg.gg', 'ggggbbbbbbbbgggg', '.gggbbbbbbbbggg.', '....bbbbbbbb....', '....bbyyyybb....', '..22bb....bb22..', '..22........22..', '................'],
  // Siedzi: brzuch, ręce na kolanach, a przed nim podeszwy.
  sit: ['..ggbbbbbbbbgg..', '.gggbbbbbbbbggg.', '.ggg222bb222ggg.', '..gg222bb222gg..'],
}

export function fineStance(stance: FineStance, head: Omit<Head, 'face'>): string[] {
  return [...headRows({ ...head, face: 'Krux' }), ...BODIES[stance]]
}

// Na drabinie tyłem do okna: raz wyżej jedna ręka, raz druga. Wspina się co pół komórki, więc dwa
// kolory w komórce muszą się zgadzać także po zsunięciu rysunku o dwa piksele.
const REACH = [
  '.gg...1111......',
  '.gg.gg1111gg....',
  '.gg.gggggggg....',
  '.gg.gggggggg.gg.',
  '.gggggggggggggg.',
  '.ggggggggggggg..',
  '..gggggggggggg..',
  '....gggggggg....',
  '..ggbbggggbbgg..',
  '...ggbbggbbggg..',
  '...gbbbbbbbbggg.',
  '...gbbbbbbbb.gg.',
  '....bbbbbb22.gg.',
  '....bbb..b22....',
  '....22..........',
  '....22..........',
] as const

export function fineClimb(step: number): string[] {
  return step % 2 === 0 ? [...REACH] : REACH.map(row => [...row].reverse().join(''))
}
