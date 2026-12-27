# Mod Krux: kontekst projektu

Mod Claude Code, który daje modelowi głos orka i rysuje jego kuźnię. Ma być atrakcją i klimatem, a robota modelu ma wyglądać tak, jakby moda nie było (`docs/adr/0002-klimat-nie-straznik.md`). Nowy pomysł, który dokłada coś do promptu, zatrzymuje turę albo poprawia model, wymaga najpierw dowodu, że bez niego odpowiedzi są gorsze.

Kontrakt hooków (macierz zdarzeń i niezmienniki) leży w `hooks/CLAUDE.md`. Przed zmianą zachowania moda przeczytaj go i zaktualizuj odpowiedni wiersz.

## Mapa repo

```text
.claude-plugin/{plugin.json,marketplace.json}  manifest (jedyne źródło wersji) i marketplace
hooks/                                         moduły moda, kontrakt w `hooks/CLAUDE.md`
voice/persona.md                               persona, jedyny tekst w prompcie systemowym
agents/*.md                                    Niuch, Piryt i Młot jako typy subagentów `krux-mod:<agent>`
skills/krux-horda/SKILL.md                     kiedy wołać kumpla i którym typem
types/index.d.ts                               kontrakt `$.state` (`krux-mod.*`)
tests/*.test.ts                                testy `claude plugin test`; w sesji Claude Code w chmurze mody są wyłączone, więc idą tam przez PR
.github/workflows/testy.yml                    te same testy w GitHub Actions, przy każdym PR
tests/scripts-regression.mjs                   testy skryptów, persony, `agents/` i awarii płótna
scripts/act-sheet.ts, scripts/tui-shot.py      arkusz klatek i zrzut prawdziwego ekranu
docs/adr/, docs/research/, docs/plans/         decyzje, dawne pomiary i plany (stan z ich daty)
CONTEXT.md                                     słownik głosu, hordy i sceny
orca-plugin.json, orca/                        plugin Orca „Krux: kuźnia” (panel, pasek stanu, worker czytający plik sceny z `hooks/orca.ts`); `orca/motyw/` to osobny plugin z motywem
```

Ten plik nie stoi w korzeniu, bo `claude plugin validate --strict` odrzuca `CLAUDE.md` w korzeniu pluginu.

## Zasady

- `.claude-plugin/types/` pisze silnik przy każdym załadowaniu z `--plugin-dir`: nie edytować, jest w `.gitignore`.
- Instrukcje dla modelu piszemy poprawną polszczyzną, głos niosą pary przykładów w `voice/persona.md`. Przykład łamie ramę zdania, nie dane: negacja, liczby, ścieżki i komunikaty błędów zostają dosłowne.
- Model kopiuje powierzchnię przykładów. Dlatego przykłady nie powtarzają formuły zamknięcia, nie podsuwają gotowych zdań o sprawdzeniu, nie dają Morrze ani kumplom rodzaju, a cytat zamyka znak ASCII `"` (testy).
- Nowy kumpel: wpis w `ROSTER`, gadka w `MATE_VOICE`, pogaduchy w `GOSSIP`, imię w `KruxMate`, wzmianka w personie i w skillu. Własny plik w `agents/` tylko wtedy, gdy osobny prompt coś daje; opisy razem najwyżej 400 znaków.
- Nowy tryb: wpis w `MODES`, `DEFAULT_MODES`, `types/index.d.ts` i w pomocy `/krux`.
- W `$.store` leżą wyłącznie tryby, każdy pod `mode.<tryb>`; reszta żyje w `$.state` sesji.
- Wersja stoi tylko w `.claude-plugin/plugin.json`, wpis w `marketplace.json` jej nie ma.

## Przed wydaniem

Komendy i zrzut ekranu są w skillu `przed-wydaniem` (`.claude/skills/przed-wydaniem/SKILL.md`).

## Agent skills

Konfiguracja pluginu [mattpocock/skills](https://github.com/mattpocock/skills) (MIT, © 2026 Matt Pocock), z którego maintainer korzysta przy rozwoju moda. Pliki w `docs/agents/` to szablony tego pluginu; mod ich nie czyta.

### Issue tracker

Issues i specy jako pliki markdown w `.scratch/<feature>/` w repo. See `docs/agents/issue-tracker.md`.

### Triage labels

Pięć kanonicznych ról, napis etykiety = nazwa roli, zapisany w linii `Status:` pliku issue. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `CONTEXT.md` i `docs/adr/` w korzeniu repo. See `docs/agents/domain.md`.

Nowy termin trafia do `CONTEXT.md`, gdy się ustali; ADR powstaje tylko dla decyzji trudnej do cofnięcia, zaskakującej bez kontekstu i wybranej spośród realnych opcji. `.scratch/` powstaje, gdy skill pierwszy raz go potrzebuje; jego brak to stan zamierzony.
