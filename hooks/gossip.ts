// Pogaduchy przy kuflu: w spoczynku kumpel przynosi kufle, siada z Kruxem przy ogniu i mówi jedno
// zdanie, a Krux odpowiada. To sam rysunek: model tych słów nie widzi, a wybiera je płótno.
//
// Do 0.28.0 dymek w spoczynku wisiał bez przerwy i oceniał wyniki, czasem na wyrost. Tu nikt nie wie,
// co działo się w sesji, więc gada się tylko o życiu kuźni: kufel, gulasz, kwatery, kanarek. Bez roboty
// i jej wyniku, bez cyfr i bez Morry, kumple i Krux bez rodzaju (testy). Każde zdanie Kruxa ma sens
// także czytane samo: to głos modelu, więc „Krux nie wiedzieć” minutę po odpowiedzi brzmiałoby jak
// komentarz do niej.

import type { KruxMate } from '../types'

// Najwyżej tyle komórek: zdanie ma dać się przeczytać jednym spojrzeniem znad odpowiedzi.
export const SAID_CELLS = 28
export const REPLY_CELLS = 24

// Klatki scenki, od–do, w których stoi dymek kumpla, a po nim Kruxa. Tekst pisze się po 3 znaki na
// klatkę, więc całe zdanie stoi potem jeszcze ok. 2,5 s, a krótsza odpowiedź ok. 2 s.
export const GOSSIP_SAYS = [22, 50] as const
export const GOSSIP_REPLIES = [52, 72] as const

export type Gossip = readonly [said: string, reply: string]

export const GOSSIP: Record<KruxMate, readonly Gossip[]> = {
  Niuch: [
    ['Cii… w kwaterach coś ryczeć…', 'Grom. Przez sen.'],
    ['Niuch, niuch… gulasz?', 'Nie. Skarpety Piryta.'],
    ['Psst… Grom spać z misiem…', 'Miś? Krux nie widzieć.'],
    ['Cii… Skarbnik nocą łazić…', 'Zimno mu. Nalać.'],
    ['Nos mówić… dolać jeszcze…', 'Mądry nos. Dolać.'],
  ],
  Grom: [
    ['GROM UMIEĆ SZEPTAĆ!', 'Echo jeszcze wracać.'],
    ['NALAĆ! PO SAME BRZEGI!', 'Ciszej. Kanarek spać.'],
    ['GULASZ! GOTOWAĆ OD NOWA!', 'Dobry gulasz. Zostawić.'],
    ['KTO ZJEŚĆ SER GROMA?!', 'Kanarek. Na pewno.'],
    ['PIOSENKA! OD POCZĄTKU!', 'Znowu ta o kozie…'],
  ],
  Piryt: [
    ['Phi. Kufel krzywy.', 'Piwo proste. Pić.'],
    ['Ech. Ława skrzypieć.', 'To nie ława. To kolana.'],
    ['Phi. Pół kufla to piana.', 'Drugie pół to piwo.'],
    ['Zupa za słona. Jak zawsze.', 'Trzy miski. Jak zawsze.'],
    ['Ech… nawet miło tu.', 'Krux nikomu nie mówić.'],
  ],
  Ochra: [
    ['Pianka jak chmureczka…', 'Krux mieć z niej wąsy.'],
    ['Kufelek w kwiatuszki?', 'W czaszki. Małe.'],
    ['Kanarkowi uszyć kocyk…', 'W krateczkę. Ciepły.'],
    ['Krukowi wpiąć kokardkę…', 'Kruk już uciekać.'],
    ['Równiutko nalane. Ślicznie.', 'Aż żal pić. Ale pić.'],
  ],
  Młot: [
    ['Raz łyk. Dwa łyki. Trzy…', 'Pić, Młot. Nie liczyć.'],
    ['Owce liczyć. Jednej brak.', 'Zasnąć i bez niej.'],
    ['Klusek pięć. Rano sześć.', 'Mmm… jakich klusek?'],
    ['Lont chrapać. Sto dwa razy.', 'Młot liczyć całą noc?'],
    ['Kufle dwa. Orki dwa. Zgoda.', 'To stuknąć jeszcze raz.'],
  ],
  Lont: [
    ['Hehe. Kufel zrobić bum?', 'Nie w kuźni, Lont.'],
    ['Hehe… brwi odrastać!', 'Lewa brew jeszcze nie.'],
    ['Gulasz z iskrą. Hehe.', 'Stąd garnek w suficie.'],
    ['Trzy miary i… korek pyk!', 'Uwaga na kanarka…'],
    ['Hehe. Pirytowi pod ławę…', 'Lont, zgasić. Teraz.'],
  ],
}

// Kto z pary mówi, co i od ilu klatek.
export type Saying = { who: 'host' | 'guest'; text: string; t: number }

// Dymek w klatce `t` scenki: najpierw kumpel, który przyszedł, potem Krux. Poza tym cisza.
export function gossipAt(mate: KruxMate, line: number, t: number): Saying | null {
  const [said, reply] = GOSSIP[mate][line % GOSSIP[mate].length]!
  if (t >= GOSSIP_SAYS[0] && t < GOSSIP_SAYS[1]) return { who: 'guest', text: said, t: t - GOSSIP_SAYS[0] }
  if (t >= GOSSIP_REPLIES[0] && t < GOSSIP_REPLIES[1]) return { who: 'host', text: reply, t: t - GOSSIP_REPLIES[0] }
  return null
}
