# Krux — mod Claude Code

Ork kowal w Claude Code. Krux mówi po polsku łamaną gramatyką, a nad promptem kuje, czyta zwoje, wysyła kruki i odpoczywa przy palenisku, zależnie od tego, co Claude akurat robi. Wysłany subagent wychodzi z kwater jako kumpel z hordy.

Mod jest klimatem, nie narzędziem do pilnowania modelu. Do rozmowy dokłada jedną rzecz: personę w prompcie systemowym (ok. 4 tys. znaków), która mówi wprost, że głos to barwa odpowiedzi, a nie jej treść. Twoje prośby idą do modelu bez dopisków, a kod, commity i dokumentacja zostają neutralne.

Działa w Claude Code (CLI i zakładka Code w aplikacji Desktop), które ma [mody](https://code.claude.com/docs/en/plugins/mods/overview), czyli od wersji 2.1.287. Ta wersja sprawdzona na 2.1.354. API modów jest we wczesnym dostępie i może się zmienić.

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
| `/krux` | panel kuźni: tryby pod klawiszami 1–5 i spis hordy |
| `/krux on` / `/krux off` | persona i cały wygląd / zwykły Claude Code; kopalnia za rozmową ma osobny tryb `tlo` |
| `/krux animacje [on\|off]` | kowal nad promptem |
| `/krux kowal [on\|off]` | kowal zostaje nad promptem także w spoczynku |
| `/krux tlo [on\|off]` | kopalnia za rozmową, na Desktopie i w terminalu na pełnym ekranie; domyślnie off |
| `/krux dzwiek [on\|off]` | dźwięk kuźni razem z tłem, tylko Desktop; gra dopiero po włączeniu głośnika na pasku tytułu |
| `/krux kopalnia` | żywy przekrój kopalni w panelu obok rozmowy |
| `/krux status` | stan trybów |

Bez `on`/`off` komenda odwraca tryb. `/krux` działa także w trakcie tury i nie woła modelu. Wiadomość `włącz krux` albo `wyłącz krux` robi to samo co `/krux on` i `/krux off`. Tryby przeżywają restart.

## Co widać

- **Kowal nad promptem.** Scena idzie za robotą: przy edycji Krux kuje, przy szukaniu świeci pochodnią, przy czytaniu rozwija zwój, przy sieci wysyła kruka, przy testach robi próbę stali, przy commicie bije pieczęć, przy budowaniu dmie w piec. Sprzęt wisi na ścianie: Krux po niego idzie i go odnosi.
- **Horda.** Subagent wychodzi z kwater we własnym fartuchu, pracuje obok Kruxa, a na koniec rzuca mu zwój. W wolnej chwili kumple wpadają na kufel, grają w kości albo kłócą się o robotę.
- **Reakcje.** Zielone testy, czerwone testy, commit czy padłe budowanie zmieniają miny i ruch orków. Dymek wisi tylko w trakcie roboty i mówi, co ork akurat robi; po robocie nikt nic nie komentuje.
- **Rozmowa.** W terminalu tabliczki `⚒ Krux` i `Morra` (Morra to Ty) oraz kreska przy odpowiedzi, zielona po zielonych testach i czerwona po padłych. Spinner i linia na końcu tury mówią po orkowemu („Klepano for 5s”), nową sesję wita Krux zamiast maskotki, a puste pole podpowiada przykład.
- **Kopalnia.** Na Desktopie pełny rysunek za rozmową, z dźwiękiem kuźni i iskrami po kliknięciu w tło. W terminalu przygaszone stemple, lampa i okruchy skały, tylko tam, gdzie ekran jest pusty (motyw `auto` liczy się jako ciemny), a cały przekrój w panelu `/krux kopalnia`. Wszędzie ogień rośnie przy robocie, czerwone testy sypią pyłem, a złota ruda znaczy, że Krux dumny.
- **Koniec długiej tury.** Po turze od 5 minut terminal w tle dostaje powiadomienie systemowe, inaczej wystarcza toast. Desktop ma własne banery.

Wszystko to rysunek i dźwięk po stronie interfejsu: nie budzi modelu i nie zużywa tokenów. Ustawienie `prefersReducedMotion: true` w Claude Code zatrzymuje ruch. Desktop i terminal rysują każdy po swojemu; gdzie indziej działa sama persona i komendy.

## Kumple

Trzech kumpli ma własny typ subagenta, więc Krux może ich naprawdę wysłać:

| Kumpel | Typ | Fach | Model |
|---|---|---|---|
| Niuch | `krux-mod:niuch` | zwiad po wielu plikach, przyczyna błędu | Haiku |
| Piryt | `krux-mod:piryt` | ocena świeżym okiem | taki jak w sesji |
| Młot | `krux-mod:mlot` | testy, budowanie i lint z długim wyjściem | Haiku |

Żaden z nich nie ma narzędzi edycji. Grom (kuźnia), Ochra (frontend) i Lont (rozbiórka) wychodzą na scenę, gdy opis zwykłego subagenta zaczyna się od ich imienia. Kiedy wołać kogo, mówi skill `krux-mod:krux-horda`, który model ładuje sam, gdy go potrzebuje.

## Koszt i uprawnienia

Persona siedzi w prompcie systemowym każdej sesji. Opisy skilla i kumpli to do tego ok. 350 tokenów (`claude plugin details`).

Mod to kod uruchamiany z uprawnieniami użytkownika. Czyta `voice/persona.md`, ustawienia (`prefersReducedMotion`), listę komend i listę agentów, a wyniki narzędzi ogląda po to, żeby dobrać scenę i minę. Nie uruchamia żadnych komend, nie decyduje o zgodach na narzędzia i nic nie wysyła. Zapisuje tylko stan swoich trybów; po aktualizacji z wersji 0.27 i starszych kasuje z własnego magazynu dawną pamięć hordy. Pełna lista: `claude plugin validate .`.

## Rozwój

```bash
claude plugin validate --strict .
claude plugin test .
node --test tests/scripts-regression.mjs
npx -y -p typescript@5 tsc -p .
```

`tsc` potrzebuje typów silnika z `.claude-plugin/types/`; kładzie je pierwsze `claude --plugin-dir .`. Kontrakt hooków leży w `hooks/CLAUDE.md`, a powód, dla którego mod niczego nie pilnuje, w `docs/adr/0002-klimat-nie-straznik.md`.

## Licencja

MIT. Projekt nie jest powiązany z produktami innych autorów o nazwie Krux.
