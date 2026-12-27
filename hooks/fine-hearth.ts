// Palenisko pasa w drobnej siatce, na tym samym miejscu i tak szerokie jak `HEARTH`. Żar i dym
// zna tylko panel `/krux`, a ten zostaje przy dawnym rysunku.

import { overlay } from './octant'
import { noise } from './stage'

const LINTEL = ['KKKKKKKKKKKKKKKKKKKK', 'KKKKKKKKKKKKKKKKKKKK', 'kkkkkkkkkkkkkkkkkkkk', 'kkkkkkkkkkkkkkkkkkkk']
const SIDES = ['kk................kk', 'Kk................kK', 'Kk................kK', 'kk................kk']
const BASE = ['cckkkkcckkkkcckkkkcc', 'kkkkkkkkkkkkkkkkkkkk', 'kkcckkkkcckkkkcckkkk', 'kkkkkkkkkkkkkkkkkkkk']
export const FINE_HEARTH_H = 16

// Wysokość języka w każdej kolumnie komórek: środek ognia wyżej niż brzegi.
const TONGUES = [2, 5, 7, 6, 5, 7, 5, 3]

// Ogień w drobnych pikselach, 16 × 8: czerwony brzeg, pomarańczowy język, żółte jądro u dołu.
function flames(frame: number): string[] {
  const rows = Array.from({ length: 8 }, () => Array.from({ length: 16 }, (): string => '.'))
  TONGUES.forEach((tall, cx) => {
    const edge = cx === 0 || cx === 7
    const n = noise(frame, cx, 5)
    const height = Math.max(2, Math.min(8, tall + Math.floor(n * 4) - 2))
    // Jądro wypełnia dolną komórkę po brzegi: żółty i pomarańczowy to już dwa kolory.
    const core = !edge && height >= 4 ? 1 + Math.floor(noise(frame, cx, 7) * 3) : 0
    for (const dx of [0, 1]) {
      const top = height - (dx === (frame + cx) % 2 ? 1 : 0)
      for (let up = 0; up < 8; up += 1) {
        if (up >= Math.max(top, core > 0 ? 4 : 0)) continue
        rows[7 - up]![cx * 2 + dx] = edge ? 'R' : up < core ? 'y' : 'o'
      }
    }
  })
  return rows.map(row => row.join(''))
}

// Niskie palenisko nie ma progu: ogień stoi na podłodze.
export function fineHearth(frame: number, short = false): string[] {
  // Nadproże, boki i próg z kamienia; ogień siedzi w dwóch wierszach komórek między nimi.
  return overlay([...LINTEL, ...SIDES, ...SIDES, ...(short ? [] : BASE)], flames(frame), 2, 4)
}
