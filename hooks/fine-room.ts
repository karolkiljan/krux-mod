// Palenisko i pokój w drobnej siatce. Ściana idzie z obecnego `roomGrid`, więc sprzęt znika z haków,
// drzwi się otwierają i pochodnie reagują tak samo; tu dochodzi tylko drobniejszy rysunek.

import { overlay } from './octant'
import { smooth } from './smooth'
import type { Heat } from './sprites'
import { noise } from './stage'

const LINTEL = ['88888888888888888888', '88888888888888888888', 'kkkkkkkkkkkkkkkkkkkk', 'kkkkkkkkkkkkkkkkkkkk']
const SIDES = ['kk................kk', '8k................k8', '8k................k8', 'kk................kk']
const BASE = ['cckkkkcckkkkcckkkkcc', 'kkkkkkkkkkkkkkkkkkkk', 'kkcckkkkcckkkkcckkkk', 'kkkkkkkkkkkkkkkkkkkk']
export const FINE_HEARTH_W = 20
export const FINE_HEARTH_H = 16

// Wysokość języka w każdej kolumnie komórek: środek ognia wyżej niż brzegi.
const TONGUES = [2, 5, 7, 6, 5, 7, 5, 3]

// Ogień w drobnych pikselach, 16 × 8: czerwony brzeg, pomarańczowy język, żółte jądro u dołu.
function flames(frame: number, heat: Heat): string[] {
  const rows = Array.from({ length: 8 }, () => Array.from({ length: 16 }, (): string => '.'))
  TONGUES.forEach((tall, cx) => {
    const edge = cx === 0 || cx === 7
    const n = noise(frame >> (heat === 'blaze' ? 0 : 2), cx, 5)
    if (heat !== 'blaze') {
      const ember = n < 0.6 ? 'R' : 'o'
      for (const dx of [0, 1]) for (const y of [6, 7]) rows[y]![cx * 2 + dx] = ember
      const wisp = noise(frame >> 1, cx, 6)
      if (heat === 'smoke' && wisp < 0.4) rows[1 + Math.floor(wisp * 10)]![cx * 2 + (frame + cx) % 2] = 'm'
      return
    }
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

export function fineHearth(frame: number, heat: Heat): string[] {
  // Nadproże, boki i próg z kamienia; ogień siedzi w dwóch wierszach komórek między nimi.
  return overlay([...LINTEL, ...SIDES, ...SIDES, ...BASE], flames(frame, heat), 2, 4)
}

export function fineRoom(room: readonly string[]): string[] {
  return smooth(room)
}
