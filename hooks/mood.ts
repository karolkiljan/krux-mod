// Humory hordy i dymki nad orkami. Czyste funkcje: stan trzyma register.ts.
// Dymek wisi tylko w trakcie roboty i mówi, co kto robi: krok wysłanego kumpla (słowa bierze
// z `mate-voice.ts`) albo myśl Kruxa. Po robocie orkowie milczą: wynik widać po minach i ruchu.
// Pogaduchy przy kuflu w spoczynku mówi samo płótno (`gossip.ts`).

import type { KruxActivity, KruxBubble, KruxEvent, KruxLore, KruxMate, KruxMood, KruxMoods } from '../types'
import { MATES, ROSTER } from './roster'
import { pick } from './voice'

export const FADE_TOOLS = 8

// Tyle żyje znak zdarzenia dla płótna (reakcja orka, zwój kumpla).
export const EVENT_HOLD_MS = 4000

export const CALM: KruxMoods = {
  faces: Object.fromEntries(['Krux', ...MATES].map(face => [face, 'calm'])) as KruxMoods['faces'],
  fade: 0,
  rule: 'calm',
}

export function moodsAfter(event: KruxEvent, lore: KruxLore): KruxMoods {
  const faces: Record<'Krux' | KruxMate, KruxMood> = { ...CALM.faces }
  switch (event) {
    case 'test-fail':
      faces.Krux = 'grumpy'
      faces.Młot = 'grumpy'
      break
    case 'test-pass':
      faces.Krux = lore.testFails > 0 ? 'proud' : 'calm'
      faces.Młot = 'proud'
      break
    case 'build-fail':
      faces.Krux = 'grumpy'
      faces.Grom = 'grumpy'
      break
    case 'build-pass':
      faces.Krux = lore.buildFails > 0 ? 'proud' : 'calm'
      faces.Grom = 'proud'
      break
    case 'commit':
      faces.Krux = 'proud'
      break
    case 'tear':
      faces.Lont = 'proud'
      break
    case 'zawał':
      faces.Krux = 'grumpy'
      faces.Niuch = 'grumpy'
      break
  }
  return { faces, fade: FADE_TOOLS, rule: GREEN_EVENTS.has(event) ? 'proud' : GRUMPY_EVENTS.has(event) ? 'grumpy' : 'calm' }
}

const GREEN_EVENTS: ReadonlySet<KruxEvent> = new Set(['test-pass', 'build-pass', 'commit'])
const GRUMPY_EVENTS: ReadonlySet<KruxEvent> = new Set(['test-fail', 'build-fail', 'zawał'])

// Wynik roboty wysłanego kumpla zmienia tylko jego minę, bez kreski: jego czerwone testy
// marszczą jego brwi, a reszta sceny zostaje, jaka była. Niepewny wynik (`null`) tę minę zdejmuje.
export function mateMoodAfter(moods: KruxMoods, mate: KruxMate, event: KruxEvent | null): KruxMoods {
  if (event === null) return { ...moods, faces: { ...moods.faces, [mate]: 'calm' } }
  return { ...moods, faces: { ...moods.faces, [mate]: GRUMPY_EVENTS.has(event) ? 'grumpy' : 'proud' }, fade: FADE_TOOLS }
}

export function moodsTick(moods: KruxMoods): KruxMoods {
  if (moods.fade === 0) return moods
  return moods.fade === 1 ? CALM : { ...moods, fade: moods.fade - 1 }
}

// Kumpel z typu subagenta (`krux-mod:niuch`): typ wybiera definicję z `agents/`,
// więc mówi pewniej niż imię w opisie. Inny typ to `null`, wtedy szukamy imienia.
export function mateOfType(type: string | undefined): KruxMate | null {
  return MATES.find(mate => ROSTER[mate].agent !== undefined && type === `krux-mod:${ROSTER[mate].agent}`) ?? null
}

// Pierwsze imię z hordy w opisie, potem w prompcie zadania.
export function mateIn(...texts: string[]): KruxMate | null {
  for (const text of texts) {
    let best: { mate: KruxMate; at: number } | null = null
    for (const mate of MATES) {
      const at = text.search(ROSTER[mate].pattern)
      if (at >= 0 && (best === null || at < best.at)) best = { mate, at }
    }
    if (best) return best.mate
  }
  return null
}

function flavor(text: string, mood: KruxMood): string {
  if (mood === 'grumpy') return `Grr. ${text}`
  if (mood === 'proud') return `${text} Hej!`
  return text
}

// Myśl Kruxa o tym, co robi. Bez celu: nazwę pliku albo komendę mówi podpis obok, a długi dymek
// zasłaniał pokój.
const THOUGHTS: Record<KruxActivity['scene'], readonly string[]> = {
  torch: ['Trop świeży?', 'Coś tu być…', 'Gdzie to siedzieć?'],
  pick: ['Skała twarda…', 'Kilof iść.', 'Jeszcze trochę…'],
  test: ['Stal trzymać?', 'Kanarek śpiewać?', 'Teraz próba…'],
  seal: ['Wosk kapać…', 'Pieczęć równo.', 'Wózek do góry!'],
  build: ['Do pieca!', 'Piec grzać…', 'Żar dobry.'],
  tear: ['Gruz wynocha!', 'Uwaga, lecieć!', 'Stare precz.'],
  horn: ['Horda, do mnie!', 'Róg grać!', 'Kumple biec…'],
  hammer: ['Zaraz stal.', 'Jeszcze raz…', 'Równo klepać.'],
  read: ['Runy drobne…', 'Hmm, ciekawe…', 'Co tu stać…'],
  plan: ['Tu krzyżyk.', 'Szlak tędy…', 'Mapa rosnąć.'],
  scout: ['Coś szeleścić…', 'Cicho teraz…', 'Kto tam?'],
  raven: ['Kruk lecieć…', 'Kruk wracać?', 'Goniec w drodze.'],
  ask: ['Morra wiedzieć.', 'Hmm…?', 'Czekać na słowo…'],
  think: ['Hmm…', 'Ważyć to…', 'Myśl mielić…'],
  write: ['Ciąć zbędne…', 'Runa po runie.', 'Krótko. Konkret.'],
  wait: ['Jeszcze nic…', 'Cicho tam…', 'Czekać trzeba…'],
}

export type BubbleInput = {
  held: KruxBubble | null
  working: boolean
  activity: KruxActivity | null
  moods: KruxMoods
  seed: number
}

// Krok kumpla (także gdy Krux odpoczywa, a agent w tle dalej kuje), potem myśl Kruxa o tym, co
// właśnie robi. W spoczynku cisza.
export function bubbleFor(input: BubbleInput): KruxBubble | null {
  // Stan sesji sprzed 0.28.0 mógł tu trzymać wtręt po zdarzeniu: już go nikt nie rysuje.
  if (input.held?.kind === 'step') return input.held
  const text = input.working && input.activity !== null ? flavor(pick(THOUGHTS[input.activity.scene], input.seed), input.moods.faces.Krux) : null
  return text === null ? null : { kind: 'thought', key: 'krux', speaker: 'Krux', text }
}
