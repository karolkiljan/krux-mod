// Kopalnia pod terminalem (tryb `tlo`): warstwa pod całym oknem, którą silnik rysuje tylko na
// pełnym ekranie (`Underlay`). Interfejs zawsze wygrywa: komórka tła widać tylko tam, gdzie ekran
// zostawił puste miejsce. Dlatego scena jest ciemna i rzadka, budowla stoi w prawej połowie, dalej
// od tekstu, a dół okna (pas orków, pole wpisywania, stopka) zostaje czysty. Czuje to samo co tło
// Desktopu (`BackdropValues`). Płótno po stronie terminala: rysuje je `Client`, bez `$`.

import type { ClientModule } from 'claude-code'
import type { BackdropValues } from './backdrop'
import { UNDERLAY } from './palette'
import { runsOf } from './sprites'
import { calmed } from './stage'

export type UnderlayProps = BackdropValues & {
  // Całe okno, w komórkach.
  columns: number
  rows: number
  // Wiersze od dołu, które należą do pasa, pola wpisywania i stopki.
  foot: number
  // Jasny motyw terminala: te same kształty w jasnych kolorach.
  light: boolean
  still: boolean
}

// `live` z ostatniego rysunku; zegar płótna nie widzi propsów, więc czyta je stąd.
type UnderlayState = { frame: number; live: boolean }

// Spokojny ruch za tekstem, który ktoś czyta: kilka klatek na sekundę.
const TICK_MS = 300
// Największe płótno: dalej w prawo i w dół zostaje puste tło terminala.
export const UNDERLAY_MAX_COLUMNS = 240
export const UNDERLAY_MAX_ROWS = 90
// Stempel co tyle kolumn, liczony od prawej krawędzi, najwyżej tyle: więcej to płot za tekstem.
const BAY = 34
const POSTS = 3
// Węższe okno cały ekran oddaje tekstowi, więc budowli nie dostaje, tylko okruchy skały.
const TIMBER_FROM = 100
// Okruchów skały nie przybywa powyżej tylu pikseli: silnik odrzuca drzewo ponad 100 000 znaków.
const CRUMB_AREA = 20_000
const SPARKS = 5
const DUST = 9

// Los z kolumny i wiersza: skała stoi w tym samym miejscu w każdej klatce.
function grain(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return n - Math.floor(n)
}

// Siatka pikseli `width` × `height` w klatce `frame`; `alive`: robota trwa i ruch jest dozwolony.
export function underlayGrid(width: number, height: number, frame: number, values: BackdropValues, alive: boolean): string[] {
  const grid = Array.from({ length: Math.max(0, height) }, () => Array.from({ length: Math.max(0, width) }, () => '.'))
  const put = (x: number, y: number, cell: string) => { if (grid[y]?.[x] !== undefined) grid[y]![x] = cell }
  const thin = Math.max(1, (width * height) / CRUMB_AREA)
  for (let y = 1; y < height; y += 1) for (let x = 1; x < width - 1; x += 1) {
    const n = grain(x, y) * thin
    if (n < 0.004) put(x, y, 'V')
    else if (n < 0.0055) put(x, y, 'k')
  }
  if (width < TIMBER_FROM || height < 16) return grid.map(row => row.join(''))
  const red = values.dust > 0
  const posts: number[] = []
  for (let x = width - 6; x > width / 2 && posts.length < POSTS; x -= BAY) posts.push(x)
  const left = posts[posts.length - 1]! - 4
  // Kapa pod stropem, stemple i zastrzały.
  for (let x = left; x < width; x += 1) put(x, 0, 'E')
  for (const x of posts) {
    for (let y = 1; y < height; y += 1) { put(x, y, 'E'); put(x + 1, y, 'x') }
    for (let i = 1; i <= 4; i += 1) { put(x - i, 5 - i, 'x'); put(x + 1 + i, 5 - i, 'x') }
  }
  // Żyła rudy między stemplami; dumny Krux ją złoci.
  const vein = width - 6 - BAY + 6
  for (let i = 0; i < 9; i += 1) put(vein + i * 2 + Math.floor(grain(i, 3) * 2), Math.floor(height * 0.45) + Math.floor(i * 0.8) + Math.floor(grain(i, 9) * 3), values.gold > 0 ? 'Z' : i % 3 === 0 ? 'S' : 'q')
  // Lampa: świeci przy robocie, czerwono po padłych testach, w spoczynku ledwie żarzy.
  const lamp = width - 6 - Math.floor(BAY / 2) + 1
  put(lamp, 1, 'h')
  put(lamp, 2, 'h')
  put(lamp - 1, 3, 'C')
  put(lamp, 3, 'C')
  put(lamp + 1, 3, 'C')
  put(lamp, 4, red ? 'R' : values.heat < 1 ? 'Q' : alive && frame % 7 === 0 ? 'Q' : 'Z')
  put(lamp, 5, 'C')
  if (!alive) return grid.map(row => row.join(''))
  // Pojedyncze iskry między stemplami, każda swoim tempem; gasną w połowie drogi.
  const reach = Math.max(8, Math.floor(height * 0.6))
  for (let i = 0; i < SPARKS; i += 1) {
    const rise = (frame * (1 + (i % 2)) + Math.floor(grain(i, 13) * reach)) % reach
    const x = left + 6 + Math.floor(grain(i, 29) * (width - left - 14)) + (Math.floor((frame + i * 5) / 4) % 3) - 1
    put(x, height - 1 - rise, rise > reach * 0.6 ? 'R' : 'o')
  }
  // Pył ze stropu, póki testy czerwone.
  if (red) for (let i = 0; i < DUST; i += 1) put(left + Math.floor(grain(i, 51) * (width - left)), 1 + ((Math.floor(grain(i, 77) * height) + frame * (1 + (i % 2))) % (height - 1)), 'm')
  return grid.map(row => row.join(''))
}

const Underlay: ClientModule<UnderlayProps, UnderlayState> = (given, surface) => {
  const props = calmed(given, surface)
  const live = !props.still && props.heat >= 1
  const state = surface.state ?? { frame: 0, live }
  if (surface.state === undefined) surface.every(TICK_MS, () => {
    // W spoczynku i w oknie bez fokusu bez zapisu, więc bez rysunku.
    if (surface.state?.live === true && surface.isWindowFocused !== false) surface.setState({ ...surface.state, frame: surface.state.frame + 1 })
  })
  if (surface.state === undefined || state.live !== live) surface.setState({ ...state, live })
  const { Box, Text } = surface.elements
  const columns = Math.min(UNDERLAY_MAX_COLUMNS, props.columns)
  const rows = Math.min(UNDERLAY_MAX_ROWS, Math.max(0, props.rows - props.foot))
  const lines = runsOf(underlayGrid(columns, rows * 2, state.frame, props, live), 1, UNDERLAY[props.light ? 'light' : 'dark'])
  return Box({
    flexDirection: 'column',
    children: lines.map((runs, y) => Box({
      key: `row-${y}`,
      flexDirection: 'row',
      children: runs.map(run => Text({ ...(run.color === undefined ? {} : { color: run.color }), ...(run.backgroundColor === undefined ? {} : { backgroundColor: run.backgroundColor }), children: [run.text] })),
    })),
  })
}

export default Underlay
