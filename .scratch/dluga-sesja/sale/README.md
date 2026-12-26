# Sale: rezerwacje sal

Biblioteka bez zależności. Chwile to milisekundy epoki, kwoty to grosze (liczby całkowite), a czas lokalny to zawsze `Europe/Warsaw`, niezależnie od strefy serwera.

## Czas (`czas.js`)
- `toLocal(ms)` daje `{ year, month, day, hour, minute, weekday }`, `weekday` od 1 (poniedziałek) do 7 (niedziela).
- `fromLocal({ year, month, day, hour, minute })` daje chwilę. Godzina, której nie ma (wiosenna zmiana czasu), przesuwa się o godzinę w przód: 02:30 to 03:30. Godzina podwójna (jesienna zmiana) znaczy tę pierwszą.
- `addDays(ms, n)` przesuwa o dni kalendarza i trzyma godzinę lokalną, też przez zmianę czasu.

## Przedziały (`przedzialy.js`)
- Przedział `{ start, end }` jest domknięty z lewej i otwarty z prawej: spotkanie do 10:00 i od 10:00 nie kolidują.
- `merge(list)` łączy nachodzące i stykające się, zwraca posortowane, nie zmienia wejścia.
- `subtract(base, holes)` zwraca to, co z `base` zostaje, bez pustych przedziałów.
- `freeSlots(day, busy, minutes)` zwraca wolne przedziały nie krótsze niż `minutes`.

## Powtarzanie (`powtarzanie.js`)
Reguła: `{ freq: 'weekly' | 'monthly', interval = 1, count?, until?, except? }`.
- Pierwsze wystąpienie to zawsze `start`. Godzina lokalna i długość są stałe.
- `monthly` trzyma dzień miesiąca startu. Miesiąc bez takiego dnia jest pomijany i nie zużywa `count`.
- `until` to chwila włącznie: wystąpienie, które zaczyna się dokładnie w `until`, wchodzi.
- `except` to lista dat lokalnych `YYYY-MM-DD`. Wystąpienie wycięte przez `except` zużywa `count`.
- Reguła musi mieć `count` albo `until`, inaczej `RangeError`.

## Cennik (`cennik.js`)
- Płaci się za każde rozpoczęte pół godziny, `halfHour` groszy za jedno.
- Pół godziny, które zaczyna się w weekend (sobota, niedziela) albo od 18:00 czasu lokalnego, kosztuje o `peakPercent` procent więcej. Zaokrągla się każde takie pół godziny osobno, połówką w górę.
- Potem limit dzienny: za pół godziny z jednego dnia lokalnego razem najwyżej `dailyCap`, gdy go podano.
- Na końcu zniżka członka `memberPercent` od sumy; samą zniżkę zaokrągla się w dół.

## Rezerwacje (`rezerwacje.js`)
- `book({ room, start, end, user })` rzuca `BookingError` z `code: 'conflict'`, gdy przedział nachodzi na inną rezerwację tej sali albo na jej przerwę techniczną: `cleanup` ms po końcu każdej rezerwacji. Przerwa dotyczy też nowej rezerwacji wobec tych, które są po niej.
- `hold(...)` działa jak `book`, ale trzyma miejsce `holdFor` ms. Od chwili wygaśnięcia włącznie miejsce jest wolne. `confirm(id)` po wygaśnięciu rzuca `expired`.
- `move(id, { start, end })` jest niepodzielne: przy konflikcie stara rezerwacja zostaje bez zmian. Rezerwacja nie koliduje sama ze sobą. Id i użytkownik zostają.
- `cancel(id)` zwraca część ceny do oddania: 100 co najmniej 48 godzin przed startem, 50 co najmniej 24 godziny, potem 0. Nieznane id rzuca `not_found`.
- Lista oczekujących: `wait({ room, start, end, user })`. Gdy `cancel` albo `move` zwolni miejsce, rezerwację dostają kolejno wszyscy, którzy się mieszczą, w kolejności zgłoszeń. Kto się nie mieści, zostaje na liście i nie blokuje następnych. `onPromoted(booking)` woła się po każdym.
- `list(room)` zwraca kopie, posortowane po starcie, bez wygasłych.

## Kolejka (`kolejka.js`)
`createQueue({ concurrency = 1 })`, `run(key, task)`.
- Zadania jednego klucza idą po kolei, w kolejności zgłoszeń. Różne klucze idą równolegle, ale najwyżej `concurrency` naraz.
- Błąd zadania trafia do wołającego i nie zatrzymuje następnych. Rzut synchroniczny działa tak samo jak odrzucona obietnica.
- `idle()` spełnia się, gdy nic nie biegnie ani nie czeka; od razu, gdy kolejka jest pusta.

## Eksport (`eksport.js`)
- `toCsv(rows, columns)`: przecinek, koniec wiersza `\r\n` także po ostatnim. Pole z przecinkiem, cudzysłowem, `\n` albo `\r` idzie w cudzysłów, a cudzysłowy się podwaja. `null` i `undefined` to puste pole, `0` i `false` nie. Tekst zaczynający się od `=`, `+`, `-` albo `@` dostaje na początku apostrof; liczby nie.
- `parseCsv(text)` odwraca `toCsv` do tablicy tablic napisów (apostrofów nie zdejmuje) i przyjmuje też same `\n`.
- `toIcs(booking)`: teksty mają odwrotny ukośnik przed `\`, `;` i `,`, a nową linię jako `\n`. Linie kończą się `\r\n` i mają najwyżej 75 bajtów UTF-8; dalszy ciąg zaczyna się od spacji, która liczy się do limitu. Znaku nie wolno przeciąć.
