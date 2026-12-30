// Płótno na Desktopie. Desktop rysuje `Box` jako div, a `Text` jako span, więc półbloki płótna
// dostają przerwy między wierszami, a moduł `Client` ma tam tylko te dwa elementy. Desktop zna
// za to `Svg`: ten sam silnik płótna (`forge.ts`) liczy klatki w module hooków na powierzchni
// bez `Client` (`headless`), a klatkę rysuje jeden `Svg` (`svgOf`). Czyste funkcje: zegar,
// stan i `$` zostają w `register.ts`.

import { CELL_H, CELL_W, OCTANTS } from './octant'
import { terminalText } from './terminal-text'

// Element drzewa płótna: tyle, ile `forge.ts` buduje z `Box` i `Text`.
export type Drawn = { type: string; props: { key?: string; color?: string; backgroundColor?: string; children?: readonly (Drawn | string)[] } }

// Powierzchnia płótna bez `Client`. `written`: rysunek zapisał stan; `tick`: zegar klatek płótna;
// `posted`: ostatni meldunek płótna, w terminalu to `ui.message`.
export type Headless = {
  state: unknown
  written: boolean
  tick: (() => void) | null
  posted: unknown
  setState: (next: unknown) => void
  post: (data: unknown) => void
  every: (ms: number, fn: () => void) => () => void
  elements: { Box: (props: object) => Drawn; Text: (props: object) => Drawn }
}

export function headless(): Headless {
  const surface: Headless = {
    state: undefined,
    written: false,
    tick: null,
    posted: undefined,
    setState: next => {
      surface.state = next
      surface.written = true
    },
    post: data => {
      surface.posted = data
    },
    every: (_ms, fn) => {
      surface.tick = fn
      return () => {
        surface.tick = null
      }
    },
    elements: { Box: props => ({ type: 'Box', props }), Text: props => ({ type: 'Text', props }) },
  }
  return surface
}

// Rysunek do punktu stałego: po zapisie stanu silnik rysuje płótno jeszcze raz, tu tak samo.
// Płótno dochodzi do niego w dwóch zapisach na klatkę (test w `tests/forge.test.ts`).
export function drawHeadless<P>(module: (props: P, surface: never) => unknown, props: P, surface: Headless): Drawn {
  let tree = module(props, surface as never)
  for (let pass = 0; pass < 2 && surface.written; pass += 1) {
    surface.written = false
    tree = module(props, surface as never)
  }
  surface.written = false
  return tree as Drawn
}

// Które z ośmiu pikseli komórki maluje znak: półbloki i spacja też są wśród oktantów.
const BITS: ReadonlyMap<string, number> = new Map(OCTANTS.map((char, bits) => [char, bits]))

// Czcionka dymka: znak o szerokości jednej komórki, czyli jednego piksela płótna.
const FONT = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
const FONT_SIZE = 1.62

