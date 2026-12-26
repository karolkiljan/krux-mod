// Pas nad promptem jako czysty plan: co powiedzieć w podpisie, kto stoi na
// płótnie i ile wierszy pas zabiera. register.ts tylko czyta stan i zamienia
// plan na elementy; literał modułu płótna zostaje tam.

import type { KruxActivity, KruxBubble, KruxCue, KruxHordeMember, KruxMoods } from '../types'
import type { ForgeOrc, ForgeProps } from './forge'
import { bubbleFor } from './mood'
import { ANNEX_MAX, ANNEX_MIN, ORC_GAP, ORC_WIDTH, bandColumns, canvasColumns, hasHearth, stageOf } from './sprites'
import { graphemes } from './terminal-text'
import { restVerb, strollVerb } from './voice'

// Podpis z lewej, przerwa 2 kolumny, za nim płótno.
export const CAPTION_COLUMNS = 28
export const CAPTION_GAP = 2

// Krux i do trzech kumpli; reszta hordy liczona w podpisie.
const STAGE_MATES = 3

// Pokój nie rozciąga się w nieskończoność: stanowiska stoją w ułamkach podłogi, więc na szerokim
// oknie kuźnia, regał, skrzynia i sztolnia rozjeżdżały się po całym pasie z pustką między sobą.
// Do tej szerokości pokój rośnie i pokazuje więcej (palenisko, kolejne miejsca, okienko, przerwy
// między meblami); szersze okno pokój zostawia zwarty i pokazuje za nim drugą izbę, chodnik
// kopalni (`annex`): im szerzej, tym więcej go widać, do `ANNEX_MAX`.
export const STAGE_MAX = 120

// Płótno z pokojem: 3 wiersze ściany pod dymek i 3 wiersze podłogi. Niskie: sama scena.
const TALL_ROWS = 6
const LOW_ROWS = 3

export type BandInput = {
  working: boolean
  activity: KruxActivity | null
  // Uderzenia tury wybierają podpis spoczynku; suma sesji jest seedem dymka.
  strikes: number
  total: number
  moods: KruxMoods
  // Kumple, których silnik widzi przy życiu, w kolejności wejścia.
  members: readonly KruxHordeMember[]
  held: KruxBubble | null
  cues?: readonly KruxCue[]
  // Krux czeka na `Agent` z pierwszego planu.
  waiting: boolean
  // Krux chodzi po rozmowie (tryb `spacer`): kuźnia zostaje w tym samym rozmiarze, tylko bez niego.
  away?: boolean
  // Ograniczony ruch w ustawieniach.
  still: boolean
  // Terminal sam rysuje oktanty (`terminal.ts`).
  fine?: boolean
  now: number
  columns: number
  rows: number
  // Czy powierzchnia potrafi narysować płótno `Client`.
  hasClient: boolean
  // Podpis zawsze nad płótnem (Desktop, Orca): płótno bierze całą szerokość pasa.
  captionAbove?: boolean
  // Stan roboty na ścianie pokoju: czerwone testy; `blessed`: w sesji coś już padło.
  red?: boolean
  blessed?: boolean
}

export type BandPlan = {
  // Szara kreska nad pasem, gdy jest na nią wiersz.
  rule: boolean
  // Podpis w jednym wierszu nad płótnem zamiast obok.
  above: boolean
  verb: string
  target: string
  // Cel w wierszach: obok wysokiego płótna dwa, bo i tak jest tam pusto, inaczej jeden. Zdanie kumpla ma
  // dwa także na niskim pasie, gdy jest na nie miejsce, i nie urywa się w pół słowa.
  targetRows: string[]
  // Wyłącznie ukryci kumple: „+N z hordy”, bez licznika uderzeń.
  tally: string
  // `null`: za wąsko albo za nisko na płótno — pas to jedna linia tekstu.
  stage: { props: ForgeProps; width: number; height: number } | null
}

