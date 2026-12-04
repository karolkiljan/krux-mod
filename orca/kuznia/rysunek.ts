// Rachunek klatki panelu kuźni, bez DOM: scena z workera → plan pasa → płótna `Forge` i `Mine`
// liczone bez `Client` (`headless`, jak na Desktopie) → dokumenty SVG. `panel.ts` tylko wstawia
// wynik na stronę i tyka zegarem; testy (`rysunek.test.mts`) idą przez ten moduł.
import { backdropValues } from '../../hooks/backdrop.ts'
import { bandPlan } from '../../hooks/band.ts'
import type { BandInput } from '../../hooks/band.ts'
import Forge from '../../hooks/forge.ts'
import Mine, { MINE_MIN_ROWS } from '../../hooks/mine.ts'
import { CALM } from '../../hooks/mood.ts'
import { ANNEX_MIN } from '../../hooks/sprites.ts'
import { drawHeadless, headless, svgOf } from '../../hooks/vector.ts'
import type { Headless } from '../../hooks/vector.ts'
import type { Kuznia } from '../protocol.ts'

// Piksele CSS na kolumnę płótna; piksel sceny to pół komórki w pionie, więc kwadrat tej wielkości.
export const CELL = 5
// Płótno pasa: wiersze z dymkiem (`bandPlan` daje pokój od 7).
const BAND_ROWS = 8
const MIN_COLUMNS = 44
const MAX_COLUMNS = 200

export function columnsOf(width: number): number {
  return Math.max(MIN_COLUMNS, Math.min(MAX_COLUMNS, Math.floor(width / CELL)))
}

// Wejście pasa ze sceny moda; bez niej spokojny Krux, który kuje, gdy agent w Orca pracuje.
export function inputOf(view: Kuznia, now: number, columns: number, reduced: boolean): BandInput {
  const still = reduced || view.scene?.still === true
  const base = { now, columns, rows: BAND_ROWS, hasClient: true, captionAbove: true, still }
  const scene = view.scene
  if (scene === null || !scene.on) {
    return { ...base, working: view.agentWorking, activity: null, strikes: 0, total: 0, moods: CALM, members: [], held: null, cues: [], waiting: false }
  }
  return {
    ...base,
    working: scene.working,
    activity: scene.activity,
    strikes: scene.strikes,
    total: scene.total,
    moods: scene.moods,
    members: scene.members,
    held: scene.held,
    cues: scene.cues ?? [],
    waiting: scene.waiting,
    red: scene.red === true,
    blessed: scene.blessed === true,
  }
}

// Stan obu płócien między klatkami: każde ma swoją powierzchnię i swój zegar.
export type Plotna = { forge: Headless; mine: Headless }

export function plotna(): Plotna {
  return { forge: headless(), mine: headless() }
}

// Tyknięcie zegara klatek obu płócien (`FRAME_MS`); rysunek idzie osobno.
export function tick(canvases: Plotna): void {
  canvases.forge.tick?.()
  canvases.mine.tick?.()
}

export type Klatka = { verb: string; target: string; tally: string; band: string; mine: string; source: string }

// Jedna klatka panelu: podpis, SVG pokoju i SVG kopalni pod nim (`mineHeight` w pikselach CSS).
export function klatka(canvases: Plotna, view: Kuznia, now: number, width: number, mineHeight: number, reduced: boolean): Klatka {
  const columns = columnsOf(width)
  const input = inputOf(view, now, columns, reduced)
  const plan = bandPlan(input)
  const band = plan.stage === null ? '' : svgOf(drawHeadless(Forge, plan.stage.props, canvases.forge), CELL).source
  const values = view.scene?.backdrop ?? backdropValues({ working: input.working, red: input.red === true, mood: input.moods.faces.Krux })
  const rows = Math.floor(mineHeight / (CELL * 2))
  const mine = columns < ANNEX_MIN || rows < MINE_MIN_ROWS ? '' : svgOf(drawHeadless(Mine, { ...values, columns, rows, still: input.still }, canvases.mine), CELL).source
  const root = view.scene?.root.split('/').filter(Boolean).at(-1)
  const source = view.scene === null ? 'Bez sceny z moda Krux: kuźnia czuje tylko pracę agenta.' : `Scena z sesji: ${root ?? view.scene.root}`
  return { verb: plan.verb, target: plan.target, tally: plan.tally, band, mine, source }
}
