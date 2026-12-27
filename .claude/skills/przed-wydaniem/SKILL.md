---
name: przed-wydaniem
description: "Checki przed wydaniem moda Krux: walidacja, testy, typy, próba tagu, instalacja z marketplace i zrzut ekranu TUI. Użyj przed wydaniem albo gdy Morra pyta, co uruchomić przed publikacją."
---

# Przed wydaniem

Uruchom z korzenia repo:

```bash
claude plugin validate --strict .
claude plugin test .
node --test tests/scripts-regression.mjs
npx -y -p typescript@5 tsc -p .
git diff --check
claude plugin tag --dry-run .
orca plugin validate . --json
orca plugin validate orca/motyw --json
npx -y -p typescript@5 tsc -p orca
```

Trójka na końcu to pluginy Orca (`orca-plugin.json` w korzeniu i `orca/motyw/`). `tsc -p orca` wymaga `.orca/` z `orca plugin types .`. Wersję pluginu Orca podbija się osobno, w `orca-plugin.json` i `orca/motyw/orca-plugin.json`.

Walidację, testy moda i testy skryptów puszcza też GitHub Actions przy każdym PR (`.github/workflows/testy.yml`), bez Maca; reszta listy i zrzuty zostają na komputerze.

`--strict` traktuje ostrzeżenia jak błędy. Testy skryptów potrzebują `.venv` z `pyte` (niżej), bez niego pomijają zrzuty ekranu. `tag --dry-run` puszcza się po commicie wydania, bo brudne drzewo odrzuca; sam tag jest potrzebny dopiero wtedy, gdy inny plugin zadeklaruje zakres wersji na ten. `tsc` potrzebuje typów z `.claude-plugin/types/`, które silnik kładzie po pierwszym `claude --plugin-dir .`.

## Zrzut ekranu

`claude plugin test` sprawdza drzewo, nie farbę silnika, więc wygląd trzeba obejrzeć na prawdziwym ekranie, przy 80 i przy ok. 144 kolumnach:

```bash
python3 -m venv .venv && .venv/bin/pip install pyte
.venv/bin/python scripts/tui-shot.py --cols 80 --rows 30 --cmd 'claude --model haiku --plugin-dir .' \
  'until:Np.:30' 'type:Powiedz: tak.' 'key:enter' 'until:done:120' 'wait:4' 'shot' 'fg:⚒ Krux'
```

Po zmianie rysunku odpowiedzi dołóż `key:ctrl-o`, `wait:2` i drugi `shot`: w tym widoku nad odpowiedzią nie ma pustego wiersza. Przy podpowiedzi komend `key:esc` idzie przed `key:enter`, inaczej Enter bierze podświetloną. Odrzucone drzewo `ui.render` silnik zgłasza w transkrypcie tylko przy `--plugin-dir`; w zainstalowanej wersji cicho rysuje swoje. Kopalnię pod rozmową widać tylko na pełnym ekranie (`"tui": "fullscreen"` w ustawieniach) i po `/krux tlo on`. Desktop trzeba obejrzeć osobno: pas rysuje się tam jako `Svg`, a dźwięk i iskry po kliknięciu w tło są tylko tam.

## Głos

Po zmianie persony zadaj w kilku nowych sesjach (`claude -p --plugin-dir .`) pytanie o kod i pytanie ogólne, na Opusie i na Sonnecie. Odpowiedź ma mieć bezokoliczniki i Morrę w trzeciej osobie, a treść taką, jaką model dałby bez persony.

## Wersja i instalacja

Wersję podbija się tylko w `.claude-plugin/plugin.json`. Ścieżkę marketplace sprawdza próba w pustej konfiguracji:

```bash
CFG="$(mktemp -d)"
CLAUDE_CONFIG_DIR="$CFG" claude plugin marketplace add ./ &&
  CLAUDE_CONFIG_DIR="$CFG" claude plugin install krux-mod@krux-mod-marketplace &&
  CLAUDE_CONFIG_DIR="$CFG" claude plugin list
rm -rf "$CFG"
```

Pusta konfiguracja jest konieczna, bo `marketplace add ./` przepina istniejący marketplace o tej samej nazwie na katalog roboczy: od tej chwili każda sesja, także na Desktopie, czyta plugin z bieżącej gałęzi. Powrót: usunąć `krux-mod-marketplace` z `extraKnownMarketplaces` w `~/.claude/settings.json` i dodać marketplace od nowa z GitHuba. Instalacja z GitHuba bierze nową wersję po `claude plugin update krux-mod@krux-mod-marketplace` i restarcie sesji.
