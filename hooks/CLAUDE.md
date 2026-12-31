# Kontrakt hooków moda Krux

Mod jest klimatem: persona w prompcie systemowym i rysunek w interfejsie. Nie pilnuje modelu, nie ocenia odpowiedzi i nie dokłada nic do promptów (`docs/adr/0002-klimat-nie-straznik.md`).

Zmiana zachowania moda aktualizuje odpowiedni wiersz macierzy albo niezmiennik w tym pliku. Progi, teksty i mapy stoją w kodzie, szczegóły rysunku w testach. Kontrakt sprzed ogołocenia, z opisem każdego ruchu orków: `git show 6f25323:hooks/CLAUDE.md`.

## Moduły

```text
register.ts        wszystkie hooki moda; jedyny moduł, który zna `$`
voice.ts           tryby i komenda `/krux`, słowa spinnera, sceny i podpisy narzędzi (`describeTool`), rodzaj roboty dla kroniki (`workOf`)
shell.ts           komendy powłoki: co łańcuch robi (`shellKind`, `onlyReads`, `inBackground`, `isCommitCommand`), gdzie stoi kod wyjścia tej roboty (`exitCodes`), oraz rodzaj i cel dla pasa (`shellWork`)
roster.ts          horda w jednej tabeli: fach, odmiana imienia, para do sporu w scenkach, typ subagenta, fartuch
mate-voice.ts      gadka kumpli: linie dymka na każdy rodzaj roboty, zawołanie w panelu `/krux` i krok z celem (`mateStep`)
gossip.ts          pogaduchy przy kuflu w spoczynku: zdanie kumpla, odpowiedź Kruxa i klatki, w których stoją (`gossipAt`)
outcome.ts         czy komenda w ogóle ruszyła (`hasRun`), czy jej robota skończyła się zerem (`endedWell`), wynik testów (`testRun`), robota w tle (`isBackgroundToolCall`)
lore.ts            kronika sesji: zdarzenia z wywołań narzędzi, z których orkowie biorą miny i ruch
mood.ts            miny orków, myśli Kruxa i wybór dymka w trakcie roboty
crew.ts            przejścia sceny poza Kruxem (`crewAfter`): kumple, dymek, znaki dla płótna
band.ts            plan pasa nad promptem (`bandPlan`)
pane.ts            plan panelu `/krux` (`panePlan`): co się mieści w jego kolumnach i wierszach
forge.ts           płótno `Client`: podłoga, marsz, wyprawy po sprzęt, kwatery, scenki, odwiedziny, obchód
sprites.ts         katalog scen, oś czynności, pokój, chodnik, dymek, nakładki spojrzeń i mowy
fine-scene.ts      pas w drobnych znakach dla Desktopu i terminala, który sam je rysuje: składa scenę z tych samych części co `forge.ts`
fine.ts            drobny ork na gotowej klatce czynności; `tiles.ts` drobne rekwizyty, `fine-hearth.ts` palenisko, `smooth.ts` wygładza całą resztę
fine-walk.ts       drobny Krux poza kuźnią: stójka, marsz, skok, siedzenie, drzemka, drabina
octant.ts          siatka oktantów: 2 × 4 piksele i dwa kolory na komórkę (`crowded`, `overlay`)
terminal.ts        który terminal rysuje oktanty (`drawsOctants`)
stage.ts           warsztat czynności (`Act`), oś czasu i bezruch powierzchni (`calmed`)
acts/*.ts          czynności scen
fidget.ts          drobne gesty
apron.ts           fartuchy i znaki fachu
palette.ts         kolory pikseli i Morry
terminal-text.ts   szerokość komórek terminala
vector.ts          płótno bez `Client` i klatka jako `Svg` na Desktop: półbloki i oktanty wracają do pikseli
backdrop.ts        nieruchomy rysunek tła Desktopu i liczby dla shadera
kopalnia.ts        shader tła (`Shader`)
sound.ts           dźwięk kuźni do motywu Desktopu (`ThemeSound`)
spacer.ts          Krux w spoczynku na spacerze po dole rozmowy (`Client` pływający z `BesidePrompt`): półki z `beneath`, kroki, skoki
shaft.ts           ten sam spacer na całej wysokości okna terminala (`Client` w miejscu `Underlay`): pomosty, drabiny, droga i wspinaczka
underlay.ts        kopalnia pod terminalem (`Client` w miejscu `Underlay`)
mine.ts            płótno panelu Kopalnia (`Client`)
orca.ts            most do Orca: kształt i ścieżka pliku sceny (`OrcaScene`), klucz bez czasu zapisu, odczyt odporny na obcą wersję; czyta go też plugin Orca (`orca/`)
```

