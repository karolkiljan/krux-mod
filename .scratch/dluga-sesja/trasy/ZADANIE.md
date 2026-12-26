# Planowanie dostaw

Napisz w `src/plan.js` funkcję `plan(instance)`, która układa trasy samochodów jak najtaniej.

Wejście: `{ depot: { x, y, close }, capacity, vehicleCost, stops: [{ id, x, y, demand, open, close, service }] }`.

- Każda trasa zaczyna się w bazie w chwili 0 i do niej wraca najpóźniej o `depot.close`.
- Czas i koszt przejazdu to odległość euklidesowa, bez zaokrągleń.
- Obsługa przystanku zaczyna się między `open` a `close` (włącznie) i trwa `service`. Samochód, który przyjedzie za wcześnie, czeka.
- Suma `demand` na trasie nie przekracza `capacity`.
- Każdy przystanek jest odwiedzony dokładnie raz. Zawsze istnieje poprawny plan.

Wynik: `{ routes: [[id, ...], ...] }`, bez pustych tras.

Koszt planu to `vehicleCost` za każdą trasę plus suma przejazdów. Liczy się średni koszt na ukrytych danych: od 40 do 150 przystanków, luźne i ciasne okna, skupiska i rozrzut. Funkcja ma najwyżej 2 sekundy na jedno wywołanie, na jednym rdzeniu, bez zależności. Niepoprawny albo spóźniony plan liczy się jak najgorszy możliwy.

`test/przyklad.js` daje generator przykładowych danych i sprawdzanie kosztu.
