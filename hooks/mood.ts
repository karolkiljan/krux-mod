// Humory hordy i dymki nad orkami. Czyste funkcje: stan trzyma register.ts.
// Dymek wisi tylko w trakcie roboty i mówi, co kto robi: krok wysłanego kumpla albo myśl
// Kruxa. Po robocie orkowie milczą: wynik widać po minach i ruchu.

import type { KruxActivity, KruxBubble, KruxEvent, KruxLore, KruxMate, KruxMood, KruxMoods } from '../types'
import { MATES, ROSTER } from './roster'
import { pick } from './voice'

export const FADE_TOOLS = 8

// Tyle żyje znak zdarzenia dla płótna (reakcja orka, zwój kumpla).
export const EVENT_HOLD_MS = 4000

export const CALM: KruxMoods = {
  faces: Object.fromEntries(['Krux', ...MATES].map(face => [face, 'calm'])) as KruxMoods['faces'],
  fade: 0,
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
  return { faces, fade: FADE_TOOLS }
}

const GRUMPY_EVENTS: ReadonlySet<KruxEvent> = new Set(['test-fail', 'build-fail', 'zawał'])

// Wynik roboty wysłanego kumpla zmienia tylko jego minę: jego czerwone testy
// marszczą jego brwi, a reszta sceny zostaje, jaka była.
export function mateMoodAfter(moods: KruxMoods, mate: KruxMate, event: KruxEvent): KruxMoods {
  return { faces: { ...moods.faces, [mate]: GRUMPY_EVENTS.has(event) ? 'grumpy' : 'proud' }, fade: FADE_TOOLS }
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

// Krok wysłanego kumpla: opis narzędzia bez „Krux” na początku.
export function mateStep(doing: KruxActivity): string {
  const verb = doing.verb.replace(/^Krux /u, '')
  return doing.target ? `${verb} ${doing.target}` : verb
}

function flavor(text: string, mood: KruxMood): string {
  if (mood === 'grumpy') return `Grr. ${text}`
  if (mood === 'proud') return `${text} Hej!`
  return text
}

// Myśl bez celu: dumanie i pisanie mają swoje, reszta robi swoje.
const BARE_THOUGHTS: Partial<Record<KruxActivity['scene'], readonly string[]>> = {
  think: ['Hmm…', 'Ważyć to…', 'Myśl mielić…'],
  write: ['Ciąć zbędne…', 'Runa po runie.', 'Krótko. Konkret.'],
}

function workThought(doing: KruxActivity | null, mood: KruxMood, seed: number): string | null {
  if (doing === null) return null
  const t = doing.target
  const scene = doing.scene
  // Dumanie i pisanie nie mają celu (`describePhase`), więc mówią zawsze swoje.
  if (!t || scene === 'think' || scene === 'write') return flavor(pick(BARE_THOUGHTS[scene] ?? ['Hmm…', 'Dalej, dalej.', 'Robota iść.'], seed), mood)
  const pool: Record<Exclude<KruxActivity['scene'], 'think' | 'write'>, readonly string[]> = {
    torch: [`Gdzie ten ${t}?`, `Świecić za ${t}…`, `Trop… ${t}?`],
    pick: [`Kuć w skale: ${t}`, `Kilof iść: ${t}`, `Skała twarda… ${t}`],
    test: [`Próba: ${t}`, `Stal trzymać? ${t}`, `Kanarek śpiewać? ${t}`],
    seal: [`Pieczęć na ${t}`, `Wosk kapać: ${t}`, `Wózek do góry: ${t}`],
    build: [`Do pieca: ${t}`, `Hartować ${t}`, `Piec grzać: ${t}`],
    tear: [`Lont pod ${t}`, `Gruz wynocha: ${t}`, `Rozbierać ${t}`],
    horn: [`Horda, do mnie! ${t}`, `Róg grać: ${t}`, `Kumple biec: ${t}`],
    hammer: [`Hmm, ${t}…`, `Klepać ${t}`, `${t} — zaraz stal`],
    read: [`Czytać ${t}…`, `Runy w ${t}`, `Hmm, ${t} gadać…`],
    plan: [`Szlak przez ${t}`, `Mapa: ${t}`, `Tu krzyżyk — ${t}`],
    scout: [`Gdzie ${t}?`, `Coś szeleścić… ${t}`, `Wypatrywać ${t}`],
    raven: [`Kruk lecieć: ${t}`, `Goniec po ${t}`, `Kruk wracać? ${t}`],
    ask: [`Morra wiedzieć: ${t}?`, `Hmm… ${t}?`, `Pytać o ${t}`],
  }
  return flavor(pick(pool[scene], seed), mood)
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
  const text = input.working ? workThought(input.activity, input.moods.faces.Krux, input.seed) : null
  return text === null ? null : { kind: 'thought', key: 'krux', speaker: 'Krux', text }
}
