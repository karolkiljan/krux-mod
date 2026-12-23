// Dźwięk kuźni na Desktopie (tryb `dzwiek`, razem z `tlo`): same liczby, aplikacja robi z nich
// dźwięk na miejscu i gra dopiero, gdy Morra naciśnie głośnik na pasku tytułu. Leci godzinami
// obok roboty, więc wszystko jest ciche i rzadkie. Chwile sygnałów wybiera aplikacja.

import type { ThemeSound } from 'claude-code'

export const FORGE_SOUND: ThemeSound = {
  // Palenisko: niski szum ognia, trzaski węgla i raz na jakiś czas młot z dalekiego chodnika.
  ambience: {
    reverb: 0.25,
    layers: [
      { wave: 'brown', drone: true, gain: 0.22, filter: { type: 'lowpass', hz: 420 }, tremolo: { hz: 0.12, depth: 0.35 } },
      { wave: 'crackle', drone: true, gain: 0.12, filter: { type: 'bandpass', hz: 1800 } },
      { wave: 'bell', notes: ['E4', 'G4'], scatter: 0.04, gain: 0.05, release: 1.2, pan: 0.5, filter: { type: 'lowpass', hz: 1600 } },
    ],
  },
  cues: {
    // Szufla węgla do pieca.
    send: { layers: [{ wave: 'brown', gain: 0.3, attack: 0.02, release: 0.22, filter: { type: 'lowpass', hz: 700 } }] },
    // Jedno stuknięcie; narzędzi bywa dużo, więc krótkie i ledwie słyszalne.
    tool: { layers: [{ wave: 'triangle', notes: ['A3'], glide: -4, gain: 0.1, release: 0.06 }] },
    // Osypujące się kamienie.
    compact: { reverb: 0.3, layers: [{ wave: 'brown', gain: 0.35, attack: 0.05, release: 0.9, filter: { type: 'lowpass', hz: 500, to: 120 } }] },
    // Dwa uderzenia w kowadło: robota skończona.
    done: { reverb: 0.3, layers: [{ wave: 'bell', notes: ['E5', 'B5'], step: 0.16, gain: 0.22, release: 0.8 }] },
    // Róg: Morra potrzebna.
    ask: { reverb: 0.3, layers: [{ wave: 'triangle', notes: ['G3', 'C4'], step: 0.18, gain: 0.28, attack: 0.04, release: 0.4 }] },
    // Pęknięta stal.
    error: { layers: [{ wave: 'triangle', notes: ['D3'], glide: -5, gain: 0.3, release: 0.45 }, { wave: 'crackle', gain: 0.12, release: 0.3 }] },
    // Iskry po kliknięciu w tło: im dalej w prawo, tym wyższa nuta.
    click: { layers: [{ wave: 'bell', notes: ['E5', 'G5', 'A5', 'C6', 'D6'], gain: 0.12, release: 0.3 }] },
  },
}
