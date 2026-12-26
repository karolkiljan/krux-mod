// Gadka kumpli: jak każdy z hordy mówi w dymku i w panelu `/krux`. To sam rysunek: model tych słów
// nie widzi, a zlecenia, prompty z `agents/` i raporty kumpli zostają neutralne. Co kumpel mówi
// w spoczynku przy kuflu, stoi w `gossip.ts`.
//
// Linia dymka mówi, co kumpel robi, nigdy co z tego wyszło. Cel (plik, wzorzec, komenda) dochodzi
// na jej końcu, ale zapowiedź narzędzia jeszcze go nie zna, więc linia ma sens także bez niego.
// Orkowy bezokolicznik bez rodzaju, najwyżej `LINE_CELLS` komórek (testy).

import type { KruxActivity, KruxMate, KruxScene } from '../types'
import { HANDBACK_VERB, pick } from './voice'

// Połowa dymka zostaje dla celu.
export const LINE_CELLS = 20

// Tyle ta sama robota mówi jedną linią: zapowiedź narzędzia i jego wywołanie brzmią zwykle tak samo.
export const LINE_MS = 6000

// Róg i pytanie do Morry to robota Kruxa: gdy trafi się kumplowi, mówi podpisem narzędzia.
// `report` to oddawanie meldunku, na płótnie scena czytania.
type MateJob = Exclude<KruxScene, 'horn' | 'ask'> | 'report'

export type MateVoice = {
  // Zawołanie obok fachu w panelu `/krux`.
  motto: string
  lines: Record<MateJob, readonly string[]>
}