Arkusz klatek do obejrzenia scen: `npx tsx scripts/act-sheet.ts <scena|plik.ts:EKSPORT|gesty> <plik.png> [czynność|gest]`.

## Macierz zdarzeń

### Model

| Zdarzenie | Warunek | Skutek |
|---|---|---|
| `prompt.compose` | persona `on` | na końcu sekcja `krux-mod:persona`, `scope: session` |
| `prompt.submit` | cała wiadomość od człowieka (`fromPerson`) to `włącz krux` albo `wyłącz krux` | zapis trybu i jedna neutralna notka w `context` |
| `prompt.submit` | persona przełączona z panelu `/krux` | ta sama notka, raz, z następnym promptem; przepada, gdy przedtem panel wróci do poprzedniego stanu albo personę przełączy `/krux` lub fraza |
| `prompt.submit` | każdy inny tekst | nic: prompt idzie taki, jaki napisał Morra |
| `session.compact` | wątek główny, persona `on` | `COMPACT_NOTE`: streszczenie bez głosu orka |

### Sesja i komenda

| Zdarzenie | Warunek | Skutek |
|---|---|---|
| `session.start` | zawsze | tryby z `$.store`, `prefersReducedMotion`, persona z `voice/`, toast, gdy działa też plugin `krux`, rejestracja `/krux`; po starcie `sweepStore` kasuje klucze starych wersji (`memory.*`, zniesione `mode.*`) |
| `classic.SessionStart` | `clear`, `resume`, `fork` | tryby, ruch, jasny motyw i tło od nowa, bo te komendy zerują `$.state`, a `session.start` nie wraca; w sesji z Orca dawny plik sceny dostaje przedtem `ended: true` |
| `state.set` | własny atom sceny, sesja z Orca (`ORCA_APP_VERSION` i `HOME`) | most do Orca: po `ORCA_SCENE_DEBOUNCE` ms jeden zapis pliku sceny (`~/.claude/krux-mod/orca/<id sesji>.json`), tylko przy innej treści niż ostatni udany zapis; poza Orca nic, zmiennych nie czyta drugi raz do nowego startu sesji |
| `session.end` | sesja z Orca | plik sceny z `ended: true`, więc worker Orca ją pomija; zapis czekający na zegar przepada |
| `command.run` `/krux` | argumenty | przełącznik trybu, `status`, `kopalnia` (panel), pomoc albo panel kuźni |

### Tura i narzędzia

