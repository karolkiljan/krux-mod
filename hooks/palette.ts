// Paleta pikseli: jeden znak siatki to jeden kolor. Osobno od scen, żeby arkusz
// klatek i fartuchy nie ciągnęły za sobą całego katalogu czynności.
export const PALETTE: Record<string, string> = {
  g: '#5c9e3a', // skóra orka
  G: '#33521f', // spodnie, zamknięte oko
  r: '#e0322b', // oko
  t: '#f0e6c8', // kieł
  b: '#7a4b2a', // skórzany fartuch
  h: '#9b6a3c', // trzonek młota
  S: '#59616b', // obuch młota
  s: '#8d969f', // kowadło
  R: '#d9381e', // rozgrzana stal
  o: '#ff8a1c', // iskra
  y: '#ffd447', // jasna iskra
  k: '#5a5450', // kamień paleniska
  c: '#2d2a28', // węgiel
  N: '#3f6f6a', // fartuch Niucha
  M: '#a33a2a', // fartuch Groma
  P: '#c9a227', // fartuch Piryta
  O: '#cc7722', // fartuch Ochry
  L: '#4f7aa3', // fartuch Młota: stalowy błękit, daleko od szarości bezimiennego, Lonta i stali
  T: '#887088', // fartuch Lonta: grafit z fioletowym odcieniem
  u: '#555555', // fartuch orka bez imienia
  v: '#7b2d5a', // aksamit szezlongu
  p: '#e8d9a8', // pergamin
  n: '#4a3b30', // atrament, węgiel rysownika
  l: '#1f5c3a', // ciemny liść krzaka
  f: '#2f7d4c', // jasny liść krzaka
  w: '#6a6f8c', // kruk
  W: '#3a7bd5', // woda
  i: '#8ec5ff', // jasna woda, szkło
  m: '#9a9a9a', // dym
  B: '#6b2f2f', // oprawa księgi
  x: '#5a3a1e', // ciemne drewno
  q: '#8a847e', // jasny kamień
  a: '#3e6b22', // trawa
  j: '#f5f5f5', // biel: pióro, papier, łuska
  d: '#b22222', // czerwony materiał, flaga
  e: '#2e4a7d', // granatowy materiał, obicie fotela
  E: '#3b2a1c', // belka, półka, oprawa sztolni
  I: '#0d0b0a', // głąb sztolni
  C: '#4a4641', // szyna, żelazo na ścianie
  U: '#6e5a3c', // grzbiety na półce
  Q: '#c8641e', // płomień pochodni
  Z: '#e8b23c', // jasny płomień pochodni, kanarek
  V: '#3f3a36', // dym znad paleniska
  7: '#141a33', // niebo w szybie: noc
  8: '#c4845a', // niebo w szybie: świt
  9: '#7aa6c8', // niebo w szybie: dzień
  0: '#a8562e', // niebo w szybie: zmierzch
}

// Kopalnia pod terminalem (`underlay.ts`): te same znaki tuż przy kolorze tła, bo nad nimi ktoś
// czyta. Osobno na ciemny i na jasny motyw.
export const UNDERLAY: Record<'dark' | 'light', Record<string, string>> = {
  dark: { V: '#2b2723', k: '#35302b', E: '#35281c', x: '#2a2017', q: '#45403a', S: '#3a4047', Z: '#a87c26', h: '#3d2f20', C: '#3a3632', Q: '#6b3d16', R: '#7d2617', o: '#9c5514', m: '#4b4743' },
  light: { V: '#e6e1d9', k: '#ddd6cc', E: '#dccdb9', x: '#e6dbcb', q: '#d6d0c6', S: '#ccd2d8', Z: '#e3b64f', h: '#d8c6ae', C: '#d3cdc4', Q: '#e2bd97', R: '#e2a294', o: '#ecb982', m: '#d5cfc6' },
}

// Fartuchy kumpli: tych znaków czynność nie używa, bo kumpel podmienia nimi 'b'.
export const MATE_APRONS: ReadonlySet<string> = new Set(['N', 'M', 'P', 'O', 'L', 'T', 'u'])

// Kolor Morry na tabliczce: chłodny błękit (człowiek, nie ork; czytelny na jasnym i ciemnym tle).
export const MORRA_COLOR = '#5b9bd5'
