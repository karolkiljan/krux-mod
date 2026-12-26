# Krux mod

Mod Claude Code, który daje modelowi głos orka Kruxa i rysuje jego hordę przy robocie. Słownik obejmuje rozmowę, hordę i scenę.

## Rozmowa

**Krux**:
Persona głównego modelu: ork z Górniczej Doliny, który mówi bezokolicznikami i dowodzi hordą.
_Avoid_: asystent, bot

**Morra**:
Człowiek po drugiej stronie rozmowy, o którym Krux mówi w trzeciej osobie i bez rodzaju.
_Avoid_: użytkownik (w tekstach dla modelu), ty

**Persona**:
Tekst z `voice/persona.md` w prompcie systemowym; barwa odpowiedzi, nie jej treść.
_Avoid_: kotwica, przypominajka

**Tabliczka**:
Imię mówcy nad wiadomością w terminalu, sam rysunek.
_Avoid_: nagłówek, ramka

## Horda

**Horda**:
Krux i jego sześciu kumpli.
_Avoid_: zespół, drużyna

**Kumpel**:
Nazwany ork z hordy (Niuch, Grom, Piryt, Ochra, Młot, Lont) z własnym fachem i fartuchem.
_Avoid_: agent, pomocnik

**Typ kumpla**:
Typ subagenta `krux-mod:<kumpel>`; mają go Niuch, Piryt i Młot.
_Avoid_: rola, profil

**Gadka**:
Sposób mówienia kumpla w dymku, w panelu `/krux` i w jednym zdaniu, którym Krux streszcza go w rozmowie: Niuch szepcze, Grom ryczy, Piryt zrzędzi, Ochra zdrabnia, Młot liczy, Lont chichocze.
_Avoid_: głos (to persona Kruxa), styl raportu (raport jest neutralny)

**Ork bez imienia**:
Subagent wysłany do roboty, którego mod nie rozpoznał jako kumpla.
_Avoid_: nieznany kumpel

**Fach**:
Rodzaj roboty kumpla: zwiad, kuźnia, ocena, interfejs, testy albo rozbiórka.
_Avoid_: rola, specjalizacja

**Kronika**:
Zdarzenia z wyników narzędzi tej sesji: testy, budowanie, commity, rozbiórki. Karmi miny i ruch orków, model jej nie widzi.
_Avoid_: log, historia

**Humor**:
Mina orka na ekranie po zdarzeniu kroniki.
_Avoid_: nastrój

**Dymek**:
Tekst nad orkiem: przy robocie krok kumpla albo myśl Kruxa, w spoczynku tylko pogaduchy. Wyniku nikt nie komentuje.
_Avoid_: komentarz, wtręt

## Scena

**Pas**:
Podpis i płótno nad promptem.
_Avoid_: banner, status

**Podłoga**:
Wspólna scena pasa, po której orki chodzą między stanowiskami.
_Avoid_: slot, prostokąt

**Stanowisko**:
Miejsce na podłodze przypisane rodzajowi roboty: kuźnia, stół, próba albo sztolnia.
_Avoid_: strefa

**Pokój**:
Sprzęty na ścianie za orkami i drzwi kwater, bez wypełnionego tła.
_Avoid_: tło, backdrop

**Chodnik**:
Druga izba za pokojem na szerokim oknie: stemple, tory, wózek i żyła rudy.
_Avoid_: annex (w tekstach dla Morry)

**Kopalnia**:
Osobny panel `/krux kopalnia` z żywym przekrojem kopalni.
_Avoid_: Sztolnia (dawny panel stanu roboty)

**Tło**:
Kopalnia za rozmową, tryb `tlo`: na Desktopie pełny rysunek z dźwiękiem kuźni, w terminalu same okruchy skały i ciemne stemple z prawej.
_Avoid_: tapeta, pokój

**Rekwizyt**:
To, czym ork pracuje w danej czynności: mieszka na ścianie, ork go przynosi i odnosi.
_Avoid_: prop, kit (w tekstach dla Morry)

**Hak**:
Miejsce sprzętu kuźni pod belką; zdjęty sprzęt zostawia pusty hak.
_Avoid_: uchwyt

**Wyprawa**:
Marsz orka w głąb pokoju po rekwizyt albo z rekwizytem.
_Avoid_: errand

**Kwatery**:
Miejsce hordy za drzwiami w ścianie pokoju: wezwany kumpel wychodzi stamtąd do roboty.
_Avoid_: prycza, spawn

**Nora**:
Głąb sztolni, z której wychodzi i do której wraca zwiad: Niuch i ork bez imienia.
_Avoid_: jaskinia, tunel

**Czuwanie**:
Spoczynek Kruxa przy palenisku, gdy nie ma roboty ani hordy na scenie.
_Avoid_: idle, sen

**Czekanie**:
Scena w trakcie roboty, gdy Claude czeka na znak: `sleep`, pętla ze `sleep`, koniec cudzego przebiegu. Krux siada jak przy czekaniu na hordę, a podpis mówi, na co czeka.
_Avoid_: drzemka, czuwanie

**Spacer**:
Krux poza kuźnią, na dole rozmowy albo w szybie, tryb `spacer`; tylko w spoczynku. Kuźnia stoi wtedy bez niego.
_Avoid_: obchód (to kumpel w kuźni)

**Szyb**:
Pomosty i drabiny przy prawej krawędzi rozmowy, od pasa po górę okna; tylko w terminalu, z trybami `spacer` i `czat`.
_Avoid_: sztolnia (to otwór w chodniku), kopalnia

**Scenka**:
Zabawa dwóch orków na podłodze: szermierka, podanie stali, piątka, kłótnia albo kufle.
_Avoid_: duet, animacja

**Odwiedziny**:
Kumpel, którego nikt nie wezwał, wpada z kwater do Kruxa na scenkę i wraca. Zabawa, bez roboty.
_Avoid_: wizyta agenta

**Pogaduchy**:
Odwiedziny w spoczynku, przy których kumpel siada z Kruxem przy kuflu i mówi jedno zdanie, a Krux odpowiada. O życiu kuźni, nigdy o sesji.
_Avoid_: posiady (tam orkowie gadają znakami nad głową), czat (to tryb rozmowy), komentarz

**Obchód**:
Kumpel idzie wzdłuż ściany do kanarka, regału albo wózka i wraca do kwater. Zabawa, bez roboty.
_Avoid_: patrol

**Skarbnik**:
Duch kopalni ze śląskiej legendy: staje z lampą w otworze sztolni, gdy robota zazieleni się po padłych.
_Avoid_: easter egg

**Drobny rysunek**:
Kuźnia i Krux na spacerze w znakach 2 × 4 piksele (oktanty): ten sam Krux i te same ruchy, tylko więcej szczegółów i wiersz wyżej. Tylko w terminalu, który sam te znaki rysuje.
_Avoid_: HD, wersja C