| Zdarzenie | Warunek | Skutek |
|---|---|---|
| `turn.start` | wątek główny | `working`, zerowe uderzenia tury, tura gotowa na tabliczkę, inna droga następnego spaceru; miny gasną, gdy w poprzedniej turze nic się nie stało |
| `turn.step` | zmiana rodzaju kawałka | podpis myślenia, pisania albo zapowiedzianego narzędzia; w dumaniu i pisaniu ork stoi przy stanowisku ostatniego narzędzia (`station`, bez rogu, pytania i czekania), Krux po `PHASE_SETTLE_MS` tej samej fazy bierze jej własny sprzęt; błąd gubi scenę, nie strumień |
| `tool.call` | przed `next` | scena i podpis narzędzia, w powłoce oba z tej samej części łańcucha (`shellWork`); `Agent` w toku znaczy, że Krux czeka na hordę; wznowiony kumpel (`known`) wraca na scenę; po końcu jednego z równoległych wywołań na scenę wraca to, które jeszcze trwa |
| `tool.call` | po `next`, bez `deny` | `afterTool`: kronika (tylko Krux), `red` po testach, miny i znak dla płótna na `EVENT_HOLD_MS`, bez dymka. Testy albo budowanie, o których nie wiadomo, jak się skończyły (`unclear`), nie dają znaku, a zdejmują dawną minę i dawne `red` po testach |
| `agent.spawn` | wołane z głównej pętli | kumpel na scenie: z typu (`mateOfType`), potem z imienia w opisie (`mateIn`), inaczej ork bez imienia |
| `turn.complete` | kumpel | zwój dla Kruxa i zejście ze sceny |
| `turn.complete` | wątek główny | koniec `working`; tura od `LONG_TURN_MS` woła `tellDone` z zegara: terminal w tle (`focus` równy `blurred`) dostaje powiadomienie systemowe, każdy inny przypadek, także fokus nieznany, przerwana tura i Desktop, toast |
| zegar `watchCrew` | ktoś stoi na scenie | co 2 s schodzą ci, których `$.agent.list()` nie pokazuje jako żywych (`pending`, `running`, `waiting`), ale tylko z tych, którzy stali tam przed pytaniem o listę: zabity agent nie daje `turn.complete` |

### Rysowanie

