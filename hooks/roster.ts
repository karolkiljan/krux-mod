// Horda w jednej tabeli: nowy kumpel to jeden wpis tutaj i jedno imię w `KruxMate`.
// Typ pilnuje kompletności, a reszta modułów liczy swoje tabele z tej.

import type { KruxMate } from '../types'

export type MateEntry = {
  // Fach w panelu /krux.
  trade: string
  // Imię w każdej odmianie: kogo Krux wysłał, gdy typ subagenta tego nie mówi.
  pattern: RegExp
  // Para do sporu na scenie: kumpel z drugiego końca roboty. Pary symetryczne (test).
  spar: KruxMate
  // Typ subagenta `krux-mod:<agent>` z `agents/<agent>.md`; bez niego kumpel tylko gra na scenie,
  // a na zlecenie z jego imieniem w opisie idzie zwykły subagent.
  agent?: string
  // Znak palety, którym kumpel podmienia skórzany fartuch.
  apron: string
}

export const ROSTER: Record<KruxMate, MateEntry> = {
  Niuch: { trade: 'zwiad, przyczyna błędu', pattern: /(?<!\p{L})Niuch(?:a|owi|em|u)?(?!\p{L})/u, spar: 'Młot', agent: 'niuch', apron: 'N' },
  Grom: { trade: 'kuźnia: backend, API, dane', pattern: /(?<!\p{L})Grom(?:a|owi|em|ie)?(?!\p{L})/u, spar: 'Piryt', apron: 'M' },
  Piryt: { trade: 'ocena: review, ryzyko', pattern: /(?<!\p{L})Piry(?:t|ta|towi|tem|cie)(?!\p{L})/u, spar: 'Grom', agent: 'piryt', apron: 'P' },
  Ochra: { trade: 'frontend, UI', pattern: /(?<!\p{L})Ochr(?:a|y|ze|ę|ą|o)(?!\p{L})/u, spar: 'Lont', apron: 'O' },
  Młot: { trade: 'testy, budowanie, lint', pattern: /(?<!\p{L})Mło(?:t|ta|towi|tem|cie)(?!\p{L})/u, spar: 'Niuch', agent: 'mlot', apron: 'L' },
  Lont: { trade: 'rozbiórka: martwy kod', pattern: /(?<!\p{L})Lon(?:t|ta|towi|tem|cie)(?!\p{L})/u, spar: 'Ochra', apron: 'T' },
}

// Kolejność wpisów to kolejność w panelu i przy szukaniu imienia.
export const MATES = Object.keys(ROSTER) as KruxMate[]