export const MATE_VOICE: Record<KruxMate, MateVoice> = {
  // Nerwowy szept, węszenie, urwane słowa.
  Niuch: {
    motto: 'Cii… coś tu pachnieć…',
    lines: {
      read: ['Cii… czytać', 'Nos w runach…', 'Szeptem czytać'],
      torch: ['Niuch, niuch…', 'Cii… węszyć', 'Gdzie, gdzie…'],
      scout: ['Zerkać zza skały', 'Cicho zerkać'],
      pick: ['Drapać, drapać…', 'Cicho kopać'],
      hammer: ['Cicho stukać', 'Puk… puk…'],
      build: ['Dmuchać cicho…', 'Oj, ogień…'],
      test: ['Oj. Próba…', 'Cii… próba'],
      tear: ['Cicho wynosić', 'Oj, lecieć…'],
      seal: ['Cii… pieczęć', 'Szybko, wosk…'],
      raven: ['Psst, kruku…', 'Szeptać krukowi'],
      plan: ['Znaczyć trop…', 'Cicho kreślić'],
      think: ['Nos myśleć…', 'Węszyć w głowie…'],
      write: ['Szeptem skrobać…', 'Cicho drapać runy…'],
      wait: ['Siedzieć cicho…', 'Nie oddychać…'],
      report: ['Psst… meldunek…'],
    },
  },
  // Ryk i huk: wszystko głośno, najchętniej od nowa.
  Grom: {
    motto: 'Przekuć! Od nowa!',
    lines: {
      read: ['RUNY! Czytać', 'Ryczeć runy'],
      torch: ['GDZIE TO?!', 'HEJ! Szukać'],
      scout: ['HEJ! Kto tam?!', 'Łypać wkoło!'],
      pick: ['ŁUP! Kopać', 'Walić kilofem!'],
      hammer: ['ŁUP! Kuć', 'BACH! Klepać', 'Kuć, aż huczeć!'],
      build: ['DO PIECA!', 'WIĘCEJ OGNIA!'],
      test: ['BACH w stal!', 'Walić! Trzymać?!'],
      tear: ['TRZASK! Precz', 'ŁUP! Na złom'],
      seal: ['PIECZĘĆ! ŁUP!', 'Przybić! Mocno!'],
      raven: ['KRUK! LECIEĆ!', 'Ryczeć do kruka'],
      plan: ['Grubą krechą!', 'TU KUĆ! I TU!'],
      think: ['Od nowa kuć?!', 'Myśleć! GŁOŚNO!'],
      write: ['DUŻE RUNY RYĆ!', 'Ryć, aż iskry!'],
      wait: ['NO DALEJ?!', 'Tupać i czekać!'],
      report: ['MELDUNEK! SŁUCHAĆ!'],
    },
  },
  // Zrzęda: burczy, wzdycha i w każdej stali szuka rysy.
  Piryt: {
    motto: 'Phi. Krzywe.',
    lines: {
      read: ['Phi. Czytać', 'Krzywo patrzeć…', 'Burczeć nad runami'],
      torch: ['Rysy szukać…', 'Ech. Szukać'],
      scout: ['Kto tu sprzątać?', 'Ech. Rozglądać się'],
      pick: ['Ech. Znowu kopać', 'Phi. Tępy kilof…'],
      hammer: ['Ech. Dłubać', 'Burczeć i stukać'],
      build: ['Kaszleć od dymu…', 'Phi. Grzać'],
      test: ['Nie ufać. Stukać', 'Phi. Próba'],
      tear: ['Nareszcie precz…', 'Ech. Wynosić'],
      seal: ['Ech. Pieczętować', 'Phi. Wosk kapać…'],
      raven: ['Ech. Słać kruka', 'Kruk, nie marudzić'],
      plan: ['Ech. Znaczyć mapę', 'Phi. Kreślić'],
      think: ['Burczeć pod nosem…', 'Mrużyć oko…', 'Marszczyć brwi…'],
      write: ['Spisywać żale…', 'Marudzić na piśmie…'],
      wait: ['Ech. Ile można…', 'Burczeć i czekać…'],
      report: ['Meldunek. Bez lukru.'],
    },
  },
  // Zdrobnienia, farbki i równe brzegi.
  Ochra: {
    motto: 'Ździebko w lewo… ślicznie.',
    lines: {
      read: ['Runki oglądać', 'Zerkać na runki'],
      torch: ['Kolorku szukać', 'Świecić lampeczką'],
      scout: ['Z daleczka patrzeć', 'Kątkiem oka…'],
      pick: ['Leciutko dłubać', 'Kilofkiem puk…'],
      hammer: ['Równać brzeżek', 'Pędzelkiem ciach', 'Kłaść kolorek'],
      build: ['Wypalać glazurkę', 'Suszyć farbkę'],
      test: ['Paluszkiem puk…', 'Stuk, stuk… równo?'],
      tear: ['Zmywać plamkę', 'Zamiatać wiórki'],
      seal: ['Kokardkę wiązać', 'Stempelek równo…'],
      raven: ['Kruczka pogłaskać', 'Kruczka posłać'],
      plan: ['Szkicować równo', 'Kreseczka tu…'],
      think: ['Dobierać kolorek…', 'Mieszać farbki…'],
      write: ['Literki równać…', 'Kaligrafować…'],
      wait: ['Farbka schnąć…', 'Czesać pędzelek…'],
      report: ['Meldunek z kokardką…'],
    },
  },
  // Rachunek: wszystko liczy na głos, na słowo nie wierzy.
  Młot: {
    motto: 'Raz. Dwa. Jeszcze raz.',
    lines: {
      read: ['Liczyć runy', 'Runa, dwie, trzy…'],
      torch: ['Liczyć ślady', 'Raz, dwa, szukać'],
      scout: ['Liczyć skrzynie', 'Raz, dwa, patrzeć'],
      pick: ['Raz, dwa, kopać', 'Liczyć bryły'],
      hammer: ['Raz, dwa, stuk', 'Liczyć gwoździe'],
      build: ['Raz, dwa, grzać', 'Liczyć iskry'],
      test: ['Raz. Dwa. Próba', 'Nie na słowo. Próba', 'Liczyć stuki'],
      tear: ['Raz, dwa, precz', 'Liczyć gruz'],
      seal: ['Raz, dwa, wosk', 'Liczyć pieczęcie'],
      raven: ['Raz, dwa, kruk', 'Liczyć pióra…'],
      plan: ['Kreska. Druga.', 'Liczyć kroki'],
      think: ['Dwa plus dwa…', 'Liczyć w głowie…', 'Jeszcze raz liczyć…'],
      write: ['Rachunek spisać…', 'Słupek pod słupkiem…'],
      wait: ['Raz… dwa… trzy…', 'Liczyć krople…'],
      report: ['Meldunek. Same liczby.'],
    },
  },
  // Chichot i miara: kocha huk, więc mierzy trzy razy.
  Lont: {
    motto: 'Hehe. Bum?',
    lines: {
      read: ['Hehe. Czytać', 'Runy z miarką…'],
      torch: ['Opukiwać ścianę', 'Stuk… puste?'],
      scout: ['Zaglądać w dziury', 'Chodzić z miarką'],
      pick: ['Wiercić dziurkę', 'Hehe. Wiercić'],
      hammer: ['Trzy miary i ciach', 'Ciąć po kresce'],
      build: ['Hehe. Ogień!', 'Iskra… hehe…'],
      test: ['Mały huk, próba', 'Palec na loncie…'],
      tear: ['Miara, miara, bum', 'Hehe… bum?'],
      seal: ['Lont zgasić, wosk', 'Hehe. Pieczęć'],
      raven: ['Kruk, uszy zatkać', 'Hehe. Słać kruka'],
      plan: ['Krzyżyk: tu bum', 'Mierzyć kroki'],
      think: ['Mierzyć lont…', 'Hehe… a gdyby bum?', 'Trzeci raz mierzyć…'],
      write: ['Sadzą skrobać…', 'Hehe. Pisać…'],
      wait: ['Lont się tlić…', 'Uszy zatkać…'],
      report: ['Meldunek. Uszy całe.'],
    },
  },
}

function linesFor(mate: KruxMate, doing: KruxActivity): readonly string[] | null {
  if (doing.verb === HANDBACK_VERB) return MATE_VOICE[mate].lines.report
  return doing.scene === 'horn' || doing.scene === 'ask' ? null : MATE_VOICE[mate].lines[doing.scene]
}

// Krok wysłanego kumpla w dymku. Ork bez imienia nie ma swojej gadki: zostaje mu podpis narzędzia
// bez „Krux” na początku.
export function mateStep(mate: KruxMate | null, doing: KruxActivity): string {
  const lines = mate === null ? null : linesFor(mate, doing)
  const words = lines === null ? doing.verb.replace(/^Krux /u, '') : pick(lines, (doing.startedAt ?? 0) / LINE_MS)
  return doing.target ? `${words} ${doing.target}` : words
}