| Zdarzenie | Warunek | Skutek |
|---|---|---|
| `Spinner`, `SessionMode` | persona `on` | orkowe słowo stałe przez turę, etykieta `krux` w stopce |
| `TurnDuration` | persona `on`, linia bez `waitingFor` | samo słowo po orkowemu, czas i resztę pisze silnik |
| `Placeholder` | persona `on` | przykład prośby w pustym polu; Enter i Tab go nie wysyłają |
| `Welcome` | persona `on`, okno od `WELCOME_COLUMNS` | Krux zamiast maskotki, w Ghostty drobny, w tylu samych wierszach; obok te same dane co u silnika |
| `AssistantMessage` | terminal, persona `on` | kreska z lewej (`rule`: zielona po każdych pewnych zielonych i commicie, także gdy Krux nie jest dumny, bo nic wcześniej nie padło; czerwona po smrodzie), na pierwszym bloku tury tabliczka `⚒ Krux` |
| `UserMessage` | terminal, persona `on`, `fromPerson` | tabliczka `Morra` |
| `AssistantMessage`, `UserMessage` | jak wyżej i tryb `czat` (domyślnie off) | Krux z lewej przy kresce, Morra z prawej na tle, bez tabliczek; głowa Kruxa tylko przy pierwszym bloku i od `CHAT_HEAD_COLUMNS` kolumn, dalsze bloki stoją równo z pierwszym; w Ghostty głowa jest drobna i o kolumnę szersza (`CHAT_FINE_HEAD`); zwęża margines, nie `width`. Gdy stoi szyb, wiadomości Morry zostawiają mu pas przy krawędzi, także między turami (`lanes`) |
| `Ask`, `AskUserQuestion` | terminal, persona i `animacje` `on` | nieruchoma głowa Kruxa nad oknem zgody albo pytania, bo pasa silnik wtedy nie rysuje; treść i odpowiedź zostają silnika. Nad zgodą na pełnym ekranie silnik pokazuje ją tylko w pustych wierszach. Desktop dostaje samo okno silnika |
| `AbovePrompt` | terminal albo Desktop, persona i `animacje` `on`, pas niezwinięty, bez ankiety; w spoczynku także `kowal` `on` | pas z `bandPlan`: w terminalu `Client`, na Desktopie `Svg` z podpisem nad rysunkiem; obok wysokiego płótna długi cel ma dwa wiersze (`targetRows`); wąski terminal też daje podpis nad płótno, gdy jest na to wiersz i dzięki temu mieści się palenisko (`above`), a w takim wierszu ścieśnia się sam cel; gdy Krux jest na spacerze, kuźnia stoi bez niego w tym samym rozmiarze i z własnym podpisem (`away`); bez płótna sama linia tekstu. Schowany albo za ciasny pas gubi płótno Desktopu, więc po powrocie zaczyna ono od nowa; ta sama rozmowa na telefonie albo w edytorze go nie rusza. Na Desktopie i w Ghostty od 1.2 poza Orca i tmuxem (`drawsOctants`) pas ma drobny rysunek (`fine`) w tylu samych wierszach: na wysokim ork jest o wiersz wyższy, więc głową zasłania dół sprzętu na ścianie, a dymek stoi obok niego (`fineBubble`); na niskim ma tę samą głowę, a pod nią sam fartuch i nogi (`fineFloor`); ruch i stan płótna są te same |
| `BesidePrompt` | tryb `spacer` (domyślnie off), persona i `animacje` `on`, spoczynek bez kumpla na scenie i bez świeżego znaku (zwój, reakcja), bez `prefersReducedMotion`, Desktop albo terminal na pełnym ekranie; `kowal off` spaceru nie zabiera | płótno `spacer.ts` nad dołem rozmowy w rozmiarze od silnika (terminal 40 × 8 komórek, Desktop cała szerokość i do 14 wierszy). Na Desktopie i tam, gdzie terminal rysuje oktanty, Krux jest drobny (`fine`), a Desktop składa go z prostokątów (`blocks`). Dwóch Kruxów naraz nie ma: z kuźni wychodzi drzwiami kwater, a na rozmowie staje `WAY_FRAMES` klatek po jej meldunku, że już wyszedł (`waits`). Gdy stoi szyb, Krux chodzi po nim, a to płótno jest puste. Przy robocie płótna nie ma: Krux stoi w kuźni, a nad rozmową nic nie wisi |
| `ui.message` | płótno `forge` w pasie mówi `isKruxIn`; na Desktopie to samo mówi `posted` płótna bez `Client` | spacer czeka, póki Krux jest w kuźni; bez płótna kuźni (pas zwinięty albo z samym tekstem, `kowal off`, awaria) nie ma na co czekać |
| `ui.message` | płótno `shaft` mówi, że stoi (`isUp`), w każdej turze od nowa | Krux na spacerze chodzi po szybie, a nie po dole rozmowy. Bez meldunku, czyli gdy silnik tej warstwy nie rysuje, zostaje dół rozmowy; tak samo, gdy szyb zniknie (`czat off`, ciaśniejsze okno, awaria), a gdy silnik zdejmie go po cichu, od następnej tury |
| `ui.message` | płótno `spacer` mówi o `isMotionReduced` | ruch ogranicza sam system: Krux stoi w kuźni jak przy `prefersReducedMotion`, a puste płótno spaceru zostaje, żeby powiedzieć, gdy ruch wróci |
| `Backdrop` | Desktop, tryb `tlo`, własna scena | `Svg` pod shaderem, iskry po kliknięciu; w bezruchu i przy `animacje off` sam `Svg` |
| `Underlay` | terminal na pełnym ekranie, tryb `tlo` | `Client` pod oknem, bez dołu ekranu (`FOOT_WITH_BAND`, `FOOT_BARE`); w bezruchu i przy `animacje off` stoi |
| `Underlay` | terminal na pełnym ekranie, tryby `spacer` i `czat`, persona i `animacje` `on`, wolny pas obok odpowiedzi i wysokość od `SHAFT_MIN` | płótno `shaft.ts` przy prawej krawędzi rozmowy (`viewport`, więc obok otwartego panelu, nie pod nim), na kopalni, gdy jest i ona. Pomosty i drabiny stoją także przy robocie i zawsze nad miejscem na pas (`FOOT_WITH_BAND`), więc tura ich nie rusza, a Krux jest na nich tylko na spacerze |
| `Pane` `kopalnia` | `/krux kopalnia` | żywy przekrój kopalni; za mały panel dostaje jedną linię, Desktop to samo płótno jako `Svg` |
| `Pane` `krux` | `/krux` | kuźnia, przyciski trybów pod cyframi, spis hordy z fachem; w niskim panelu horda staje w dwóch kolumnach, a rysunek maleje i znika. Zawołania kumpli stoją obok fachu albo pod nim, tylko gdy zostaje na nie miejsce |
| `ui.fault` | płótno padło | nazwa modułu do `faulted`: miejsca tego modułu rysują sam tekst, linia do debug logu; po awarii spaceru Krux wraca do kuźni, po awarii szybu na dół rozmowy |

