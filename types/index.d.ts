export type KruxMode = 'persona' | 'animacje' | 'kowal' | 'spacer' | 'tlo' | 'dzwiek' | 'czat'

export type KruxModes = Record<KruxMode, boolean>

// Scena kowala nad promptem: młot przy kuciu, kilof przy kopaniu w powłoce, próba stali przy
// testach, pieczęć przy commicie i pushu, piec przy budowaniu, rozbiórka przy `rm`, pochodnia
// przy Grep i śladach gita, krzak i luneta przy Glob i przeglądarce, zwój przy czytaniu pliku, mapa
// przy planie i zmianie gałęzi, kruk przy sieci, MCP i innych agentach, róg przy hordzie, znak
// zapytania przy pytaniu; dumanie, gdy model myśli, pisanie, gdy pisze odpowiedź, a gdy tylko czeka
// (`sleep`, pętla ze `sleep`), `wait`: na płótnie ten sam odpoczynek co czekanie na hordę.
export type KruxScene =
  | 'hammer'
  | 'pick'
  | 'test'
  | 'seal'
  | 'build'
  | 'tear'
  | 'torch'
  | 'horn'
  | 'read'
  | 'plan'
  | 'scout'
  | 'raven'
  | 'ask'
  | 'think'
  | 'write'
  | 'wait'

export type KruxActivity = {
  verb: string
  target: string
  scene: KruxScene
  startedAt?: number
  // Dumanie i pisanie między narzędziami: stanowisko ostatniego narzędzia, przy którym ork zostaje,
  // zamiast chodzić po sprzęt do dumania. Znika, gdy faza trwa dłużej.
  station?: KruxScene
}

// Kumple z hordy; ork bez imienia w opisie zadania to `null` w `KruxHordeMember.mate`.
export type KruxMate = 'Niuch' | 'Grom' | 'Piryt' | 'Ochra' | 'Młot' | 'Lont'

export type KruxMood = 'calm' | 'grumpy' | 'proud'

// Humor każdego orka; `fade` liczy wywołania narzędzi do powrotu spokoju. `rule`: kolor kreski odpowiedzi.
// Osobno od miny Kruxa, bo on z pierwszych zielonych w sesji dumny nie jest, a kreska ma być zielona.
export type KruxMoods = { faces: Record<'Krux' | KruxMate, KruxMood>; fade: number; rule: KruxMood }

export type KruxSpeaker = 'Krux' | KruxMate | 'ork'

// Subagent na scenie, po `agentId` z `agent.spawn`.
export type KruxHordeMember = { agentId: string; mate: KruxMate | null; scene: KruxScene; target: string; startedAt?: number }

// Dymek nad orkiem `key` (`agentId` kumpla albo 'krux'). `step` to krok wysłanego kumpla,
// trwa, póki kumpel stoi na scenie; `thought` to myśl Kruxa o robocie, liczona przy rysowaniu.
export type KruxBubble =
  | { kind: 'step'; key: string; speaker: KruxSpeaker; text: string }
  | { kind: 'thought'; key: string; speaker: KruxSpeaker; text: string }

// Znak dla płótna, do `until` w ms od epoki: reakcja orka `key` na zdarzenie kroniki
// z jego roboty albo `handoff` — kumpel skończył i oddaje Kruxowi zwój, zanim zejdzie.
export type KruxCue = { key: string; kind: KruxEvent | 'handoff'; until: number }

// Scena poza Kruxem: wysłani kumple, dymek z krokiem jednego z nich i znaki dla płótna.
export type KruxCrew = { members: KruxHordeMember[]; bubble: Exclude<KruxBubble, { kind: 'thought' }> | null; cues: KruxCue[] }

export type KruxEvent = 'test-fail' | 'test-pass' | 'build-fail' | 'build-pass' | 'commit' | 'tear' | 'zawał'

// Kronika sesji: ile razy padły testy i budowanie (typy i lint też), z wywołań Kruxa. Zielone
// po padłych cieszy Kruxa bardziej niż zielone od razu.
export type KruxLore = { testFails: number; buildFails: number }

declare module 'claude-code' {
  interface PluginState {
    'krux-mod': {
      modes: KruxModes
      // Ograniczony ruch w ustawieniach.
      still: boolean
      // Jasny motyw terminala.
      light: boolean
      // Trwa tura głównej pętli.
      working: boolean
      activity: KruxActivity | null
      // Uderzenia narzędzi w turze i w sesji: podpis spoczynku i ziarno dymków.
      strikes: number
      sessionStrikes: number
      lore: KruxLore
      // Ostatni przebieg testów (Kruxa albo kumpla) czerwony.
      red: boolean
      mood: KruxMoods
      crew: KruxCrew
      // Wywołania `Agent` w toku z pętli głównej: Krux czeka na hordę.
      waiting: number
      // Tyknięcie zegara płótna na Desktopie: zapis przerysowuje pas i panel z klatką `Svg`.
      deskFrame: number
    }
  }
}
