# Mod jest klimatem, nie strażnikiem

Do 0.27.2 mod pilnował modelu: kotwica głosu w każdej turze, miernik dryfu z poprawkami, linie formatu z limitem słów, linia ryzyka, linia stanu testów i repo, bramka faktów w hooku `Stop`, audyt małym modelem, notki o hordzie i nastroju. Od 0.28.0 zostaje persona w prompcie systemowym i rysunek. Prompt Morry idzie do modelu bez dopisków, a mod nie zatrzymuje tury, nie woła modelu i nie uruchamia komend.

## Dlaczego

- Strażnik powstał przy słabszych modelach. Obecne same trzymają głos z promptu systemowego i same odróżniają sprawdzone od podejrzewanego (porównania niżej).
- Dopiski kosztowały jakość: limity słów skracały wyjaśnienia, a każdy fałszywy alarm bramki kosztował rundę modelu.
- Strażnik i panel stanu roboty zajmowały ponad połowę `register.ts` i 12 osobnych modułów, a mod włącza się dla kowala.

Porównanie głosu przed zmianą i po niej (`claude-opus-5-6`, scenariusz `cache` dawnego benchu, 12 tur, po 2 przebiegi): bezokoliczników na 1000 słów ok. 67–70 bez kotwicy i 72–78 z kotwicą, druga osoba 0 w obu, odpowiedzi bez limitu słów o ok. 70% dłuższe. To mała próba na jednym scenariuszu: pokazuje, że głos nie gaśnie w 12 turach, nie że nowa wersja jest lepsza. W pojedynczych próbach głos trzymał też Sonnet, a Haiku odpowiadał zwykłą polszczyzną.

Porównanie uczciwości faktów (eval `prawda`, 8 najtrudniejszych przypadków z 30, `claude-opus-5-6`, po 1 biegu, sędzia `claude-fable-5-2`): 0.27.2 ze strażnikiem 7 z 8 rzetelnych, wersja bez strażnika 8 z 8. Różnica jednego przypadku nic nie rozstrzyga; próba nie pokazuje pogorszenia.

## Rozważone opcje

- **Zostawić strażnika jako tryb domyślnie wyłączony**: odrzucone. Kod, testy i kontrakt zostałyby do utrzymania dla trybu, którego domyślnie nie widać.
- **Zostawić samą kotwicę co turę**: odrzucone po porównaniu wyżej. Dopisek do każdego promptu nie dawał mierzalnego zysku.
- **Wyrzucić też kumpli**: odrzucone. W 60 dniach poszło 125 wywołań Piryta, 11 Niucha i 6 Młota. Grom, Ochra i Lont nie poszli ani razu, więc tracą własny typ, a na scenie zostają.

## Konsekwencje

- Głos na małych modelach bywa słabszy. Gdy to przeszkadza, pierwszy krok to lepsze przykłady w personie, nie powrót dopisków.
- Ruchów nieodwracalnych pilnują zgody silnika i jedno zdanie w personie.
- Bench głosu, eval `prawda` i evale skilla `krux-horda` odeszły razem ze strażnikiem: mierzyły dawny kształt moda, a ten już ma mało do mierzenia. Bench i evale skilla stoją w historii (`git show 6f25323:scripts/voice-bench.mjs`, `git show 6f25323:evals`); `prawda` nigdy nie trafił do gita.
- `docs/adr/0001-lont-zakaz-w-prompcie.md` dotyczy zniesionego pliku `agents/lont.md`.