## Niezmienniki

### Jakość pracy

- Mod nie wpływa na robotę modelu poza personą: nic nie dokłada do promptu Morry, nie zatrzymuje tury, nie skraca odpowiedzi, nie woła modelu i nie uruchamia komend.
- Persona mówi wprost, że głos to barwa, nie treść, i mieści się w 4500 znaków (test). Zasada, której brak nie psuje odpowiedzi, do niej nie wchodzi.
- Zgody na narzędzia obsługuje wyłącznie silnik: mod nie rejestruje `tool.check`.
- Orkowie nie komentują wyników: przy robocie dymek mówi, co ork akurat robi, a w spoczynku milczy, poza pogaduchami przy kuflu. Wynik widać po minie i ruchu. Myśl Kruxa jest krótka i bez celu, bo cel stoi w podpisie. Kumpel mówi swój krok po swojemu, z celem na końcu (na niskim pasie w podpisie, w całych słowach), a ork bez imienia samym podpisem narzędzia (`tests/mate-voice.test.ts`). Kumplowi, którego nikt nie wysłał, mod nie przypisuje roboty: odwiedziny, obchód i scenki to sam rysunek, a słowa mają tylko pogaduchy.
- Pogaduchy to jedna z zabaw gościa w spoczynku: zdanie kumpla, odpowiedź Kruxa i dymek znika. Do 0.28.0 dymek w spoczynku wisiał bez przerwy i oceniał wyniki, więc tu gada się tylko o życiu kuźni, nigdy o sesji, a zdanie Kruxa nie brzmi jak dopisek do odpowiedzi (`tests/gossip.test.ts`). Wypadają mniej więcej co czwarte odwiedziny, nigdy dwa razy z rzędu, tekst stoi najwyżej przez 3% spoczynku, a gdy rusza robota, znika w tej samej klatce i Krux oddaje kufel (`tests/forge.test.ts`). Wybiera je i trzyma samo płótno, bez zapisu w stanie sesji i bez nowego zegara.
- Kronika nie liczy roboty w tle, odczytów i czekania z kodem 1 ani komend, które nie ruszyły albo ktoś je zabił (odmowa, sygnał). Padłe testy i budowanie widoczne w wyjściu wygrywają z kodem 0, a zielone podsumowanie testów przy kodzie 1 nie jest ani czerwone, ani zielone.
- Zieleń daje tylko kod wyjścia samych testów albo budowania, nigdy słowa. To kod całości, gdy stoją za nimi same `&&`, albo kod, który łańcuch wypisuje zaraz po nich (`npm test > log; echo "kod $?"`). Gdy ten kod zginął (potok, następna komenda, `||`, `&`, pętla, `if`, funkcja, `!`), a porażki nie widać, wynik jest niepewny: kreska, miny i kanarek nie pokazują ani zieleni, ani czerwieni, także tej po dawnym przebiegu (`tests/shell.test.ts`, `tests/outcome.test.ts`, `tests/mod.test.ts`).
- Słowa nie są dowodem, bo te same stoją w czerwonych przebiegach: node z testem, który nigdy się nie skończył, pisze `# fail 0`, a cargo po padłym pakiecie `test result: ok` następnego. Reguła z listą podsumowań była gotowa (`git show be559c8`) i zamieniała jedne pomyłki na inne. Ceną jest rzadsza zieleń: w historii sesji tego repo pewny kod ma mniej więcej co ósmy dawny zielony przebieg, bo resztę model puszcza przez `| tail` i `| grep`.
- Commita w pętli, w `if`, w funkcji i za `!` kronika nie liczy wcale, bo mogło do niego nie dojść.

### Silnik