// Dwa wiersze podpisu: łamią się na spacji, a gdy pierwsze słowa są za krótkie, w pół słowa. Nadmiar
// drugiego wiersza tnie już silnik.
function twoRows(target: string): string[] {
  const letters = graphemes(target)
  if (letters.length <= CAPTION_COLUMNS) return [target]
  const space = letters.slice(0, CAPTION_COLUMNS + 1).lastIndexOf(' ')
  const cut = space >= CAPTION_COLUMNS / 2 ? space : CAPTION_COLUMNS
  return [letters.slice(0, cut).join(''), letters.slice(cut).join('').trimStart()]
}

// Zdanie w podpisie obok niskiego płótna: całe słowa, a czego nie ma, to wielokropek. Jedno długie słowo
// (ścieżka) ścieśnia już silnik.
function sentenceRows(sentence: string, rows: number): string[] {
  const out: string[] = []
  let rest = graphemes(sentence)
  while (rest.length > CAPTION_COLUMNS) {
    const isLast = out.length === rows - 1
    // Na końcu ostatniego wiersza stoi wielokropek, więc słowa mają o kolumnę mniej.
    const cut = rest.slice(0, isLast ? CAPTION_COLUMNS : CAPTION_COLUMNS + 1).lastIndexOf(' ')
    if (cut <= 0 || (isLast && cut < CAPTION_COLUMNS / 2)) break
    out.push(rest.slice(0, cut).join('') + (isLast ? '…' : ''))
    if (isLast) return out
    rest = rest.slice(cut + 1)
  }
  return [...out, rest.join('')]
}

