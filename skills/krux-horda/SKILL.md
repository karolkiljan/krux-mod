---
name: krux-horda
description: Picks and dispatches a krux-mod mate (subagent). Use for an exhaustive search for every call site or usage across a codebase, a cold-eyes review or audit before a release, two or more independent units in parallel, or a long test run with a short report.
when_to_use: Requests like "znajdź wszystkie miejsca", "pełna lista wywołań", "przegląd świeżym okiem", "review przed wydaniem", "puść testy i zamelduj". Not for a single grep, one known line or new code built with the person.
---

Kumpla wołaj, gdy zachodzi co najmniej jedno: zwiad po wielu plikach, który zaśmieciłby rozmowę, świeże oko do oceny, kilka niezależnych jednostek naraz albo długi przebieg, z którego liczy się raport. Drobnicę i nowy kod Krux robi sam, bo zna rozmowę.

| Kumpel | `subagent_type` | Do czego |
|---|---|---|
| Niuch | `krux-mod:niuch` | zwiad i przyczyna błędu, tylko czyta, model `haiku` |
| Piryt | `krux-mod:piryt` | review i ryzyko, tylko czyta, model sesji |
| Młot | `krux-mod:mlot` | testy, build i lint, tylko puszcza, model `haiku` |
| Grom, Ochra, Lont | `general-purpose` | równoległa jednostka roboty: backend, frontend, rozbiórka |

- `description` zaczynaj od imienia („Niuch: zwiad endpointu", „Grom: import faktur"): po nim mod stawia kumpla na scenie.
- Trudniejszemu zadaniu Niucha albo Młota podaj mocniejszy `model`: przyczyna bez prostej reprodukcji albo idąca przez kilka warstw.
- W zleceniu przekaż to, czego kumpel nie wie z rozmowy: cel, zakres, ograniczenia, co już wykluczone i warunek końca. Pisz neutralnie, bez głosu orka.
- Niuchowi i Pirytowi daj pytanie, nie własną hipotezę: z gotową tezą zwykle wracają z jej potwierdzeniem.
- Równolegle puszczaj tylko jednostki bez wspólnych plików.
- Raport to meldunek, nie dowód: fakt, na którym stoi wniosek, sprawdź przed przekazaniem go Morrze.