- `$` dostają tylko funkcje najwyższego poziomu `register.ts`; reszta to czyste moduły testowane przez swoje interfejsy.
- Ścieżki `Client` i `Shader` oraz matchery w `on` to literały: silnik i `claude plugin validate` czytają je ze źródła.
- Hooki nie mają `.catch`: awarię przed `next` silnik pomija, po `next` zostawia wynik. Hook nie woła `next` drugi raz; wyjątkiem jest miarka w `AssistantMessage`, bo tam `next` tylko rysuje. Własne błędy powtarzalne idą przez `debug`.
- Żaden przodek treści silnika (`next(e)`) nie ma `width`: silnik odrzuca takie drzewo, a `claude plugin test` tego nie widzi.
- Zaznaczenie myszą na pełnym ekranie kopiuje każdy znak poza tłem i tym, co stoi w wierszu na lewo od treści odpowiedzi; `noSelect` silnik odrzuca, a `ui.copy` przy myszy nie biegnie. Dlatego `czat` nie ma ramek, tabliczek ani znaków z prawej, a głowa nie wystaje pod tekst (zrzut TUI).
- W renderze nie wolno zapisać stanu, więc tabliczka na turę i mina bloku żyją w pamięci modułu, po `requestId`.
- Nic nie przesuwa ani nie zasłania odpowiedzi silnika. Zwykle stoi nad nią pusty wiersz, ale w widoku ctrl+o jest tam godzina i model, a `AssistantMessage` nie mówi, który widok rysuje (`isExpanded` ma tylko `UserMessage`, i to także przy `--verbose`, gdzie pusty wiersz jest). Kreska, tabliczka i głowa stoją więc na szynie obok, a jej początek odmierza `gauge`: druga odpowiedź, na jeden znak, schowany pod kreską. Silnik rozciąga każdy swój rysunek na całą szerokość, więc szyna z miarką musi się skurczyć (`flexShrink`), inaczej spycha odpowiedź poza ekran. Ramka `quote` dokłada pusty wiersz nad i pod, stąd ujemne marginesy szyny. Po zmianie obejrzeć oba widoki, bo `claude plugin test` farby nie widzi (zrzut TUI, `key:ctrl-o`).
- W transkrypcie nie ma `position: 'absolute'`: silnik trzyma taki element na ekranie, więc przy odpowiedzi wyższej niż ekran tabliczka wchodziła na jej tekst (test, zrzut TUI). Tabliczkę rysuje się po kresce, bo pusty wiersz ramki by ją zamalował.
- Silnik odpina `Client` po 3 zapisach stanu bez tyknięcia i odrzuca drzewo ponad 100 000 znaków; dokument `Svg` ma limit 131 072 (testy).
- Tryb żyje pod własnym kluczem `mode.<tryb>`, żeby dwie sesje nie nadpisały sobie różnych trybów. Przełącznik bez `on`/`off` odwraca to, co pokazuje ta sesja.
- Motyw sesji jest jeden: mod stawia go tylko w trybie `tlo`, a zdejmuje tylko na `/krux tlo off`. Dźwięk to część motywu, więc `dzwiek` bez `tlo` nic nie robi; silnik, który nie zna `sound`, dostaje samo tło. Kopalnia jest ciemna, więc motyw wymusza ciemny schemat kolorów.
- `Placeholder` i `Welcome` silnik rysuje przed `session.start`: tryby bierze wtedy `modesNow` prosto z `$.store`. `Placeholder` przyjmuje tylko zmianę `text`, własne drzewo odrzuca.
- Powiadomienie systemowe uruchamia hooki `Notification` człowieka, więc idzie z zegara, nie z wnętrza `turn.complete`.

### Rysunek

