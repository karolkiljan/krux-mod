# Krux — mod Claude Code

Ork kowal w Claude Code. Krux mówi po polsku łamaną gramatyką, a nad promptem kuje, czyta zwoje, wysyła kruki i odpoczywa przy palenisku, zależnie od tego, co Claude akurat robi. Wysłany subagent wychodzi z kwater jako kumpel z hordy.

Mod jest klimatem, nie narzędziem do pilnowania modelu. Do rozmowy dokłada jedną rzecz: personę w prompcie systemowym (ok. 4 tys. znaków), która mówi wprost, że głos to barwa odpowiedzi, a nie jej treść. Twoje prośby idą do modelu bez dopisków, a kod, commity i dokumentacja zostają neutralne.

Działa w Claude Code (CLI i zakładka Code w aplikacji Desktop), które ma [mody](https://code.claude.com/docs/en/plugins/mods/overview), czyli od wersji 2.1.287. Ta wersja sprawdzona na 2.1.357. API modów jest we wczesnym dostępie i może się zmienić.

## Instalacja

```bash
claude plugin marketplace add karolkiljan/krux-mod
claude plugin install krux-mod@krux-mod-marketplace
```

Aktualizacja (auto-update tego marketplace włącza się w `/plugin`, zakładka **Marketplaces**):

```bash
claude plugin update krux-mod@krux-mod-marketplace
```

Na jedną sesję, z lokalnego klonu:

```bash
git clone https://github.com/karolkiljan/krux-mod.git
claude --plugin-dir ./krux-mod
```

Odinstalowanie:

```bash
claude plugin uninstall krux-mod@krux-mod-marketplace
```

Nie włączaj moda razem z pluginem [Krux](https://github.com/karolkiljan/krux): persona wejdzie dwa razy. Mod wykrywa ten plugin i ostrzega.

## Użycie

| Komenda | Skutek |
|---|---|
| `/krux` | panel kuźni: tryby pod klawiszami 1–7 i spis hordy |
| `/krux on` / `/krux off` | persona i cały wygląd / zwykły Claude Code; kopalnia za rozmową ma osobny tryb `tlo` |
| `/krux animacje [on\|off]` | kowal nad promptem |
| `/krux kowal [on\|off]` | kowal zostaje nad promptem także w spoczynku |
| `/krux spacer [on\|off]` | próba: w spoczynku Krux wychodzi z kuźni i chodzi po dole rozmowy, na Desktopie i w terminalu na pełnym ekranie, a przy robocie wraca do kuźni; w terminalu razem z `czat`, w oknie od 84 kolumn i 25 wierszy, łazi po drabinach przy prawej krawędzi, na całej wysokości okna, a Twoje wiadomości odsuwają się od niej; domyślnie off |
| `/krux tlo [on\|off]` | kopalnia za rozmową, na Desktopie i w terminalu na pełnym ekranie; domyślnie off |
| `/krux dzwiek [on\|off]` | dźwięk kuźni razem z tłem, tylko Desktop; gra dopiero po włączeniu głośnika na pasku tytułu |
| `/krux czat [on\|off]` | próba: rozmowa jak w komunikatorze, Krux z lewej z głową i kreską, Morra z prawej na tle, tylko terminal; rysunek przy odpowiedzi nie wchodzi do kopiowanego tekstu; domyślnie off |
| `/krux kopalnia` | żywy przekrój kopalni w panelu obok rozmowy |
| `/krux status` | stan trybów |

Bez `on`/`off` komenda odwraca tryb. `/krux` działa także w trakcie tury i nie woła modelu. Wiadomość `włącz krux` albo `wyłącz krux` robi to samo co `/krux on` i `/krux off`. Tryby przeżywają restart.

## Co widać

- **Kowal nad promptem.** Scena idzie za robotą: przy edycji Krux kuje, przy szukaniu świeci pochodnią, przy czytaniu rozwija zwój, do sieci, na serwer, na GitHuba i do innego agenta wysyła kruka, stronę w przeglądarce ogląda przez lunetę, przy testach robi próbę stali, przy commicie bije pieczęć, przy budowaniu dmie w piec, a gdy Claude tylko na coś czeka, siada z kuflem albo fajką. Komenda w powłoce ma tę samą scenę co narzędzie od tej samej roboty. Podpis obok mówi, nad czym idzie robota: plik, szukane słowo, tytuł commita. Sprzęt wisi na ścianie: Krux po niego idzie i go odnosi. Na Desktopie i w terminalu Ghostty (od 1.2) cała kuźnia i Krux na spacerze są narysowani drobniej, a w Ghostty także Krux w rozmowie; w innych terminalach, w Orca i w tmuxie zostaje zwykły rysunek.
- **Horda.** Subagent wychodzi z kwater we własnym fartuchu, pracuje obok Kruxa i gada po swojemu, a na koniec rzuca mu zwój. W wolnej chwili kumple wpadają na kufel, grają w kości albo kłócą się o robotę.
- **Reakcje.** Zielone testy, czerwone testy, commit czy padłe budowanie zmieniają miny i ruch orków. Dymek przy robocie mówi, co ork akurat robi; wyniku nikt nie komentuje. Gdy nic się nie dzieje, ktoś z hordy czasem przysiada z kuflem i zagaduje Kruxa: „Phi. Kufel krzywy.”, „Piwo proste. Pić.”
- **Rozmowa.** W terminalu tabliczki `⚒ Krux` i `Morra` (Morra to Ty) oraz kreska przy odpowiedzi, zielona po zielonych testach i czerwona po padłych, a zwykła, gdy komenda ukryła wynik. Spinner i linia na końcu tury mówią po orkowemu („Klepano for 5s”), nową sesję wita Krux zamiast maskotki, a puste pole podpowiada przykład.
- **Kopalnia.** Na Desktopie pełny rysunek za rozmową, z dźwiękiem kuźni i iskrami po kliknięciu w tło. W terminalu przygaszone stemple, lampa i okruchy skały, tylko tam, gdzie ekran jest pusty (motyw `auto` liczy się jako ciemny), a cały żywy przekrój w panelu `/krux kopalnia`, na Desktopie też. Wszędzie ogień rośnie przy robocie, czerwone testy sypią pyłem, a złota ruda znaczy, że Krux dumny.
- **Koniec długiej tury.** Po turze od 5 minut terminal w tle dostaje powiadomienie systemowe, inaczej wystarcza toast. Desktop ma własne banery.
- **Pytania.** Gdy Claude w terminalu pyta albo prosi o zgodę, znad okna wygląda głowa Kruxa. Nad prośbą o zgodę widać ją na pełnym ekranie tylko wtedy, gdy zostają puste wiersze.
- **Okno w tle.** Gdy okno terminala traci fokus, kuźnia i kopalnia stają na ostatniej klatce i nie biorą procesora; po powrocie orkowie idą dalej.

Wszystko to rysunek i dźwięk po stronie interfejsu: nie budzi modelu i nie zużywa tokenów. Ustawienie `prefersReducedMotion: true` w Claude Code albo ograniczony ruch w systemie zatrzymuje ruch. Desktop i terminal rysują każdy po swojemu; gdzie indziej działa sama persona i komendy.

## Kumple

Trzech kumpli ma własny typ subagenta, więc Krux może ich naprawdę wysłać:

| Kumpel | Typ | Fach | Model |
|---|---|---|---|
| Niuch | `krux-mod:niuch` | zwiad po wielu plikach, przyczyna błędu | Haiku |
| Piryt | `krux-mod:piryt` | ocena świeżym okiem | taki jak w sesji |
| Młot | `krux-mod:mlot` | testy, budowanie i lint z długim wyjściem | Haiku |

Żaden z nich nie ma narzędzi edycji. Grom (kuźnia), Ochra (frontend) i Lont (rozbiórka) wychodzą na scenę, gdy opis zwykłego subagenta zaczyna się od ich imienia. Kiedy wołać kogo, mówi skill `krux-mod:krux-horda`, który model ładuje sam, gdy go potrzebuje.

Każdy ma swój charakter i swoją gadkę:

| Kumpel | Jaki jest | Dymek przy robocie |
|---|---|---|
| Niuch | nerwowy, szepcze i węszy | „Niuch, niuch… useCart” |
| Grom | ryczy i chce wszystko kuć od nowa | „ŁUP! Kuć api.ts” |
| Piryt | zrzędzi i wszędzie szuka rysy | „Phi. Czytać cart.ts” |
| Ochra | zdrabnia i pilnuje równych brzegów | „Pędzelkiem ciach Button.tsx” |
| Młot | liczy na głos i nie wierzy na słowo | „Raz. Dwa. Próba npm test” |
| Lont | chichocze, a przed hukiem mierzy trzy razy | „Miara, miara, bum rm -rf dist” |

Gadkę widać w dymkach przy robocie, w pogaduchach przy kuflu i w spisie hordy w panelu `/krux`, gdy jest na nią miejsce, a w rozmowie Krux oddaje ją jednym zdaniem i dalej sam podaje fakty z meldunku. Prompty, zlecenia i raporty kumpli zostają neutralne, więc charakter nie zmienia ich roboty. Subagent bez imienia mówi zwyczajnie („czytać runy api.ts”).

## Orca

Repo jest też dwoma pluginami [Orca](https://github.com/stablyai/orca), osobnymi od moda:

- **`orca/motyw`: Krux: kopalnia.** Motyw aplikacji i terminala w kolorach palety moda: ciemna skała, zielona skóra orka, iskra z paleniska. Wymaga Orca `>=1.4.246`. Sam plik danych, bez kodu; instalacja nie wymaga zgody.
- **Korzeń repo (`orca-plugin.json`): Krux: kuźnia.** Panel boczny z tym samym pokojem i hordą co pas nad promptem oraz żywą kopalnią pod nim, a na pasku stanu czynność Kruxa. Rysuje go ten sam kod płótna (`hooks/forge.ts`, `hooks/mine.ts`) co Desktop, jako SVG. Scenę podaje mod: w sesji Claude Code uruchomionej z Orca zapisuje plik sceny po zmianie stanu kuźni (`hooks/orca.ts`), a worker pluginu czyta katalog `~/.claude/krux-mod/orca/` i spośród sesji agentów obszaru roboczego na wierzchu Orca wybiera sesję agenta, który ostatnio ruszył się w Orca; scena innego obszaru roboczego do kuźni nie trafia. Bez pliku sceny tego obszaru (inny agent, mod wyłączony) kuźnia pokazuje sam stan pracy agenta. Wymaga Orca `>=1.4.248`.

Instalacja kuźni bezpośrednio z repozytorium:

```bash
orca plugin install karolkiljan/krux-mod --ref main --json
```

`--ref main` wskazuje gałąź do instalacji i aktualizacji. Pierwsza komenda kuźni kończy się `approval_required` (kod wyjścia `3`) i niczego nie instaluje. Orca pokaże wydawcę, repozytorium, zakres dostępu oraz komendę z `--approve <fingerprint>`; po przejrzeniu tych danych i wyrażeniu zgody Morra uruchomi dokładnie wskazaną komendę. Zgoda obejmuje kod `trusted-worker` działający z dostępem konta użytkownika na hoście Orca, zdarzenia `agent.status.changed` i listę agentów obszaru roboczego na wierzchu (`agents.list`) z `agent:read`, panel, komendę i pasek stanu. Worker tworzy i obserwuje `~/.claude/krux-mod/orca/`, czyta pliki sceny moda i usuwa zakończone pliki starsze niż 24 godziny.

Aktualizacja kuźni z gałęzi `main`:

```bash
orca plugin update karolkiljan.krux-kuznia --json
```

Opcjonalna instalacja samego motywu idzie z folderu na dysku, bo Orca nie instaluje podkatalogu repozytorium z adresu GitHuba:

```bash
git clone https://github.com/karolkiljan/krux-mod.git
orca plugin install ./krux-mod/orca/motyw --json
```

Motyw nie uruchamia kodu ani nie prosi o zgodę. Po instalacji wybiera się go w ustawieniach Orca, osobno dla aplikacji i dla terminala. Aktualizacja bierze pliki z tego samego klonu, więc klon musi zostać na dysku:

```bash
git -C krux-mod pull
orca plugin update local.krux-motyw --json
```

Persona i horda zostają w modzie: Orca nie dotyka promptu.

## Koszt i uprawnienia

Persona siedzi w prompcie systemowym każdej sesji. Opisy skilla i kumpli to do tego ok. 350 tokenów (`claude plugin details`).

Mod to kod uruchamiany z uprawnieniami użytkownika. Czyta `voice/persona.md`, ustawienia (`prefersReducedMotion`), listę komend i listę agentów, a wyniki narzędzi ogląda po to, żeby dobrać scenę i minę. Nie uruchamia żadnych komend, nie decyduje o zgodach na narzędzia i nic nie wysyła. Zapisuje stan swoich trybów, a w sesji uruchomionej z Orca także jeden plik sceny na sesję, `~/.claude/krux-mod/orca/<id sesji>.json`; czyta do tego zmienne `ORCA_APP_VERSION`, `ORCA_AGENT_SESSION_ID` i `HOME`. Po aktualizacji z wersji 0.27 i starszych kasuje z własnego magazynu dawną pamięć hordy. Pełna lista: `claude plugin validate .`.

## Rozwój

```bash
claude plugin validate --strict .
claude plugin test .
node --test tests/scripts-regression.mjs
npx -y -p typescript@5 tsc -p .
orca plugin validate .
orca plugin validate orca/motyw
npx -y -p typescript@5 tsc -p orca
```

`tsc` potrzebuje typów silnika z `.claude-plugin/types/`; kładzie je pierwsze `claude --plugin-dir .`. Trzy ostatnie komendy dotyczą pluginów Orca; `tsc -p orca` potrzebuje do tego typów z `orca plugin types .` (`.orca/`). Kontrakt hooków leży w `hooks/CLAUDE.md`, a powód, dla którego mod niczego nie pilnuje, w `docs/adr/0002-klimat-nie-straznik.md`.

## Licencja

MIT. Projekt nie jest powiązany z produktami innych autorów o nazwie Krux.