function escape(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

function cellsOf(text: string): number {
  return terminalText(text, Number.MAX_SAFE_INTEGER).columns
}

type Lettered = { y: number; x: number; text: string; color: string | undefined }

// Wnętrze dymka na Desktopie: ciemne i prawie kryjące, z jasnym tekstem, więc tekst ma ten sam
// kontrast przy każdym mówcy i w obu motywach; kolor mówcy zostaje na ramce i ogonku.
export const BUBBLE_FILL = '#1b1b1b'
export const BUBBLE_INK = '#ececec'

// Dymek z trzech wierszy ramki (`╭─╮`, `│ tekst │`, `╰─┬─╯`): zaokrąglony prostokąt, ogonek nad mówcą.
// Wiersz tekstu bywa kilkoma ciągami (ramka w kolorze mówcy, tekst bez koloru): sklejamy je. Dymek obok
// drobnego orka (`fineBubble`) ogonka nie ma, a jego dolną ramkę przerywają głowy: wtedy kończy się nad nimi.
function bubbleOf(letters: readonly Lettered[]): { svg: string; used: Set<Lettered> } | null {
  const top = letters.find(run => run.text.includes('╭'))
  if (top === undefined) return null
  const parts = letters.filter(run => run.y === top.y + 1).sort((a, b) => a.x - b.x)
  const text = parts.map(run => run.text).join('')
  const foot = letters.filter(run => run.y === top.y + 2 && /[╰─┬╯]/u.test(run.text))
  const pointed = foot.find(run => run.text.includes('┬'))
  if (!text.includes('│')) return null
  const start = top.x + cellsOf(top.text.slice(0, top.text.indexOf('╭')))
  const width = cellsOf(top.text.slice(top.text.indexOf('╭'), top.text.indexOf('╮') + 1))
  const inner = text.slice(text.indexOf('│') + 1, text.lastIndexOf('│'))
  const words = inner.startsWith(' ') && inner.endsWith(' ') ? inner.slice(1, -1) : inner.trim()
  const tail = pointed === undefined ? null : pointed.x + cellsOf(pointed.text.slice(0, pointed.text.indexOf('┬'))) + 0.5
  const color = top.color ?? parts.find(run => run.color !== undefined)?.color ?? '#999999'
  const isWhole = foot.some(run => run.text.includes('╰') && run.text.includes('╯'))
  const y = 2 * top.y + (isWhole ? 1 : 0.4)
  const tall = isWhole ? 4 : 3.4
  // Czubek ogonka kończy się nad pierwszym wierszem orka, nie wchodzi w głowę.
  const svg = [
    `<g shape-rendering="geometricPrecision" fill="${BUBBLE_FILL}" stroke="${color}">`,
    `<rect x="${start + 0.5}" y="${y}" width="${width - 1}" height="${tall}" rx="1.4" fill-opacity="0.88" stroke-width="0.3"/>`,
    tail === null ? '' : `<path d="M${tail - 0.75} ${y + 4}L${tail} ${y + 4.9}L${tail + 0.75} ${y + 4}" fill-opacity="0.88" stroke-width="0.3" stroke-linejoin="round"/>`,
    `<text x="${start + 2}" y="${y + tall / 2}" dominant-baseline="central" font-family="${FONT}" font-size="${FONT_SIZE}" fill="${BUBBLE_INK}" stroke="none">${escape(words)}</text>`,
    '</g>',
  ].join('')
  return { svg, used: new Set([top, ...parts, ...foot]) }
}

// Prostokąty jednego koloru jako ścieżka: poziomy ciąg pikseli, przedłużony w dół, póki się powtarza.
function pathsOf(pixelRows: readonly (readonly (string | undefined)[])[]): Map<string, string[]> {
  const paths = new Map<string, string[]>()
  type Block = { x: number; y: number; wide: number; tall: number; color: string }
  const close = ({ x, y, wide, tall, color }: Block) => {
    const list = paths.get(color) ?? []
    list.push(`M${x} ${y}h${wide}v${tall}h${-wide}z`)
    paths.set(color, list)
  }
  let open = new Map<number, Block>()
  pixelRows.forEach((line, y) => {
    const next = new Map<number, Block>()
    for (let x = 0; x < line.length; ) {
      const color = line[x]
      let end = x + 1
      while (end < line.length && line[end] === color) end += 1
      if (color !== undefined) {
        const above = open.get(x)
        if (above !== undefined && above.color === color && above.wide === end - x) {
          above.tall += 1
          next.set(x, above)
          open.delete(x)
        } else next.set(x, { x, y, wide: end - x, tall: 1, color })
      }
      x = end
    }
    open.forEach(close)
    open = next
  })
  open.forEach(close)
  return paths
}

// Klatka płótna jako dokument SVG: komórka to 2 × 4 drobne piksele (`octant.ts`), a półbloki dawnego
// rysunku to te same piksele po cztery; dymek i inne napisy jako tekst.
// `cell`: piksele CSS na komórkę, z niej wymiar dokumentu, który Desktop zmniejsza do miejsca.
export function svgOf(tree: Drawn, cell: number): { source: string; columns: number; rows: number } {
  const rows = (tree.props.children ?? []).filter((row): row is Drawn => typeof row !== 'string')
  const letters: Lettered[] = []
  let columns = 0
  const pixelRows: (string | undefined)[][] = []
  rows.forEach((row, y) => {
    const lines = Array.from({ length: CELL_H }, (): (string | undefined)[] => [])
    let x = 0
    for (const run of row.props.children ?? []) {
      if (typeof run === 'string') continue
      const text = (run.props.children ?? []).filter((part): part is string => typeof part === 'string').join('')
      const { color, backgroundColor } = run.props
      const cells = [...text].map(char => BITS.get(char))
      if (cells.includes(undefined)) {
        letters.push({ y, x, text, color })
        x += cellsOf(text)
        continue
      }
      for (const bits of cells) {
        for (let i = 0; i < CELL_H * CELL_W; i += 1) lines[Math.floor(i / CELL_W)]![x * CELL_W + (i % CELL_W)] = (bits! >> i) & 1 ? color : backgroundColor
        x += 1
      }
    }
    columns = Math.max(columns, x)
    pixelRows.push(...lines)
  })
  const bubble = bubbleOf(letters)
  const rest = letters.filter(run => !bubble?.used.has(run) && run.text.trim() !== '')
  const height = rows.length * 2
  const source = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${columns} ${height}" width="${columns * cell}" height="${height * cell}" shape-rendering="crispEdges">`,
    `<g transform="scale(${1 / CELL_W})">`,
    ...[...pathsOf(pixelRows)].map(([color, parts]) => `<path fill="${color}" d="${parts.join('')}"/>`),
    '</g>',
    bubble?.svg ?? '',
    ...rest.map(run => `<text x="${run.x}" y="${2 * run.y + 1}" dominant-baseline="central" font-family="${FONT}" font-size="${FONT_SIZE}" xml:space="preserve" fill="${run.color ?? '#999999'}">${escape(run.text)}</text>`),
    '</svg>',
  ].join('')
  return { source, columns, rows: rows.length }
}