- `still` (`prefersReducedMotion` albo `isMotionReduced` powierzchni) zatrzymuje wszystko: marsz, reakcje, mowę, tło i Kopalnię.
- Ta sama robota ma tę samą scenę, czy idzie narzędziem, czy powłoką: `cat` to Read, `grep` to Grep, `ls` to Glob, `sed -i` i skrypt zapisujący plik to Edit, a `ssh`, `gh` i wieść do innego agenta to kruk jak WebFetch. Podpis nazywa to, nad czym idzie robota (plik, wzorzec, tytuł commita), bez `cd` i długiej ścieżki. Nazwa skryptu (`bin/ci`, `npm run e2e`) podpowiada tylko scenę, kronika jej nie wierzy (`tests/shell.test.ts`).
- Czekanie (`sleep`, pętla ze `sleep`, `gh run watch`) to scena `wait`: ork siada na tych samych meblach co przy czekaniu na hordę i się nie poci, a podpis mówi, na co czeka. Krótki sen (`NAP_SECONDS`), także między krokami pętli po liście, to nie czekanie.
- Spacer jest tylko w spoczynku, a gdy w tle kuje jeszcze kumpel, Krux czeka na niego w kuźni i wychodzi dopiero ze zwojem. Na rozmowie staje dopiero, gdy kuźnia powie, że go w niej nie ma: zegar spaceru sam tego nie wie, bo wyjście trwa raz sekundę, raz dwadzieścia (`tests/mod.test.ts`). Na spacerze staje tylko tam, gdzie `surface.beneath` nie zgłasza tekstu, z własnej woli skacze pustym powietrzem, a gdy miejsca nie ma, chowa się. Drobny Krux zajmuje 8 × 4 komórki zamiast 6 × 3 (`FINE_BODY`), więc miejsca potrzebuje więcej. Zna kształty, nie treść. Po pół minuty ciszy drzemie i prawie nie prosi o rysunek, a kliknięcie go budzi (`tests/spacer.test.ts`). W oknie bez fokusu kończy ruch i stoi.
- Szyb leży pod interfejsem, więc niczego nie zasłoni, ale tekst zasłania Kruxa. Dlatego stoi tylko w pasie, który obok odpowiedzi i wiadomości Morry zostawia `czat`, a kolory ma z kopalni. Wyjście narzędzi rysuje silnik na całą szerokość i ono dalej wchodzi na szyb. Krux chodzi po deskach i drabinach, w górę zakosami przez kolejne pomosty; siedzi, drzemie i traci fokus tak samo jak na dole rozmowy, bez zapisów. Pod drobnego Kruxa pomosty leżą na górze swojego wiersza, a drabiny odrobinę bliżej środka (`tests/shaft.test.ts`).
- Kopalnia pod terminalem jest ciemna i rzadka: budowla tylko w prawej połowie i od 100 kolumn, ruch co 300 ms wyłącznie przy robocie, w spoczynku zero zapisów (`tests/underlay.test.ts`).
- W oknie terminala bez fokusu pas, kopalnia pod terminalem i panel Kopalnia stoją na ostatniej klatce i nic nie zapisują (`isWindowFocused`), także przy robocie; podpis pasa zmienia się dalej, a po powrocie fokusu orkowie idą od miejsca, w którym stanęli. Bez tego sesja w tle brała 8–10% rdzenia. Desktop i Orca mają własny zegar i fokusu płótnu nie podają (`tests/fokus.test.ts`).
- W spoczynku płótno śpi i budzi się rzadko (`wakes`), na gościa albo obchód; zegar Desktopu staje, gdy nikt nie rysuje płótna.
- Zabawy z pory roku (`seasonDuet`: zimą śnieżka, w sylwestra i Nowy Rok zimne ognie) i mysz to zwykłe odwiedziny w spoczynku: dochodzą do puli gościa, więc nie dokładają pobudek, zegara ani słów. Datę bierze płótno z `now`, przy robocie ich nie ma (`tests/pory.test.ts`).
- Pas ma stałą wysokość: 6 wierszy z pokojem i dymkiem, także przy drobnym rysunku (wąskie okno: jeszcze wiersz podpisu nad nimi), 3 na niskim pasie, jedna linia, gdy za ciasno, tak samo przy robocie, w spoczynku i gdy Krux jest na spacerze. Sprawdzaj go przy 80 kolumnach. Gdy brak miejsca, najpierw znikają kumple, a palenisko ma pierwszeństwo przed ostatnim z nich.
- Pokój jest spokojny: meble, sprzęt, kanarek, drzwi, okienko, bez tła i bez liczników. Życie idzie z zachowania orków, nie z ozdób na ścianie.
- Nic nie pojawia się skokiem: sprzęt wisi na ścianie, ork po niego idzie i go odnosi; kumpel wychodzi z kwater drzwiami (Niuch i ork bez imienia z nory w sztolni) i tak samo wraca.
- Scenka, odwiedziny i obchód ustępują robocie. Dwóch identycznych orków naraz nie ma.
- Klatka czynności ma najwyżej 6 × 22 piksele, znaki tylko z `PALETTE`, 0 albo 2 oczy i żadnego fartucha kumpla: kolor fartucha znaczy kumpla na nogach (testy). Każda scena ma co najmniej 3 czynności.
- Drobny rysunek to druga skóra tej samej klatki: czynności, gesty i podłoga go nie znają, a nowa czynność jest drobna sama. Komórka mieści dwa kolory razem z tłem, więc rzeczy nakłada tylko `overlay` (`tests/fine.test.ts`). Poza kuźnią Krux nie ma dawnej klatki, więc jego pozy rysuje `fine-walk.ts`: przodem staje tylko na siatce komórek, a co pół komórki rusza się tylko tyłem, na drabinie. Terminal, którego nie znamy, zostaje przy półblokach: oktantów nie ma prawie żaden font. Desktop żadnego fontu nie potrzebuje, bo `svgOf` zamienia znaki na piksele; panel `/krux` i Orca zostają przy dawnym rysunku.
- Dymek liczy komórki terminala i nie dzieli grafemów; tekst idzie w kolorze terminala, ramka w kolorze mówcy.
- Każdy kolor interfejsu ma jedno źródło (test w `tests/scripts-regression.mjs`).
- Desktop rysuje `Client` jako divy z przerwami, dlatego pas i panel idą tam jako `Svg` z `vector.ts`.

