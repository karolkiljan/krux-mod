// Umowa panelu kuźni z workerem pluginu Orca, raz: `orca/worker.ts` i `orca/kuznia/panel.ts`
// czytają ją oba.
import type { OrcaScene } from '../hooks/orca'

// Co panel dostaje od workera: scena z moda albo, bez niej, sam stan agenta z Orca.
export type Kuznia = {
  // Scena z pliku moda (`hooks/orca.ts`); `null`, gdy żadna sesja z modem jej nie pisze.
  scene: OrcaScene | null
  // Agent w Orca pracuje (`agent.status.changed`): bez sceny to jedyna wiadomość o robocie.
  agentWorking: boolean
}

declare module 'orca' {
  interface PluginRequests {
    /** Ostatnia scena kuźni. */
    'krux.scena': { output: Kuznia }
  }
  interface PluginPanelEvents {
    /** Wysyłane do otwartych paneli po każdej zmianie sceny. */
    'krux.scena': Kuznia
  }
}