export function bandPlan(input: BandInput): BandPlan {
  const { working, members } = input
  // Podpis obok płótna zabiera mu kolumny; nad płótnem tylko jeden wiersz. W oknie, w którym przez
  // podpis obok nie mieści się palenisko, podpis idzie nad płótno, gdy jest na niego wiersz.
  const beside = CAPTION_COLUMNS + CAPTION_GAP
  const isAbove = input.captionAbove === true || (input.hasClient && input.rows >= TALL_ROWS + 2 && !hasHearth(input.columns - beside, 2) && hasHearth(input.columns, 2))
  const side = isAbove ? 0 : beside
  const room = Math.min(STAGE_MAX, input.columns - side)
  const fit = input.hasClient ? Math.floor((room + ORC_GAP) / (ORC_WIDTH + ORC_GAP)) : 0
  // Stała liczba miejsc: płótno nie zmienia szerokości, gdy horda przychodzi i odchodzi.
  // Palenisko ma pierwszeństwo przed ostatnim miejscem kumpla: przy nim Krux czuwa w spoczynku,
  // a kumpel bez miejsca i tak liczy się w podpisie.
  // W bezruchu palenisko nie staje, więc miejsca nie zabiera.
  const most = Math.max(1, Math.min(1 + STAGE_MATES, fit))
  let slots = most
  while (!input.still && slots > 2 && !hasHearth(room, slots)) slots -= 1
  if (!hasHearth(room, slots)) slots = most
  const shown = members.slice(0, slots - 1)
  const hidden = members.length - shown.length
  // Krux czeka na wyniki hordy: w spoczynku albo w trakcie `Agent` na pierwszym planie.
  // Gdy kumpel już oddał zwój, róg z wywołania `Agent` zagrał: Krux odbiera zwój
  // tam, gdzie czekał, zamiast dąć od nowa.
  const handedBack = input.activity?.scene === 'horn' && (input.cues ?? []).some(cue => cue.kind === 'handoff' && cue.until > input.now)
  const lounging = handedBack || (members.length > 0 && (!working || input.waiting))
  // Kto tylko czeka na znak, siedzi, więc się nie poci: `workAt` mierzy wysiłek.
  const isBusy = !lounging && input.activity?.scene !== 'wait'
  const orcs: ForgeOrc[] = [
    // W spoczynku Krux czuwa przy palenisku; kumple odpoczywają w kwaterach.
    ...(input.away === true ? [] : [{ key: 'krux', face: 'Krux' as const, scene: lounging ? 'lounge' : working ? stageOf(input.activity?.station ?? input.activity?.scene ?? 'hammer') : 'watch', mood: input.moods.faces.Krux, ...(isBusy && input.activity?.startedAt !== undefined ? { workAt: input.activity.startedAt } : {}) }]),
    ...shown.map(member => ({ key: member.agentId, face: member.mate, scene: stageOf(member.scene), mood: member.mate ? input.moods.faces[member.mate] : ('calm' as const), ...(member.startedAt === undefined || member.scene === 'wait' ? {} : { workAt: member.startedAt }) })),
  ]
  // Krok kumpla, którego już nie ma na scenie, nie wisi nad nikim.
  const gone = input.held !== null && input.held.key !== 'krux' && !members.some(member => member.agentId === input.held!.key)
  const said = bubbleFor({ held: gone ? null : input.held, working, activity: input.activity, moods: input.moods, seed: input.total })
  const speaker = said === null ? undefined : orcs.find(orc => orc.key === said.key)
  // Wysokość pasa zależy tylko od miejsca, nie od tego, czy ktoś mówi.
  const tall = input.hasClient && input.rows >= TALL_ROWS + 1 && room >= canvasColumns(slots, true)
  const fine = tall && input.fine === true
  const height = tall ? TALL_ROWS : input.rows >= LOW_ROWS && fit >= 1 ? LOW_ROWS : 0
  const inCanvas = tall && said !== null && speaker !== undefined
  const verb = lounging ? 'Krux czekać na hordę' : working ? (input.activity?.verb ?? 'Krux rozpalać palenisko') : input.away === true ? strollVerb(input.total) : restVerb(input.strikes, input.total, tall && !input.still && hasHearth(room, slots))
  const spoken = said === null ? '' : said.speaker === 'Krux' ? said.text : `${said.speaker === 'ork' ? 'Ork' : said.speaker}: ${said.text}`
  // Na niskim pasie podpis mówi krok kumpla; myśl Kruxa ustępuje tam celowi roboty.
  const isSpoken = !inCanvas && spoken !== '' && (said?.kind === 'step' || !input.activity?.target)
  const target = isSpoken ? spoken : working ? (input.activity?.target ?? '') : ''
  const tally = hidden > 0 ? `+${hidden} z hordy` : ''
  // Kreska zabiera wiersz, więc staje tylko nad pasem, który mieści się cały.
  const rule = input.rows >= Math.max(1, height) + 1
  if (height === 0) return { rule, above: false, verb, target, targetRows: [target], tally, stage: null }
  // Orkowie chodzą po jednej podłodze przez cały pas, od podpisu do prawej krawędzi.
  const floor = Math.max(bandColumns(slots), room)
  // Chodnik tylko za pełnym pokojem na wysokim pasie i tylko, gdy mieści choć jedno przęsło.
  const spare = input.columns - side - STAGE_MAX
  const annex = tall && room === STAGE_MAX && spare >= ANNEX_MIN ? Math.min(ANNEX_MAX, spare) : 0
  const props: ForgeProps = {
    variant: 'band',
    scale: 1,
    still: input.still,
    // W spoczynku płótno stoi, chyba że na scenie kuje jeszcze agent w tle.
    rest: !working && shown.length === 0,
    slots,
    floor,
    red: input.red === true,
    blessed: input.blessed === true,
    bubbleRows: tall,
    ...(fine ? { fine } : {}),
    ...(annex > 0 ? { annex } : {}),
    orcs,
    bubble: inCanvas ? { key: speaker!.key, text: said!.text, speaker: said!.speaker } : null,
    cues: (input.cues ?? []).filter(cue => cue.until > input.now),
    now: input.now,
  }
  return { rule, above: isAbove, verb, target, targetRows: isAbove ? [target] : tall ? twoRows(target) : isSpoken ? sentenceRows(target, tally ? 1 : LOW_ROWS - 1) : [target], tally, stage: { props, width: (tall ? Math.max(canvasColumns(slots, true), floor) : floor) + annex, height } }
}
