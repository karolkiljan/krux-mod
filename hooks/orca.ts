// Most do Orca: w sesji uruchomionej z Orca mod zapisuje stan sceny do pliku, a plugin Orca
// (`orca-plugin.json` w korzeniu repo, `orca/`) czyta go i rysuje tę samą kuźnię w panelu obok
// rozmowy. Plik niesie dane wejściowe pasa, nie klatki: panel sam liczy plan (`bandPlan`) pod
// swoją szerokość i sam tyka zegarem płótna. Czyste funkcje: `$`, zapis i zegar są w `register.ts`.

import type { KruxScene } from '../types'
import type { BackdropValues } from './backdrop'
import type { BandInput } from './band'

export const ORCA_SCENE_VERSION = 1

// Katalog plików sceny pod katalogiem domowym; jeden plik na sesję Claude Code.
export const ORCA_SCENE_DIR = '.claude/krux-mod/orca'

// Tyle ms po ostatnim zapisie stanu most zapisuje plik: kilka zapisów jednego zdarzenia daje jeden.
export const ORCA_SCENE_DEBOUNCE = 120

export type OrcaScene = Pick<BandInput, 'working' | 'activity' | 'strikes' | 'total' | 'moods' | 'members' | 'held' | 'cues' | 'waiting' | 'still' | 'red' | 'blessed'> & {
  v: typeof ORCA_SCENE_VERSION
  // Id sesji Claude Code i jej katalog: panel wybiera scenę obszaru roboczego, w którym stoi.
  session: string
  root: string
  // Id sesji agenta w Orca (`ORCA_AGENT_SESSION_ID`), gdy Orca je podała.
  orcaSession: string | null
  // Persona i animacje włączone: przy wyłączonych panel pokazuje pustą kuźnię.
  on: boolean
  // Liczby tła i kopalni (`backdropValues`).
  backdrop: BackdropValues
  // Sesja się skończyła: panel ją pomija.
  ended: boolean
  // Czas zapisu w ms od epoki.
  at: number
}

export function orcaSceneFile(home: string, session: string): string {
  return `${home.replace(/\/+$/, '')}/${ORCA_SCENE_DIR}/${session.replace(/[^A-Za-z0-9._-]/g, '_')}.json`
}

// Treść pliku bez czasu zapisu: równa treść nie daje drugiego zapisu.
export function orcaSceneKey(scene: OrcaScene): string {
  const { at: _at, ...rest } = scene
  return JSON.stringify(rest)
}

// Panel w Orca chodzi na własnej kopii kodu, bywa starszy niż mod i na scenie, której nie zna, staje.
// Czekanie (`wait`) przyszło po pierwszej wersji pliku, więc idzie do niego słowami, które zna każdy
// panel: dumanie na ławie, bez wysiłku.
function known(doing: { scene: KruxScene }): object {
  return doing.scene === 'wait' ? { ...doing, scene: 'think', station: 'lounge', startedAt: undefined } : doing
}

export function orcaSceneText(scene: OrcaScene): string {
  return `${JSON.stringify({ ...scene, activity: scene.activity && known(scene.activity), members: scene.members.map(known) })}\n`
}

// Odczyt po stronie Orca: plik z innej wersji albo uszkodzony to brak sceny, nie wyjątek.
export function parseOrcaScene(text: string): OrcaScene | null {
  try {
    const value = JSON.parse(text) as Partial<OrcaScene> | null
    if (value === null || typeof value !== 'object' || value.v !== ORCA_SCENE_VERSION) return null
    if (typeof value.session !== 'string' || typeof value.at !== 'number' || typeof value.moods !== 'object') return null
    return value as OrcaScene
  } catch {
    return null
  }
}
