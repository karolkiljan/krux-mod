// Kronika sesji: co się stało w narzędziach. Z niej orkowie na scenie biorą miny i ruch.
// Sam rysunek: model kroniki nie widzi.

import type { KruxEvent, KruxLore } from '../types'
import { hasRun, isBackgroundToolCall, testRun } from './outcome'
import { isCommitCommand, onlyReads, resultOf } from './shell'
import { workOf } from './voice'

export const EMPTY_LORE: KruxLore = { testFails: 0, buildFails: 0 }

// Błąd budowania w wyjściu: `| tail` zjada kod wyjścia, a mina mówi tylko prawdę.
// Podsumowanie ESLinta i stylelinta „✖ 3 problems (0 errors, 3 warnings)” stoi też
// przy samych ostrzeżeniach i kodzie 0: to nie padłe budowanie. Chyba że lint odmawia
// przez limit ostrzeżeń (`--max-warnings 0`): ESLint „too many warnings”, stylelint
// „Max warnings exceeded”; kod 1 zjada wtedy `| tail`. RuboCop liczy wykroczenia i mówi, które poprawił.
const BUILD_ERROR = /(?<![\p{L}\d])error(?:\[\w+\]|:|\s+TS\d+)|✖\s+[1-9](?!\d*\s+problems?\s+\(0\s+errors?)|too many warnings|max warnings exceeded|(?<!\d)[1-9]\d* offenses? detected(?!.* corrected)/iu

export type Recorded = {
  lore: KruxLore
  // Co się stało; `null`, gdy wywołanie nic nie zmienia na scenie (odczyt, edycja, robota w tle).
  event: KruxEvent | null
}

// Jedno wywołanie narzędzia w kronice. Zawał to padła komenda, która coś robiła: sam `grep`
// bez trafień, `git diff` z kodem 1 albo czekanie, które się nie doczekało, tylko patrzyły.
// `isReadOnly` mówi to samo od silnika o łańcuchu, którego `workOf` nie rozpozna.
export function recordTool(lore: KruxLore, tool: string, input: Record<string, unknown>, isError: boolean, text = '', result?: unknown, isReadOnly = false): Recorded {
  const work = workOf(tool, input)
  if (work === null || work === 'agent' || work === 'edit' || onlyReads(input.command) || isBackgroundToolCall(tool, input, result) || !hasRun(text, isError)) return { lore, event: null }
  if (work === 'test') {
    const run = testRun(text, isError, resultOf(input.command) === 'exit')
    if (run === 'fail') return { lore: { ...lore, testFails: lore.testFails + 1 }, event: 'test-fail' }
    return { lore, event: run === 'pass' ? 'test-pass' : null }
  }
  if (work === 'build') {
    // Budowanie nie pisze, że się udało, więc cisza w widocznym wyjściu to zgoda, a w ukrytym nic nie znaczy.
    const result = resultOf(input.command)
    if (BUILD_ERROR.test(text) || (isError && result === 'exit')) return { lore: { ...lore, buildFails: lore.buildFails + 1 }, event: 'build-fail' }
    return { lore, event: isError || result === 'unknown' ? null : 'build-pass' }
  }
  if (isError) return { lore, event: isReadOnly ? null : 'zawał' }
  if (work === 'seal' && isCommitCommand(input.command)) return { lore, event: 'commit' }
  if (work === 'tear') return { lore, event: 'tear' }
  return { lore, event: null }
}
