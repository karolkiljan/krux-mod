import { expect, test } from 'claude-code/testing'

import { MATE_VOICE } from '../hooks/mate-voice'
import { MODE_CELL, MOTTO_COLUMNS, NAME_COLUMNS, PAIR_GAP, TRADE_COLUMNS, artRows, fixedRows, mateRows, panePlan } from '../hooks/pane'
import { MATES, ROSTER } from '../hooks/roster'
import { forgeColumns } from '../hooks/sprites'
import { terminalText } from '../hooks/terminal-text'
import { DEFAULT_MODES, MODES } from '../hooks/voice'

const width = (text: string) => terminalText(text, 200).columns

test('names, trades, calls and mode buttons fit the columns the plan gives them', () => {
  for (const mate of MATES) {
    expect([mate, width(mate) <= NAME_COLUMNS, width(ROSTER[mate].trade) <= TRADE_COLUMNS, width(MATE_VOICE[mate].motto) <= MOTTO_COLUMNS]).toEqual([mate, true, true, true])
  }
  for (const [index, mode] of MODES.entries()) expect([mode, width(`${index + 1}: ${mode}: ${DEFAULT_MODES[mode] ? 'off' : 'on'}`) <= MODE_CELL]).toEqual([mode, true])
})

test('modes and trades come first, then the smith, and the calls take what is left', () => {
  const plans = (columns: number, ...rows: number[]) => rows.map(each => { const { isPaired, motto, scale } = panePlan(columns, each); return [isPaired ? 2 : 1, scale, motto] })
  // Wymiary z prawdziwego ekranu. Panel pod rozmową, terminale 80x30, 80x45 i 80x60:
  expect(plans(76, 8, 13, 18)).toEqual([[2, 0, null], [2, 0, 'below'], [1, 1, 'beside']])
  // z boku rozmowy, terminale 120x30 i 144x45.
  expect(plans(43, 23, 38)).toEqual([[1, 1, null], [1, 1, 'below']])
  // Rysunek ma pierwszeństwo przed zawołaniami, a z całą prośbą o wiersze jest duży.
  expect(plans(76, 16, 21)).toEqual([[2, 1, null], [1, 2, 'beside']])
  expect(plans(140, 12, 40)).toEqual([[2, 0, 'beside'], [1, 2, 'beside']])
})

test('the pane never plans more rows or columns than it has', () => {
  for (let columns = 1; columns <= 260; columns += 1) {
    for (let rows = 0; rows <= 70; rows += 1) {
      const { isPaired, cell, motto, scale } = panePlan(columns, rows)
      const horde = mateRows(isPaired) * (motto === 'below' ? 2 : 1)
      const bare = fixedRows(columns) + mateRows(isPaired)
      const fits = [bare > rows || fixedRows(columns) + horde + artRows(scale) <= rows, !isPaired || 2 * cell + PAIR_GAP <= columns, scale === 0 || forgeColumns('pane', scale) <= columns]
      if (fits.includes(false) || (bare > rows && (scale !== 0 || motto === 'below'))) expect({ columns, rows, isPaired, motto, scale }).toBe('a plan that fits')
    }
  }
})
