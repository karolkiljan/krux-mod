# Krux — mod Claude Code

Krux jako [mod Claude Code](https://code.claude.com/docs/en/plugins/mods/overview): ta sama persona technicznego orka co w pluginie [Krux](https://github.com/karolkiljan/krux) 3.8.0 (ten sam autor; persona przeniesiona stamtąd), ale wpięta od środka. Persona siedzi w prompcie systemowym, kotwica głosu jedzie z każdą turą, a nad promptem kowal wali młotem, póki Claude pracuje.

Tylko Claude Code (CLI i zakładka Code w aplikacji Desktop), od wersji 2.1.287. Codex nie ma modów — tam dalej działa plugin Krux.

## Co daje mod, czego plugin nie dawał

| | Plugin Krux | Mod Krux |
|---|---|---|
| Persona | kontekst hooka `SessionStart`, limit 10 000 znaków | sekcja promptu systemowego, bez tego limitu |
| Po `/compact` | wstrzykiwana od nowa | nie znika, bo prompt systemowy zostaje |
| Kotwica głosu | co turę, pełna | pełna na starcie, co 6 tur i po dryfie (z cytatem i własnymi zdaniami modelu przepisanymi po orkowemu); w pozostałych turach krótka, ~200 znaków |
| Pomiar głosu | tylko benchmark offline | miernik po każdej odpowiedzi: druga osoba, gładka pierwsza osoba, brak bezokolicznika, długie zdania; ostrzeżenia przed ruchem nieodwracalnym i tekstu do wklejenia w cytacie `>` nie sądzi |
| Życie hordy | model wymyśla sam | fakty z sesji (testy, budowanie, commity, rozbiórka, edycje interfejsu), każdy kumpel z własnym charakterem, humorem z ostatniego zdarzenia i stałą parą do sporu; pierwsza wstawka sesji wspomina poprzednią sesję w tym repo; turę, kumpla, formę i miejsce wstawki wybiera kod, nie model; przy prośbie o ruch nieodwracalny horda milczy |
| Pewność | brak | z `/krux audyt on` także audyt małym modelem: zdania o przeczytanych plikach i puszczonych komendach kontra ich wyjście; bramka faktów w hooku `Stop`: odpowiedź, która twierdzi zielone testy bez świeżego zielonego przebiegu, podaje inną liczbę przeszłych niż przebieg na tablicy, wypchnięcie przy niewypchniętych commitach albo czyste drzewo przy zmianach, wraca do modelu przed końcem tury, żeby sprawdził albo dopisał poprawkę; co turę linia stanu z narzędzi (ostatni przebieg testów, stan repo); fakt tylko z wyjścia narzędzia, reszta jako hipoteza: kotwica co turę podsuwa „Krux jeszcze nie sprawdzić”, a nie gotowe „już sprawdzić”; dopytanie („na pewno?”, „skąd wiesz?”, „zmyślasz”) dostaje linię formatu, która każe najpierw sprawdzić, potem potwierdzić albo poprawić z dowodem, bez notki o hordzie i bez nastroju; przegląd i szukanie przyczyny idą bez nastroju; miernik nie karze długich zdań z zastrzeżeniem; wstawka o hordzie to fikcja z kuźni bez faktów o repo, a wspomnienie poprzedniej sesji to stan sprzed niej |
| Kompakcja | streszczenie jak leci | neutralne streszczenie z faktami dosłownie, potem pełna kotwica |
| Format odpowiedzi | brak | jedna linia formatu według rodzaju prośby (dopytanie o pewność, debug, review, plan, wyjaśnienie, pogawędka), rozpoznanej regexem bez wywołania modelu, z limitem słów; bez rozpoznania sam budżet: do 150 słów, a warunki zostają; prośba o ruch nieodwracalny (`DROP TABLE`, force push, `git checkout -- .`, `terraform destroy`, `kubectl delete`, „usuń tabelę”) dostaje linię: skutek i droga odwrotu pełnymi zdaniami |
| Tabliczki | brak | `⚒ Krux` nad odpowiedzią, `Morra` nad promptem; sam rysunek, 0 tokenów |
| Przełączniki | frazy `włącz krux` itd. | frazy dalej działają, do tego `/krux` bez tury modelu |
| Interfejs | brak | panel kuźni, pas nad promptem ze sprzętami na ścianie i drzwiami kwater hordy (orki przynoszą i odnoszą każdy rekwizyt, wezwane wychodzą z kwater do roboty, a Krux między turami czuwa przy palenisku, grają scenki, kumple czasem wpadają z kuflami, a okienko idzie za porą dnia), w terminalu i w aplikacji Desktop, słowa spinnera, etykiety w stopce |

## Instalacja

Na stałe, z GitHuba:

```bash
claude plugin marketplace add karolkiljan/krux-mod
claude plugin install krux-mod@krux-mod-marketplace
```

Od Claude Code 2.1.292 to samo jedną komendą: `claude plugin install krux-mod --marketplace karolkiljan/krux-mod`.

Aktualizacja: auto-update dla tego marketplace jest domyślnie wyłączony (włącza się go w `/plugin`, zakładka **Marketplaces**), więc nową wersję pobiera:

```bash
claude plugin update krux-mod@krux-mod-marketplace
```

Na jedną sesję, z lokalnego klonu:

```bash
git clone https://github.com/karolkiljan/krux-mod.git
claude --plugin-dir ./krux-mod
```

Zmiany w `hooks/` przeładowują się same; po zmianie w `agents/`, `skills/` albo manifeście trzeba wpisać `/reload-plugins`. Kopia z `--plugin-dir` po cichu zastępuje zainstalowany mod o tej samej nazwie, choć `claude plugin list` dalej pokazuje wiersz z marketplace jako włączony; tylko log `--debug` zapisuje `Plugin "krux-mod" from --plugin-dir overrides installed version`.

Odinstalowanie:

```bash
claude plugin uninstall krux-mod@krux-mod-marketplace
```

Nie odpalaj moda razem z pluginem Krux — oba wstrzykną personę i kotwicę, więc model dostanie wszystko podwójnie. Mod wykrywa aktywny plugin i ostrzega toastem. Wyłączenie pluginu:

```bash
claude plugin disable krux@krux-marketplace
```

## Użycie

| Komenda | Skutek |
|---|---|
| `/krux` | panel kuźni: tryby pod klawiszami 1–8, horda, palenisko |
| `/krux on` / `/krux off` | głos orka / tryb neutralny |
| `/krux konkret [on\|off]` | precyzja zakresu: tylko to, o co proszono |
| `/krux flow [on\|off]` | jeden ruch na raz, zgoda przed każdym |
| `/krux animacje [on\|off]` | kowal nad promptem |
| `/krux kowal [on\|off]` | kowal zostaje nad promptem także w spoczynku |
| `/krux sztolnia [on\|off]` | panel ze stanem roboty obok transkryptu |
| `/krux czat [on\|off]` | ramki rozmowy i awatary w terminalu |
| `/krux audyt [on\|off]` | przed końcem tury mały model (Haiku) sprawdza zdania podane jako zobaczone z wyjściem narzędzi; domyślnie off, bo każda odpowiedź ze słowami o sprawdzaniu kosztuje jedno wywołanie |
| `/krux tlo [on\|off]` | kopalnia za rozmową na całe okno, tylko w aplikacji Desktop (prototyp): iskry przy robocie, pył przy czerwonych testach, błysk rudy, gdy Krux dumny; domyślnie off, bo motyw sesji jest jeden i zastępuje motyw innego moda |
| `/krux kopalnia` | karta „Kopalnia” w Sztolni: żywy przekrój kopalni obok rozmowy w terminalu (palenisko z iskrami przy robocie, pył przy czerwonych testach, złota ruda, gdy Krux dumny); terminal nie ma tła na całe okno, więc to jego odpowiednik `/krux tlo` |
| `/krux dziennik` | otwarcie karty Dziennik w Sztolni |
| `/krux zapisz <tekst>` | zapis otwartego wątku w tablicy sesji |
| `/krux raport` | raport sesji do skopiowania |
| `/krux status` | stan trybów |

Bez `on`/`off` komenda przełącza tryb na przeciwny. `/krux` działa także w trakcie tury i nie kosztuje wywołania modelu. Stare frazy z pluginu (`włącz krux`, `wyłącz konkret`, …) dalej działają, gdy stanowią całą wiadomość. Stan trybów jest trwały i przeżywa restart sesji.

Mapa hordy ładuje się na żądanie: `/krux-mod:krux-horda`. Kumple to typy subagentów z `agents/`: `krux-mod:niuch`, `krux-mod:grom`, `krux-mod:piryt`, `krux-mod:ochra`, `krux-mod:mlot`, `krux-mod:lont`. Każdy ma fach, metodę pracy, narzędzia, model i format raportu: Niuch, Piryt i Młot nie mają narzędzi edycji, a Bash dostają do odczytu i testów; Lont rusza tylko czyste pliki śledzone przez git. Te granice stoją w prompcie kumpla, a zgody na każde wywołanie daje silnik, jak w głównej pętli (`docs/adr/0001-lont-zakaz-w-prompcie.md`). Niuch i Młot chodzą na Haiku, Niuch z `effort: high`. Wysłany typem kumpel wychodzi z kwater we własnym fartuchu, także gdy opis zadania nie ma jego imienia.

## Animacje

- **Kowal nad promptem.** Póki Claude pracuje, pasek pokazuje pikselowego orka i opis bieżącej czynności. Przy `Edit` i `Write` ork kuje stal, przy `Grep` świeci pochodnią, przy `Glob` wypatruje z krzaka, przy `Read` sięga po zwój, przy planie kreśli mapę, przy sieci i zewnętrznych narzędziach MCP wysyła kruka, przy `AskUserQuestion` drapie się pod znakiem zapytania, przy `Agent` dmie w róg. Własne narzędzie `mcp__krux-mod__watki` zachowuje scenę planowania. Przy `Bash` scena i podpis wynikają z rodzaju komendy, tej samej co w kronice: testy mają próbę stali (także `make test`, `uv run pytest`, `pnpm vitest`), commit i push pieczęć, budowanie piec, rozbiórka dynamit, odczyty i ślady gita pochodnię, instalowanie i pozostałe komendy kilof; odczyt na przedzie łańcucha (`ls && ./deploy.sh`) nie udaje zaglądania. Strumień odpowiedzi zmienia scenę także pomiędzy narzędziami: myślenie uruchamia dumanie, tekst pisanie, a początek wywołania narzędzia jego scenę; przy `Bash` scena czeka na komendę, zamiast zgadywać kilof. Narzędzia silnika też mają swoje sceny: lista zadań mapę, wiadomość do agenta kruka, czytanie wyników z tła zwój. Każda scena ma co najmniej 3 różne czynności. Scena pozostaje przez co najmniej 1,5 s; przy zmianie rekwizyt schodzi 2× szybciej, nadal przez odwrócone wejście. Narzędzie zawsze robi Krux; kumpel pojawia się tylko przy prawdziwym subagencie.
- **Horda na scenie i humory.** Kto z hordy nie pracuje, odpoczywa za drzwiami kwater, a Krux między turami czuwa przy palenisku. Wezwany kumpel wychodzi drzwiami w swoim fartuchu (Niuch, zwiad, z nory w głębi sztolni), idzie do ściany po sprzęt i wykonuje czynności wynikające z własnych narzędzi oraz strumienia myślenia i odpowiedzi. Każdy rekwizyt ma swoje miejsce na ścianie, skąd ork go przynosi i dokąd odnosi, także przy zmianie czynności po pół minuty; sprzęt kuźni wisi na hakach, a pusty hak pokazuje, czego brak. Ściana zostaje spokojna: meble, sprzęt, kanarek, drzwi i okienko, a w święta jedna rzecz przy drzwiach. Czasem, gdy Krux pracuje sam albo czuwa, wpada do niego kumpel z kwater z dwoma kuflami albo na piątkę; Krux odkłada robotę, podchodzi, a potem wraca do niej. Grom nosi hełm, Niuch ma wydłużony nos, Ochra pędzel, Lont tlący się lont. Po zakończeniu kumpel odnosi rekwizyt, rzuca Kruxowi zwój, potem wraca do kwater. Stojący Krux łapie zwój dłonią i chowa pod fartuch; zwój leci za głowami, nigdy przez oczy. Zniknięcie z listy aktywnych agentów bez zdarzenia zakończenia nie uruchamia rzutu. Gdy Krux czeka na wyniki hordy, leży na szezlongu z kuflem i nie wraca do rogu, kiedy kumpel oddaje zwój. Pas ma stałą wysokość i szerokość. Dymek nad ostatnim mówiącym orkiem odsłania po 3 znaki co 150 ms. Humory zmieniają oczy i brwi, a wynik roboty wywołuje też reakcję na płótnie: zielone testy złote iskry, czerwone robaka, udane budowanie błysk stali, nieudane sadzę, commit pieczęć, rozbiórka wybuch, zawał spadające kamienie. Krux i kumpel zmieniają też postawę: przysiad, uniesiona ręka, przydeptanie robaka albo osłona przed zawałem. Pozy leżące, siedzące i pochylone zachowują dotychczasowy ruch oraz rekwizyty: Krux na szezlongu czy w fotelu nie zrywa się na reakcję. W czynności z kanarkiem faktyczny wynik testów wywołuje śpiew i ruch skrzydeł albo opadnięcie ptaka na żerdź. Kumpel reaguje na własną robotę.
- **Horda się widzi i gada.** Mówiący ork rusza szczęką, póki dymek odsłania tekst. Kumple zerkają na tego, kto zaczyna mówić (co drugą linię, przez półtorej sekundy), a na orka, który reaguje na wynik roboty, patrzą przez całą reakcję: po zielonych testach, udanym budowaniu i commicie błyskają złotymi oczami i unoszą pięść, gdy mają wolną rękę, po smrodzie, nieudanym budowaniu, rozbiórce i zawale mrużą oczy. Krux śledzi wzrokiem kumpla, który rzuca mu zwój. Dwaj kumple przy robocie robią sobie przerwy na wspólne scenki, dobrane do roboty. Przy stole naradzają się nad mapą (pokazują palcem na zmianę, aż jeden wpadnie na pomysł) albo dyskutują: mówią na zmianę, słuchacz trzyma dłoń przy brodzie, a na zgodę ściskają sobie dłonie. Przy kuźni i w sztolni podają sobie stal, szermują się, dyskutują albo jeden pokazuje drugiemu świeżo kutą sztabkę, a ten waży ją i uznaje. Bywa też opowieść: gość mówi i macha rękami, przy „taka ruda!” rozkłada je szeroko, słuchaczowi opada szczęka, a na koniec obaj rechoczą i klepią się po udzie; z taką opowieścią gość z kwater przychodzi też do Kruxa przy ogniu. W dymkach para dyskutuje dłużej: co czwarte zdarzenie mówca odpowiada ripostą na odszczekanie pary, a wynik roboty kumpla komentuje jego para albo Krux.
- **Dłuższa praca i spoczynek.** Po 10 s pojedynczej aktywności pojawia się pot, po 30 s ork okresowo ociera czoło. Kolejne narzędzie lub faza odpowiedzi zaczyna odliczanie od nowa. Gdy Claude skończy, Krux odnosi robotę i czuwa przy palenisku, a podpis pokazuje stan spoczynku. Po 30 s bezczynności Krux zamyka oczy i pokazuje runę snu. `/krux kowal off` pozostawia pasek tylko na czas pracy.
- **Panel `/krux`.** Większa kuźnia z paleniskiem, w którym płonie ogień, przełączniki trybów i horda.
- **Sztolnia.** Panel obok transkryptu (w pełnym ekranie dokuje się z prawej) ze stanem roboty: plan z listy zadań (`✓` zrobione, `▸` w toku, `·` czeka), ostatni ukończony przebieg testów z liczbami i nazwami padających, gotowość do commita, otwarte wątki, stan repo i commity, orkowie, którzy jeszcze biegają (zadanie, czas, ostatnie narzędzie), oraz zapełnienie kontekstu, okna limitów i koszt sesji. Diffu i drzewa zmian nie dubluje: te daje `/diff` Claude Code. Krzyżyk zamyka panel na stałe, wraca przez `/krux sztolnia`.
- **Spinner.** Zamiast angielskich słówek: „Dumać”, „Skrobać runy”; przy pracy narzędzia słowo idzie za sceną, także rodzajem komendy `Bash` („Kopać” przy kopaniu, „Węszyć” przy szukaniu).
- **Stopka.** Etykiety `krux`, `konkret`, `flow` obok trybów Claude Code.

Animacja chodzi na zegarze klatek interfejsu (moduł `Client`), więc nie budzi modelu i nie zjada tokenów. W aplikacji Desktop pas i panel kuźni rysują się jako obraz SVG z tych samych klatek, przerysowywany tylko wtedy, gdy coś się rusza. `/krux animacje off` zdejmuje kowala. Ustawienie `prefersReducedMotion: true` w Claude Code zatrzymuje orków w miejscu, wyłącza reakcje, rzut zwoju, pot, ocieranie czoła, drzemkę, ruch szczęki i spojrzenia oraz pokazuje od razu pełny dymek. Tabliczki i drzewo czatu rysują się tylko w terminalu; w VS Code i na telefonie zostaje sam tekst, a persona i komendy działają wszędzie.

Nowe sceny paska:

| Scena | Kiedy | Czynności |
|---|---|---|
| `test` | testy | kanarek, próba obciążeniowa, fiolki |
| `seal` | commit i push | wosk, prasa, zwój ze sznurem |
| `build` | budowanie | piec, hartowanie, miech |
| `tear` | rozbiórka | dynamit, gruz, mur |
| `think` | strumień myślenia | ważenie rudy, liczenie kamyków, rozważanie mapy |
| `write` | strumień tekstu odpowiedzi | skrobanie run, cięcie zbędnych liter, zwijanie zwoju |

Okna zgody na narzędzia obsługuje silnik Claude Code. Mod nie podłącza `tool.check` ani nie animuje oczekiwania na zgodę.

## Orca

Repo jest też dwoma pluginami [Orca](https://github.com/stablyai/orca), osobnymi od moda:

- **`orca/motyw`: Krux: kopalnia.** Motyw aplikacji i terminala w kolorach palety moda: ciemna skała, zielona skóra orka, iskra z paleniska. Wymaga Orca `>=1.4.246`. Sam plik danych, bez kodu; instalacja nie wymaga zgody.
- **Korzeń repo (`orca-plugin.json`): Krux: kuźnia.** Panel boczny z tym samym pokojem i hordą co pas nad promptem oraz żywą kopalnią pod nim, a na pasku stanu czynność Kruxa. Rysuje go ten sam kod płótna (`hooks/forge.ts`, `hooks/mine.ts`) co Desktop, jako SVG. Scenę podaje mod: w sesji Claude Code uruchomionej z Orca zapisuje plik sceny po zmianie stanu kuźni (`hooks/orca.ts`), a worker pluginu czyta katalog `~/.claude/krux-mod/orca/` i wybiera sesję agenta, który ostatnio ruszył się w Orca. Bez pliku sceny (inny agent, mod wyłączony) kuźnia pokazuje sam stan pracy agenta. Wymaga Orca `>=1.4.248`.

Instalacja kuźni bezpośrednio z repozytorium:

```bash
orca plugin install karolkiljan/krux-mod --ref main --json
```

`--ref main` wskazuje gałąź do instalacji i aktualizacji. Pierwsza komenda kuźni kończy się `approval_required` (kod wyjścia `3`) i niczego nie instaluje. Orca pokaże wydawcę, repozytorium, zakres dostępu oraz komendę z `--approve <fingerprint>`; po przejrzeniu tych danych i wyrażeniu zgody Morra uruchomi dokładnie wskazaną komendę. Zgoda obejmuje kod `trusted-worker` działający z dostępem konta użytkownika na hoście Orca, zdarzenia `agent.status.changed` (`agent:read`), panel, komendę i pasek stanu. Worker tworzy i obserwuje `~/.claude/krux-mod/orca/`, czyta pliki sceny moda i usuwa zakończone pliki starsze niż 24 godziny.

Aktualizacja kuźni z gałęzi `main`:

```bash
orca plugin update karolkiljan.krux-kuznia --json
```

Opcjonalna instalacja samego motywu z podkatalogu repozytorium:

```bash
orca plugin install https://github.com/karolkiljan/krux-mod/tree/main/orca/motyw --json
```

Motyw nie uruchamia kodu ani nie prosi o zgodę. Aktualizacja:

```bash
orca plugin update karolkiljan.krux-motyw --json
```

Persona, kotwica głosu i horda zostają w modzie: Orca nie dotyka promptu.

## Granice

Poprawność, bezpieczeństwo i wymagany format wyprzedzają głos. Liczby, wersje, ścieżki, komendy i komunikaty błędów idą dosłownie. Kod, JSON, commit messages i opisy PR pozostają neutralne. Przed ruchem nieodwracalnym Krux przechodzi na pełne zdania: warunek, skutek, droga odwrotu.

Mod to kod uruchamiany z uprawnieniami użytkownika. Ten czyta trzy pliki z `voice/`, ustawienia (`prefersReducedMotion`), listę komend, historię sesji (`$.session.messages`, do odtworzenia kroniki i tablicy po wznowieniu), zużycie kontekstu i limitów (`$.session.usage`), listę agentów (`$.agent.list`) oraz katalog projektu i id sesji (`$.session.root`, `$.session.id`, klucz i właściciel pamięci hordy). Uruchamia do pięciu komend, wszystkich tylko do odczytu: `git status` (stan repo), `git log -n 10` (ostatnie commity), `git diff --check` i `git diff --cached --check` (białe znaki w drzewie roboczym i indeksie) oraz `git rev-list @{upstream}..HEAD` (niewypchnięte commity, gdy repo ma upstream); każda z `-c core.fsmonitor=false`, więc nie uruchamia komendy zapisanej w `.git/config` repo. Rejestruje jedno narzędzie dla modelu, `mcp__krux-mod__watki`: otwarte wątki tablicy, trzymane w stanie sesji. Dostarcza 6 typów subagentów (`agents/*.md`); uruchamia je model, gdy wyśle kumpla, z narzędziami z ich definicji i zgodami silnika, a ich opisy (razem do 700 znaków) stoją na liście typów narzędzia `Agent`. Pisze do własnego magazynu `$.store` i stanu sesji, a w sesji uruchomionej z Orca (zmienna `ORCA_APP_VERSION`) także jeden plik sceny na sesję, `~/.claude/krux-mod/orca/<id sesji>.json` (most do Orca, niżej); czyta do tego zmienne `ORCA_APP_VERSION`, `ORCA_AGENT_SESSION_ID` i `HOME`. W magazynie leżą tryby i pamięć hordy: pod kluczem `memory.<ścieżka projektu>` liczby z kroniki dwóch ostatnich sesji w tym projekcie (testy, budowanie, commity, rozbiórki, edycje) i nazwa ostatniego padłego testu. Nie wysyła niczego poza sesję. Koszt kontekstu: opisy skilla `krux-horda` i 6 typów subagentów to ~563 tokeny w każdej sesji (`claude --plugin-dir . plugin details krux-mod`, sekcja „Projected token cost”). Ten pomiar nie liczy tekstów moda: persona (`voice/persona.md`, ok. 8,9 tys. znaków) w prompcie systemowym każdej sesji, kotwica głosu w każdej turze (648 znaków co 6. turę i po dryfie, inaczej 195), a przy trybach `konkret` i `flow` po ok. 500 znaków; do tego opis narzędzia `watki`. Przy 2,5–3 znakach polszczyzny na token persona to szacunkowo 3–3,5 tys. tokenów. Pełna lista tego, co mod czyta i uruchamia: `claude plugin validate .`; inwentarz komponentów: `claude --plugin-dir . plugin details krux-mod`.

## Rozwój

```bash
claude plugin validate .
claude plugin test .
node --test tests/scripts-regression.mjs
tsc -p .
git diff --check
orca plugin validate .
orca plugin validate orca/motyw
tsc -p orca
node scripts/orca-test.mjs
```

Testy pluginu Orca mają rozszerzenie `.test.mts`: `claude plugin test` ich nie bierze, a `scripts/orca-test.mjs` puszcza `orca plugin test` na kopii bez `tests/`, bo runner Orca wziąłby z korzenia też testy moda. `tsc -p orca` wymaga typów z `orca plugin types .` (`.orca/`) i typów silnika z `.claude-plugin/types/`.

`tsconfig.json` rozszerza konfigurację i typy silnika z `.claude-plugin/types/`, które kładzie pierwsze `claude --plugin-dir .`; bez nich `tsc` kończy się błędem TS5083 i niczego nie zapisuje (`noEmit`).

Sprawdzone na Claude Code 2.1.296. API modów jest we wczesnym dostępie i może się zmienić między wersjami.

## Pomiar głosu

```bash
node scripts/voice-bench.mjs --model claude-opus-5-5 [--scenario cache|smrod] [--mode stream|resume] [--plugin-dir <katalog>]
node scripts/bench-compare.mjs baza=<katalog> wariant=<katalog> [--model <id>] [--scenario cache|smrod] [--turn N]
```

Jeden przebieg to jedna sesja. Scenariusz `cache` (domyślny, 12 tur, sam odczyt plików) pochodzi z pluginu Krux 3.8.0: te same prompty, fixture i metryki co `scripts/context-smoke.js`, więc liczby stają obok serii pluginu. Scenariusz `smrod` (7 tur) daje modelowi `Bash` do testów i `Edit`: model puszcza testy, naprawia robaka i odpowiada na pytanie o wydanie, więc kronika dostaje smród i zielone, a model linię nastroju. `--mode stream` (domyślnie) prowadzi rozmowę w jednym procesie `claude -p --input-format stream-json`, tak jak sesja interaktywna, więc mierzy krótką kotwicę i życie hordy. `--mode resume` odpala osobny proces na turę z `--resume` i sprawdza, czy mod odtwarza stan z historii. Ustawienia użytkownika, jego pluginy, hooki i MCP są odcięte (`--setting-sources local`, `--strict-mcp-config`); mod wchodzi wyłącznie przez `--plugin-dir`. Raport i surowe odpowiedzi lądują w `benchmarks/voice-bench/<czas>/`, poza gitem (`.gitignore`), żeby nie jechały w paczce pluginu; dawne przebiegi leżą na gałęzi `bench/voice-bench`.

Poza metrykami pluginu raport liczy kotwice z transkryptu: pełne (`fullAnchors`, w tym `driftFixes` z poprawką), krótkie (`shortAnchors`), notki o hordzie i o nastroju (`hordeNotes`, `moodNotes`) i łączną długość kontekstu hooka (`hookContextChars`), a do tego szablony: powtórzone zamknięcia i otwarcia odpowiedzi (`repeatedClosings`, `repeatedOpenings`), prośby o zgodę na końcu (`consentClosings`), powtórzone otwarcia wstawek o hordzie (`repeatedHordeOpenings`), wstawki w ostatnim akapicie (`hordeClosings`), kumpla w ostatnim zdaniu tury, w której notka kazała „w środku” (`middleClosings`; tury notek bench odtwarza z odpowiedzi regułą moda) i słowo „nastrój” powtórzone za linią nastroju (`moodWordEcho`). `bench-compare.mjs` liczy metryki od nowa z `responses.json` każdej serii, więc stare przebiegi liczą się tak samo jak nowe, i podaje różnicę z testem permutacyjnym; `--turn N` wypisuje odpowiedzi z tury N do czytania oczami. Notatki z wynikami A/B: `docs/research/`. Wymaga Node ≥ 22.18 (wczytuje `hooks/voice.ts` bez budowania). Przebieg `cache` to 12 płatnych tur: około $0,45 na Opusie i $0,014 na Haiku; `smrod` na Opusie kosztuje około $0,25.

## Licencja

MIT. Projekt nie jest powiązany z produktami innych autorów o nazwie Krux.