### Orca

- Mod podaje pluginowi Orca (`orca-plugin.json`, `orca/`) dane wejściowe pasa, nie klatki: panel sam liczy `bandPlan` pod swoją szerokość i tyka zegarem płótna, więc mod nie trzyma zegara dla Orca. Nowy atom, z którego bierze scena pasa, dochodzi do matchera `state.set`.
- Panel ma własną kopię kodu, często starszą niż mod, i na nieznanej scenie pada. Nową scenę zapis tłumaczy więc na słowa, które zna każdy panel (`wait` to dumanie na ławie, `tests/orca.test.ts`), a `ORCA_SCENE_VERSION` rośnie dopiero przy zmianie, której tak powiedzieć się nie da: do aktualizacji pluginu panel stoi wtedy pusty.
- Plik powstaje tylko w sesji z Orca. Mod plików nie kasuje, sprząta je worker: skończone po dobie, ciche ponad 12 h pomija.
- Panel bierze kod z `hooks/` wprost, więc moduły płótna zostają czyste (bez `$`, importy względne): inaczej Orca nie załaduje panelu.

### Kumple

- Charakter kumpla widać w rysunku (gest, czynność, dymek, zawołanie) i w jednym zdaniu, którym Krux streszcza go w rozmowie. Linii z `mate-voice.ts` i `gossip.ts` model nie widzi, sposób mówienia zna z persony, więc te miejsca zmienia się razem. Prompty z `agents/`, zlecenia i raporty są neutralne (test), więc na robotę kumpla nic z tego nie wpływa.
- Na scenie gra sześciu, typ subagenta ma trzech: Niuch, Piryt i Młot. Grom, Ochra i Lont chodzą jako `general-purpose` z imieniem na początku opisu, bo własny prompt nic im nie dawał, a kosztował miejsce na liście typów.
- Plik z `agents/` to cały prompt systemowy kumpla: cel, najkrótsza droga do dowodu, granice i luka na końcu raportu. Bez limitów tur i słów, bez nakazów ponownego sprawdzania. Żaden nie dostaje narzędzi edycji (test).
- Niuch i Młot chodzą na `haiku`, Piryt na modelu sesji (`inherit`) i bez `effort`, bo pole nadpisuje poziom sesji.
