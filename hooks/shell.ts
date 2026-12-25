// Komendy powłoki: co łańcuch robi i która jego część o tym mówi. Rodzaj i cel do podpisu zwraca
// jedna funkcja (`shellWork`) z tej samej części, więc pas nie pokaże `cd /repo`, gdy Krux puszcza
// testy. Czyste funkcje; słowa i sceny dobiera `voice.ts`.

// Ta sama robota ma ten sam rodzaj sceny, czy idzie narzędziem, czy powłoką: `cat` czyta jak Read
// (`runes`), `grep` szuka jak Grep (`look`), `ls` rozgląda się jak Glob (`roam`), `sed -i` i skrypt
// zapisujący plik przerabiają go jak Edit (`shape`), a wieść do innego agenta, serwera albo GitHuba
// idzie daleko jak WebFetch (`far`, a sam odczyt `news`). `glass` to przeglądarka i symulator,
// `wait` samo czekanie, `path` zmiana gałęzi, `haul` noszenie plików, `trail` ślady gita.
export type ShellKind =
  | 'test' | 'seal' | 'install' | 'build' | 'wait' | 'glass' | 'far' | 'dig' | 'shape' | 'tear' | 'path' | 'haul'
  | 'news' | 'trail' | 'look' | 'runes' | 'roam'

// Co w łańcuchu wygrywa: robota, która trwa i coś zmienia, przed dodatkami. `dig` to komenda spoza
// listy. `rm` bywa samym sprzątaniem po dłuższej robocie, więc jej ustępuje.
const RANK: readonly ShellKind[] = ['test', 'seal', 'install', 'build', 'wait', 'glass', 'far', 'dig', 'shape', 'tear', 'path', 'haul']

// Te rodzaje tylko patrzą, więc wygrywa pierwszy z nich, a ich kod 1 to odpowiedź („nie ma”,
// „różne”), nie zawał.
const READS: ReadonlySet<ShellKind> = new Set(['news', 'trail', 'look', 'runes', 'roam'])

// Jedna część łańcucha dostaje pierwszy pasujący rodzaj.
// Testy także za filtrem monorepo (`pnpm --filter web test`, `npm -w pkg test`) i w innych
// ekosystemach; `./gradlew build -x test` to budowanie, bo zadanie testów stoi za `-x`.
// Sesja tox/nox od lintu, typów albo dokumentacji (`tox -e lint`) to nie próba testów.
const KINDS: readonly [ShellKind, RegExp][] = [
  ['test', /^(?:(?:npm|pnpm|yarn|bun)(?: -\S+(?: [^\s-]\S*)?)*? (?:run )?test|(?:npm|pnpm) t(?!\S)|yarn workspace \S+ (?:run )?test|(?:(?:pnpm(?: exec)?|yarn|bun(?: run)?) )?(?:vitest|jest|pytest|py\.test|rspec|mocha|playwright test|cypress run|phpunit|pest)\b|claude plugin test|(?:cargo|go|deno|mix|dotnet|swift|flutter|dart|bazel|hatch) test|cargo nextest|(?:tox|nox)(?!\s+(?:-[es]|--session)[ =]?(?:lint\w*|flake8|mypy|pyright|type\S*|docs?|format\w*|fmt|style|pre-commit|ruff|black|isort|pylint|pep8)\b)(?!\S)|ctest\b|php artisan test|composer (?:run(?:-script)? )?test|(?:\.\/)?(?:gradlew|gradle|mvnw|mvn)(?: (?:-\S+|clean))* (?:test|check|verify)\b|make(?: -\S+(?: [^\s-]\S*)?)*? (?:tests?|check)\b|(?:node|tsx) (?:\S+ )*--test\b|(?:rspec|rake test|rails test)|python3? -m (?:pytest|unittest))/u],
  // `git merge-base` i lista tagów tylko czytają, więc nie pieczętują.
  ['seal', /^git (?:commit|push|tag(?! (?:-l|--list)\b)(?!$)|merge(?!-)|rebase|cherry-pick)\b|^gh pr (?:create|merge)\b/u],
  ['install', /^(?:(?:npm|pnpm|yarn|bun) (?:install|add|ci|i)\b|(?:yarn|bun)$|pip3? install|bundle(?: install)?$|gem install|brew install|cargo add|go get)/u],
  ['build', /^(?:(?:npm|pnpm|yarn|bun)(?: -\S+(?: [^\s-]\S*)?)*? (?:run )?(?:build|lint|typecheck|check)\b|(?:vue-)?tsc\b|esbuild|vite build|eslint|prettier|biome|claude plugin validate|node --check|ruby -\w*c\b|(?:ba|z)?sh -n\b|make\b|cargo (?:build|check|clippy)|go (?:build|vet)|rubocop)/u],
  ['wait', /^(?:sleep|watch)\s|^gh run watch\b|^gh pr checks\b.* --watch\b|^tail\b.* (?:-\w*[fF]\b|--follow\b)/u],
  // Przeglądarka Orca stoi za tym samym programem co wieści do agentów.
  ['glass', /^(?:orca (?:eval|snapshot|click|dblclick|screenshot|full-screenshot|viewport|fill|type|press|hover|scroll|goto|back|forward|reload|tab|network|console|exec|wait)|playwright-cli|agent-browser|xcrun simctl|adb|screencapture)\b/u],
  // Odczyty, które zwykłym kodem 1 mówią „nie” albo „jeszcze nie”.
  ['news', /^gh (?:pr|issue|run|release|repo|workflow) (?:view|list|diff|checks|status)\b|^gh (?:search|status)\b|^git ls-remote\b/u],
  ['far', /^(?:orca|ssh|scp|sftp|curl|wget|https?|gh|glab|az|aws|gcloud|vercel|netlify|heroku|flyctl|wrangler|supabase|kubectl|claude|codex|gemini|git (?:fetch|pull|clone))(?![\w.-])|^rsync\b.*\S:/u],
  ['tear', /^(?:rm|rmdir|unlink|git (?:rm|clean|reset|restore|branch (?:.* )?(?:-[dD]|--delete)|worktree (?:remove|prune)|checkout (?:.* )?--(?= )))(?![\w.-])|^find\b.* -(?:delete|exec(?:dir)? rm)\b/u],
  ['trail', /^git (?:status|diff|log|show|blame|branch|stash (?:list|show)|worktree list|reflog|rev-parse|rev-list|ls-files|ls-tree|merge-base|cat-file|for-each-ref|describe|shortlog|config (?:--get\S*|-l|--list)|remote(?: (?:-v|--verbose|show|get-url)|$)|tag(?: (?:-l|--list)|$))\b/u],
  ['path', /^git (?:checkout|switch|worktree)\b/u],
  ['haul', /^(?:mkdir|cp|mv|ln|touch|chmod|chown|ditto|rsync|tar|zip|unzip|gzip|gunzip|git (?:add|stash|mv))(?![\w.-])/u],
  ['shape', /^(?:patch|git apply|truncate|tee)(?![\w.-])|^sed\b.* -(?:-in-place|\w*i)|^perl\b.* -\w*i|^awk\b.* -(?:i ?|-include[ =])inplace|^sort\b.* -(?:-output|\w*o)/u],
  ['runes', /^(?:cat(?!\s*(?:-\s*)?(?:$|<<))|bat|head|tail|less|more|nl|sed|awk|strings|xxd|od|pdftotext)(?![\w.-])/u],
  ['roam', /^(?:ls|find|fd|tree|eza)(?![\w.-])/u],
  ['look', /^(?:(?:cat|seq|rg|ag|[eful]*grep|zgrep|git grep|git check-ignore|wc|pwd|which|type|file|stat|du|df|diff|cmp|jq|command -v|echo|printf|sort|uniq|cut|tr|column|basename|dirname|realpath|readlink|mktemp|date|ps|pgrep|lsof|uptime|sysctl|vm_stat|top|uname|sw_vers|hostname|whoami|id|env|printenv|netstat)(?![\w.-])|test(?!\S)|\[\[? )/u],
]

// Pomoc przy innej robocie: nagłówek, filtr w potoku, warunek. Prowadzi tylko wtedy, gdy w łańcuchu
// nie ma nic innego (`echo ---; grep x a` to szukanie). Jednolinijkowiec (`python3 -c "…"`) za
// odczytem przesiewa jego wyjście jak `jq`.
const HELPERS = /^(?:(?:cat|seq|echo|printf|wc|sort|uniq|cut|tr|column|basename|dirname|realpath|readlink|mktemp|date|pwd|which|type|command -v)(?![\w.-])|test(?!\S)|\[\[? )/u
const ONE_LINER = /^(?:python[\d.]*|node|ruby|perl|bun|deno)\b.* -\w*[cenp]\w* q(?!\S)/u

// Runner pytany o wersję, pomoc albo listę testów niczego nie sprawdza.
const ASKS_RUNNER = /\s(?:--version|--help|-h|--list(?:Tests)?|--collect-only|--co)(?=\s|=|$)/u

// Krótszy sen trwa tyle, co wyprawa po mebel. W pętli, która na coś czeka, każdy sen to czekanie.
const NAP_SECONDS = 10

function isNap(part: string): boolean {
  const [, count = '', unit = ''] = /^sleep\s+(\d+(?:\.\d+)?)([smhd]?)/u.exec(part) ?? []
  return part.startsWith('sleep') && !(count !== '' && Number(count) * (unit === '' || unit === 's' ? 1 : 60) >= NAP_SECONDS)
}

type HereDocument = { delimiter: string; tabs: boolean; end: number }

// Słowo delimitera po usunięciu cytowania i backslashy; jego treść nie jest
// komendą. `<<-` pozwala na tabulatory przed delimiterem i w danych.
function hereDocumentAt(command: string, offset: number): HereDocument | null {
  let i = offset + 2
  const tabs = command[i] === '-'
  if (tabs) i += 1
  while (command[i] === ' ' || command[i] === '\t') i += 1
  let delimiter = ''
  let quote = ''
  let word = false
  for (; i < command.length; i += 1) {
    const char = command[i]!
    if (char === '\\' && quote !== "'") {
      const next = command[i + 1]
      if (next === undefined) return null
      if (quote === '"' && !'$`"\\\n'.includes(next)) { delimiter += char; continue }
      if (next !== '\n') delimiter += next
      word = true
      i += 1
    } else if (quote) {
      if (char === quote) quote = ''
      else delimiter += char
    } else if (char === "'" || char === '"') {
      quote = char
      word = true
    } else if (/\s|[;&|<>()]/u.test(char)) break
    else { delimiter += char; word = true }
  }
  return word && quote === '' ? { delimiter, tabs, end: i } : null
}

// Dane heredoc od `from` i miejsce za wierszem z delimiterem.
function dataAt(source: string, from: number, { delimiter, tabs }: HereDocument): { data: string; after: number } {
  let at = from
  while (at < source.length) {
    const newline = source.indexOf('\n', at)
    const end = newline < 0 ? source.length : newline
    const line = source.slice(at, end)
    if ((tabs ? line.replace(/^\t+/u, '') : line) === delimiter) return { data: source.slice(from, at), after: Math.min(end + 1, source.length) }
    at = end + 1
  }
  return { data: source.slice(from), after: source.length }
}

// Wartość przypisania: cytat, podstawienie albo tablica w nawiasie, zwykłe znaki.
const VALUE = String.raw`(?:"(?:\\[\s\S]|[^"\\])*"|'[^']*'|\((?:[^()]|\([^()]*\))*\)|\\[\s\S]|[^\s"'()\\])*`

// Opakowania, za którymi stoi właściwy program.
const WRAPPERS = new RegExp(
  `^(?:${[
    String.raw`[A-Za-z_]\w*=${VALUE}\s+`,
    String.raw`sudo\s+(?:-[ughCp]\s+\S+\s+|-\S+\s+)*`,
    String.raw`env\s+(?:-u\s+\S+\s+|-\S+\s+)*`,
    String.raw`time\s+(?:-p\s+)?`,
    String.raw`(?:nohup|exec|builtin|bundle exec)\s+`,
    String.raw`command\s+(?!-)`,
    String.raw`g?timeout\s+(?:-[ks]\s+\S+\s+|-(?![ks]\s)\S+\s+)*\d\S*\s+`,
    String.raw`nice\s+(?:-n\s*\S+\s+|-\d+\s+)?`,
    String.raw`(?:xvfb-run|caffeinate|stdbuf)\s+(?:-\S+\s+)*`,
    String.raw`xargs\s+(?:-[ILnPsEd]\s*\S+\s+|-\S+\s+)*`,
    String.raw`(?:npx|bunx|uvx|pnpm dlx|yarn dlx)\s+(?:(?:-p|--package)[\s=]\S+\s+|-\S+\s+)*`,
    String.raw`(?:uv|poetry|pipenv) run\s+(?:--(?:with|python|project|directory)\s+\S+\s+|-\S+\s+)*`,
  ].join('|')})+`,
  'u',
)

// Komenda bez opakowań. Program po ścieżce to ten sam program: `.venv/bin/pytest`, `bin/rails`,
// `node_modules/.bin/jest`.
function unwrapped(text: string): string {
  return text
    .replace(WRAPPERS, '')
    .replace(/^(?:[\w.@~${}-]*\/)*\.?bin\/(?=[\w.-])/u, '')
    .replace(/^((?:npm|pnpm|yarn|bun) run)\s+(?:-\S+\s+)+/u, '$1 ')
    .replace(/^git\s+(?:(?:-[Cc]\s+\S+|-[Pp]|--(?!help|version)[a-z][a-z-]*(?:=\S+)?)\s+)+/u, 'git ')
}

// Nawiasy grupy (`(npm test)`, `{ ls; }`) znikają, a własne nawiasy komendy (`${X}`) zostają.
function ungrouped(text: string): string {
  let inner = text.replace(/^[\s({]+/u, '').trimEnd()
  const count = (pattern: RegExp) => inner.match(pattern)?.length ?? 0
  while (/[)}]$/u.test(inner) && (count(/\)/gu) > count(/\(/gu) || count(/\}/gu) > count(/\{/gu))) inner = inner.slice(0, -1).trimEnd()
  return inner
}

// Słowa pętli i warunku, nawias grupy i nagłówek funkcji stoją przed programem na przemian
// z opakowaniami (`do (cd a`, `while IFS= read -r x`, `/usr/bin/time -p orca`), więc schodzą po kolei.
const AHEAD = /^(?:(?:function\s+)?[\w-]+\s*\(\)\s*|(?:do|then|else|elif|if|while|until|!)\s+)+/u

function programOf(text: string): string {
  const next = unwrapped(ungrouped(text).replace(AHEAD, ''))
  return next === text ? text : programOf(next)
}

// Kawałek łańcucha od programu, bez tego, co stoi przed nim. `body` to dane heredoc, także
// z podstawienia (`-m "$(cat <<'EOF' …)"`): skrypt albo wiadomość, które dopiero one zdradzają.
// Podstawienia (`$(…)`, `<(…)`, odwrotne apostrofy) to osobne łańcuchy w `inner`: w tekście zostaje
// po nich jedno słowo, a o tym, czy całość tylko patrzy, decydują też one (`OUT=$(./deploy.sh)`).
// `join` to separator za kawałkiem. `ownsExit`: kod wyjścia całości jest kodem tego kawałka.
// `seesEnd`: widać koniec jego wyjścia. `runs`: ile razy pójdzie.
type Chunk = { text: string; body: string; inner: Chunk[][]; background: boolean; loop: Loop; join: string; ownsExit: boolean; seesEnd: boolean; runs: number }

// Pętla po liście (`for w in 390 768; do goto; sleep 2; done`, `while read -r id; do …; done < lista`) ma
// własną robotę, a sen odmierza w niej odstępy. `while`, `until` i `for` z wyjściem, gdy się doczeka
// (`&& break`, `exit 0`), na coś czekają. Ucieczka po błędzie (`exit 1`, `|| exit`) to nie czekanie.
type Loop = 'list' | 'until' | null
const NESTED = '$(…)'
const QUOTED = /\\[\s\S]|'[^']*'|"(?:\\[\s\S]|[^"\\])*"/gu

// Przekierowanie wyjścia do pliku: `> a`, `>>a`, `1> a`, `&> a`, `>& a`. Samo `2> a` i `>&2` go nie ruszają.
const REDIRECT = String.raw`(?<!(?:^|\s)\d|[<>&-])(?:&|(?<!\S)1)?(?:>>?(?!>)\|?\s*(?!&)|>&\s*(?![\d-]))(?!\s*\/dev\/(?:stdout|stderr|tty)(?!\S))`

// Wyjście albo same błędy do pliku i w próżnię. Filtry, za którymi dalej widać koniec wyjścia.
const HIDES = new RegExp(String.raw`${REDIRECT}\S|2>(?!&)`, 'u')
const KEEPS_END = /^(?:tail|tee|cat)(?![\w-])/u

// Jeden przebieg po komendzie. Separator w cytacie albo za backslashem należy do argumentu, nie do
// łańcucha. Samotne `&` puszcza w tło całą listę przed sobą, od poprzedniego `;`, `&` albo nowej
// linii, z potokiem i `&&`/`||` (`npm test | tee log &`); `&&`, `>&`, `&>` i `|&` nie. Nowa linia
// zostaje tylko w cytacie: tam dzieli tytuł od reszty. `closer` kończy podstawienie od `from`.
function scan(source: string, from = 0, closer = ''): { chunks: Chunk[]; end: number } {
  const chunks: Chunk[] = []
  const documents: (HereDocument & { chunk: number })[] = []
  let text = ''
  let body = ''
  let inner: Chunk[][] = []
  let quote = ''
  let depth = 0
  const loops: { from: number; loop: Loop }[] = []
  // Otwarte klamry; `true` to treść funkcji, którą łańcuch woła nie wiadomo ile razy.
  const braces: boolean[] = []
  // Pierwszy kawałek bieżącej listy (`a | b && c`): samotne `&` puszcza w tło ją całą.
  let list = 0
  let i = from
  const push = (background: boolean, join: string) => {
    const line = text.replace(/\\\n/gu, ' ')
    const program = programOf(line).replace(/[^\S\n]+/gu, ' ')
    const [, word] = /^[\s({]*(?:(?:do|then|else)\s+)*(for|while(?:\s+\w+=\S*)*\s+read|while|until)(?!\S)/u.exec(line) ?? []
    if (word !== undefined) loops.push({ from: chunks.length, loop: /^for$|read$/u.test(word) ? 'list' : 'until' })
    if (/^(?:break(?: \d+)?|(?:exit|return) 0)$/u.test(program) || (/^(?:exit|return)$/u.test(program) && chunks.at(-1)?.join !== '||')) for (const one of loops) one.loop = 'until'
    if (/^\s*(?:function\s+[\w-]+\s*(?:\(\)\s*)?|[\w-]+\s*\(\)\s*)?\{(?!\S)/u.test(line)) braces.push(!/^\s*\{/u.test(line))
    else if (/^\s*\}/u.test(line)) braces.pop()
    const isRepeated = loops.length > 0 || braces.includes(true) || /(?:^|\s)(?:xargs|-ws|--workspaces)(?!\S)/u.test(line)
    chunks.push({ text: program, body, inner, background, loop: loops.at(-1)?.loop ?? null, join, ownsExit: !/^[\s({]*!\s/u.test(line), seesEnd: depth <= 0 && braces.length === 0, runs: isRepeated ? Infinity : 1 })
    const ended = /^\s*done(?!\S)/u.test(line) ? loops.pop() : undefined
    if (ended?.loop === 'until') for (let k = ended.from; k < chunks.length; k += 1) chunks[k]!.loop = 'until'
    text = body = ''
    inner = []
  }
  for (; i < source.length; i += 1) {
    const char = source[i]!
    const next = source[i + 1] ?? ''
    if (char === '$' && source.startsWith(NESTED, i)) {
      text += NESTED
      i += NESTED.length - 1
      continue
    }
    if (char === '\\' && quote !== "'") {
      text += char + next
      i += 1
      continue
    }
    const opens = quote === "'" ? 0 : char === '`' && closer !== '`' ? 1 : next === '(' && (char === '$' ? source[i + 2] !== '(' : quote === '' && /[<>]/u.test(char)) ? 2 : 0
    if (opens > 0) {
      const nested = scan(source, i + opens, char === '`' ? '`' : ')')
      inner.push(nested.chunks)
      body ||= nested.chunks.find(chunk => chunk.body !== '')?.body ?? ''
      text += NESTED
      i = nested.end
      continue
    }
    if (quote !== '' || char === "'" || char === '"') {
      text += char
      if (quote === '') quote = char
      else if (char === quote) quote = ''
      continue
    }
    if (char === closer && depth === 0) break
    if (char === '(' && next === '(') {
      // Rachunek (`((…))`, `$((…))`) to nie robota, a `<<` przesuwa w nim bity.
      let open = 0
      for (; i < source.length; i += 1) {
        if (source[i] === '(') open += 1
        else if (source[i] === ')' && (open -= 1) === 0) break
      }
      if (text.endsWith('$')) text = `${text.slice(0, -1)}${NESTED}`
      continue
    }
    if (char === '#' && (i === from || /[\s;&|()]/u.test(source[i - 1]!))) {
      const newline = source.indexOf('\n', i)
      i = (newline < 0 ? source.length : newline) - 1
      continue
    }
    if (char === '<' && next === '<' && source[i + 2] !== '<' && source[i - 1] !== '<') {
      const document = hereDocumentAt(source, i)
      if (document !== null) {
        documents.push({ ...document, chunk: chunks.length })
        text += source.slice(i, document.end)
        i = document.end - 1
        continue
      }
    }
    if (char === '(') depth += 1
    else if (char === ')') depth -= 1
    if (!(char === ';' || char === '|' || char === '\n' || (char === '&' && next !== '>' && !/[<>|]/u.test(source[i - 1] ?? '')))) {
      text += char
      continue
    }
    const background = char === '&' && next !== '&'
    const join = /^(?:&&|\|\||\|&)$/u.test(char + next) ? char + next : char
    push(background, join)
    if (background) for (let k = list; k < chunks.length; k += 1) chunks[k]!.background = true
    if (background || char === ';' || char === '\n') list = chunks.length
    i += join.length - 1
    if (char === '\n') {
      for (const document of documents.splice(0)) {
        const { data, after } = dataAt(source, i + 1, document)
        chunks[document.chunk]!.body = data
        i = after - 1
      }
    }
  }
  push(false, '')
  const kept = chunks.filter(chunk => chunk.text !== '')
  // Kod kawałka dochodzi do końca, gdy stoją za nim już tylko `&&`. Potok, `||`, `;` i tło go zjadają,
  // `!` odwraca, a za `||` kod 0 mógł dać sąsiad. Wyjście ginie w filtrze, w pliku i w grupie, bo nie
  // wiadomo, co stoi za nią.
  let reaches = true
  for (let k = kept.length - 1; k >= 0; k -= 1) {
    const chunk = kept[k]!
    reaches &&= chunk.join === '&&' || (k === kept.length - 1 && !chunk.background)
    chunk.ownsExit &&= reaches && kept[k - 1]?.join !== '||'
    const next = kept[k + 1]
    const isPiped = /^\|&?$/u.test(chunk.join) && next !== undefined
    chunk.seesEnd &&= !HIDES.test(chunk.text.replace(QUOTED, 'q')) && (!isPiped || (KEEPS_END.test(next.text) && next.seesEnd))
  }
  // Zmiana katalogu to nie robota: `cd /repo && grep` dalej tylko patrzy.
  return { chunks: kept.filter(chunk => !/^(?:cd|pushd|popd)(?:\s|$)/u.test(chunk.text)), end: i }
}

function chunksOf(command: unknown): Chunk[] {
  return typeof command === 'string' ? scan(command).chunks : []
}

// Przypisania i ustawienia powłoki to nie robota, więc łańcuch, który poza nimi tylko czyta, też
// tylko zagląda. `wait` czeka na robotę z tego samego łańcucha.
const GLUE = new RegExp(`^(?:(?:for|select|case|read|local|export|declare|typeset|readonly|unset|set|setopt|shopt|source|\\.|:|alias|trap|umask|shift|return|exit|break|continue|wait|do|done|then|else|fi|esac|if|elif|while|until|!|true|false|[)}])(?:\\s[\\s\\S]*)?|[A-Za-z_]\\w*=${VALUE})$`, 'u')

// Te drukują treść z argumentów albo potoku: przekierowane do pliku już coś piszą (`echo x > a.ts`),
// a nie patrzą. `grep x a > /tmp/b` dalej tylko szuka.
const PRINTERS = /^(?:cat|echo|printf|sort|uniq|cut|awk|tr|column|nl|sed)(?![\w.-])/u
const WRITES_FILE = new RegExp(String.raw`${REDIRECT}(?!\s*\/dev\/null(?!\S))\S`, 'u')

function writesFile(outside: string): boolean {
  return PRINTERS.test(outside) && WRITES_FILE.test(outside)
}

// Skrypt podany w heredoc albo po `-c`, który zapisuje plik, to przeróbka pliku, a nie kopanie.
// Tryb `open` to cały literał (`'w'`, `"ab"`), bo `join(root, 'app/x.rb')` też ma przecinek i `'a`.
const SCRIPT = /^(?:python[\d.]*|node|deno|bun|ruby|perl|tsx)\b/u
const OPEN_MODE = String.raw`\s*,\s*(?:mode\s*=\s*)?['"][wax][bt+]{0,2}['"]`
const SCRIPT_WRITES = new RegExp(String.raw`\.write_(?:text|bytes)\(|\bopen\((?:[^()\n]|\([^()\n]*\)){1,200}?${OPEN_MODE}|\bwriteFile(?:Sync)?\(|\bFile\.write\(`, 'u')

// Kod skryptu: dane heredoc albo argument `-c "…"`, w którym cudzysłowy stoją za backslashem.
function codeOf(text: string, body: string): string {
  return body || text.replaceAll('\\"', '"')
}

function isWritingScript(text: string, body: string): boolean {
  return SCRIPT.test(text) && SCRIPT_WRITES.test(codeOf(text, body))
}

const WORD = /(?:[^\s"'\\]|\\[\s\S]|"(?:\\[\s\S]|[^"\\])*"|'[^']*')+/gu

function wordsOf(text: string): string[] {
  return text.match(WORD) ?? []
}

function bare(word: string): string {
  return word.replace(/^(["'])([\s\S]*)\1$/u, '$2')
}

// Zmienne ustawione w tym samym łańcuchu (`O=orca; $O …`, `for f in a b; do cat $f`). Wartość
// z podstawienia jest nieznana, więc jej tu nie ma.
type Names = ReadonlyMap<string, string>
const VARIABLE = /^(["']?)\$(?:\{(\w+)(?::?-([^}]*))?\}|(\w+))\1$/u

function namesOf(chunks: readonly Chunk[], known: Names): Names {
  const names = new Map(known)
  for (const { text } of chunks) {
    const [, name, value] = /^(?:export\s+)?([A-Za-z_]\w*)=([\s\S]*)$/u.exec(text) ?? /^for\s+(\w+)\s+in\s+([\s\S]+)$/u.exec(text) ?? []
    if (name === undefined || value === undefined || value.includes(NESTED)) continue
    names.set(name, valueOf(bare(value), names))
  }
  return names
}

// Samo słowo-zmienna po wartości, gdy łańcuch ją zna; `${X:-orca}` mówi też domyślną.
function valueOf(word: string, names: Names): string {
  const [whole, , braced, fallback, plain] = VARIABLE.exec(word) ?? []
  if (whole === undefined) return word
  return names.get(braced ?? plain ?? '') ?? (fallback === undefined ? word : bare(fallback))
}

// Wynik tych rodzajów trafia do kroniki. Podstawienie (`OUT=$(npm test)`) chowa go w zmiennej, więc
// takie testy to zwykłe kopanie: nikt nie wie, czy przeszły.
const HAS_RESULT: ReadonlySet<ShellKind> = new Set(['test', 'build', 'seal', 'tear'])

type Part = {
  kind: ShellKind
  text: string
  body: string
  names: Names
  // Pomoc przy innej robocie (`HELPERS`, `ONE_LINER`, krótki sen): prowadzi tylko sama.
  isHelper: boolean
  // Robota w tle, na którą łańcuch nie czeka.
  background: boolean
  loop: Loop
  // Stoi w podstawieniu, więc wobec takiej samej roboty łańcucha to tylko przygotowanie.
  isNested: boolean
  // Jak w `Chunk`.
  ownsExit: boolean
  seesEnd: boolean
  runs: number
}

// Program i flagi stoją poza cytatami: ` -i` w skrypcie seda nie robi z odczytu przeróbki.
function kindOf(text: string, outside: string, body: string): ShellKind {
  if (writesFile(outside) || isWritingScript(text, body)) return 'shape'
  return KINDS.find(([kind, pattern]) => pattern.test(outside) && !(kind === 'test' && ASKS_RUNNER.test(outside)))?.[0] ?? 'dig'
}

// Program zapisany zmienną (`$O bot …`) albo cytatem, bo w ścieżce ma spację.
function spelled(text: string, names: Names): string {
  const [word = ''] = wordsOf(text)
  const program = bare(valueOf(word, names))
  return program === word || !text.startsWith(word) ? text : programOf(`${/^\/.* /u.test(program) ? basename(program) : program}${text.slice(word.length)}`)
}

// Skrypt budowania ma nieznaną liczbę kroków: pierwszy powie „gotowe”, a drugi padnie.
const SCRIPTED = /^(?:npm|pnpm|yarn|bun|make)(?![\w-])/u

// Komenda w cytacie dla drugiej powłoki (`bash -lc "npm test"`) to ta sama komenda.
function handedOver(text: string): string | undefined {
  const words = /^(?:ba|z|da)?sh /u.test(text) ? wordsOf(text) : []
  const flag = words.findIndex(word => /^-\w*c$/u.test(word))
  return flag < 0 || words[flag + 1] === undefined ? undefined : bare(words[flag + 1]!)
}

function partsOf(chunks: readonly Chunk[], known: Names = new Map()): Part[] {
  const names = namesOf(chunks, known)
  const lastWait = chunks.findLastIndex(({ text, background }) => !background && /^wait(?:\s|$)/u.test(text))
  return chunks.flatMap(({ text, body, inner, background, loop, ownsExit, seesEnd, runs }, index): Part[] => {
    const nested = inner
      .flatMap(chunks => partsOf(chunks, names))
      .map(part => ({ ...part, isNested: true, loop: part.loop ?? loop, kind: HAS_RESULT.has(part.kind) ? ('dig' as const) : part.kind }))
    if (GLUE.test(text)) return nested
    const isLeft = background && index > lastWait
    const handed = handedOver(text)
    if (handed !== undefined) {
      const own = partsOf(scan(handed).chunks, names)
      return [...own.map(part => ({ ...part, background: isLeft || part.background, ownsExit: ownsExit && part.ownsExit, seesEnd: seesEnd && part.seesEnd, runs: runs * part.runs })), ...nested]
    }
    const clean = spelled(text, names)
    const outside = clean.replace(QUOTED, 'q')
    const kind = kindOf(clean, outside, body)
    const isHelper = kind === 'look' ? HELPERS.test(clean) : kind === 'dig' ? ONE_LINER.test(outside) : kind === 'wait' && isNap(clean) && loop !== 'until'
    return [{ kind, text: clean, body, names, isHelper, background: isLeft, loop, isNested: false, ownsExit, seesEnd, runs: kind === 'build' && SCRIPTED.test(clean) ? Infinity : runs }, ...nested]
  })
}

// Część, która mówi, co łańcuch robi: najwyższa w `RANK`, z tych samych pierwsza, a własna przed
// podstawieniem. Pomoc na końcu, nagłówek (`echo`) po reszcie pomocy.
function rankOf({ kind, isHelper, isNested }: Part): number {
  const rank = isHelper ? RANK.length + (kind === 'look' ? 2 : 1) : READS.has(kind) ? RANK.length : RANK.indexOf(kind)
  return isNested ? rank + 0.5 : rank
}

function leadOf(parts: readonly Part[]): Part | undefined {
  return parts.reduce<Part | undefined>((best, part) => (best === undefined || rankOf(part) < rankOf(best) ? part : best), undefined)
}

function partsIn(command: unknown): Part[] {
  return partsOf(chunksOf(command))
}

export function shellKind(command: unknown): ShellKind {
  return leadOf(partsIn(command))?.kind ?? 'dig'
}

// Łańcuch, który tylko patrzy albo czeka: jego kod wyjścia to odpowiedź, nie awaria.
export function onlyReads(command: unknown): boolean {
  const parts = partsIn(command)
  return parts.length > 0 && parts.every(part => READS.has(part.kind) || part.kind === 'wait')
}

// Robota łańcucha puszczona w tle (`npm test > log 2>&1 &`): powłoka oddaje kod 0
// od razu, więc wynik nic nie mówi o przebiegu. Ta sama robota na pierwszym planie
// (`npm run dev & npm test`) albo z `wait` za nią (`npm test & wait`) daje prawdziwy wynik.
export function inBackground(command: unknown): boolean {
  const parts = partsIn(command)
  const kind = leadOf(parts)?.kind
  return parts.length > 0 && parts.every(part => part.kind !== kind || part.background)
}

// Skąd wiadomo, jak skończyła się robota, która prowadzi łańcuch. Z kilku takich samych liczy się ta,
// o której wiadomo najmniej.
export type Proof = {
  // Kod całości jest jej kodem. Zjada go potok, pętla, `if` i następna komenda (`npm test; echo $?`).
  ownsExit: boolean
  // Widać koniec jej wyjścia.
  seesEnd: boolean
  // Ile razy ma powiedzieć, że się udała: w pętli, w funkcji, za `xargs` i w skrypcie budowania nie wiadomo.
  runs: number
}

export function proofOf(command: unknown): Proof {
  const parts = partsIn(command)
  const kind = leadOf(parts)?.kind
  const leading = parts.filter(part => part.kind === kind)
  return {
    ownsExit: leading.every(part => part.ownsExit),
    seesEnd: leading.every(part => part.seesEnd),
    runs: leading.reduce((sum, part) => sum + part.runs, 0),
  }
}

// Scena pieczęci obejmuje też push, tag i PR. Kronika liczy wyłącznie commit,
// a próbny przebieg nie zapisuje commita; tekst wiadomości może zawierać nazwę flagi.
// Najkrótsze jednoznaczne prefiksy: `--d` koliduje z date, `--s` ze signoff/status/squash,
// `--p` z patch/pathspec, a `--po` z post-rewrite. Formaty statusu też oznaczają próbę.
const COMMIT_PREVIEWS = [['dry-run', 2], ['short', 2], ['porcelain', 3], ['long', 1]] as const

export function isCommitCommand(command: unknown): boolean {
  return chunksOf(command).some(({ text }) => {
    if (!/^git commit(?:\s|$)/u.test(text)) return false
    const args = wordsOf(text).slice(2).map(bare)
    for (let i = 0; i < args.length; i += 1) {
      const arg = args[i]!
      if (arg === '--') break
      // Wiadomość po `-m` także w złożonych krótkich flagach (`-am`, `-qm`).
      if (['--message', '--file'].includes(arg) || /^-[^-]*[mF]$/u.test(arg)) { i += 1; continue }
      if (arg.startsWith('--') && COMMIT_PREVIEWS.some(([name, minimum]) => arg.length - 2 >= minimum && name.startsWith(arg.slice(2)))) return false
    }
    return true
  })
}

// ——— Cel do podpisu ———

function basename(path: string): string {
  return path.split('/').filter(Boolean).at(-1) ?? path
}

// Ścieżka od korzenia, domu albo zmiennej i każda przez dwa katalogi mówi w podpisie samą nazwą:
// inaczej na plik (`vitest run app/frontend/__tests__/pages/Show.test.ts`) nie starcza miejsca.
// Wzorzec w apostrofach (`'/start/,/koniec/p'`) i adres zostają.
function shortPath(word: string): string {
  return word.replace(/^(--?[\w-]+=)?("?)(?:(?:~|\$\w+|\$\{\w+\})\/(?:[^/\s"']+\/)*|\/(?:[^/\s"']+\/)+|(?:[\w.@-]+\/){2,})([^/\s"']*\w[^/\s"']*)\/?\2$/u, '$1$3')
}

// Komenda bez przekierowań wyjścia, znacznika heredoc i nawiasu grupy, który stał przed nimi
// (`(cd a; npm test) 2>&1`): podpisowi nic nie mówią.
function spoken(text: string): string[] {
  const words = wordsOf(text)
  const kept: string[] = []
  for (let i = 0; i < words.length; i += 1) {
    const word = words[i]!
    if (/^(?:\d*|&)>>?\|?$/u.test(word) || /^<<-?$/u.test(word)) i += 1
    else if (!/^(?:\d*|&)>/u.test(word) && !/^<<-?[^<]/u.test(word)) kept.push(word)
  }
  // `python3 - <<X`: samo `-` bez skryptu też nic nie mówi.
  return wordsOf(ungrouped(kept.join(' ')).replace(/ -$/u, ''))
}

// Plik, do którego idzie przekierowanie wyjścia.
function redirected(words: readonly string[]): string | undefined {
  for (let i = 0; i < words.length; i += 1) {
    const [whole, file] = /^[1&]?>>?\|?((?!&)[\s\S]*)$/u.exec(words[i]!) ?? []
    if (whole !== undefined) return file === '' ? words[i + 1] : file
  }
  return undefined
}

const LITERAL = String.raw`[rbuf]{0,2}(['"])((?:(?!\1).)+)\1`

// Plik, który zapisuje skrypt: argument zapisu wprost albo zmienna z nazwą wprost. Nazwa składana
// w skrypcie (`f'{x}.ts'`) jest nieznana, więc jej nie zgaduje.
const WRITTEN = new RegExp(String.raw`\bopen\(\s*([^,()\n]{1,200}?)${OPEN_MODE}|((?<![\w.])[\w.]{1,200}|Path\([^()\n]*\))\.write_(?:text|bytes)\(|\b(?:writeFile(?:Sync)?|File\.write)\(\s*([^,()\n]+)`, 'u')

function writtenBy(body: string): string | undefined {
  const [, opened, held, plain] = WRITTEN.exec(body) ?? []
  const target = opened ?? held ?? plain
  if (target === undefined) return undefined
  const literal = (text: string) => new RegExp(String.raw`^(?:pathlib\.)?(?:Path\(\s*)?${LITERAL}`, 'u').exec(text)?.[2]
  const name = /^\w+$/u.test(target) ? new RegExp(String.raw`(?:^|[\n;])\s*(?:const |let |var )?${target}\s*=\s*([^\n]+)`, 'u').exec(body)?.[1] : target
  const file = name === undefined ? undefined : literal(name)
  return file === undefined || /[{}*$]/u.test(file) ? undefined : file
}

// Pliki z argumentów: bez flag, liczb i skryptu seda albo awka.
function filesOf(words: readonly string[], names: Names): string[] {
  const [program = '', ...rest] = words
  const operands = rest.filter((word, i) => !/^(?:-|<|\+?\d+$)/u.test(word) && !(program === 'awk' && /^-[Fv]$/u.test(rest[i - 1] ?? '')))
  const hasScript = /^(?:sed|awk|perl)$/u.test(program) && !rest.some(word => /^-\w*[ef]$/u.test(word))
  const named = (hasScript ? operands.slice(1) : operands).flatMap(word => {
    const value = valueOf(word, names)
    return value === word ? [bare(word)] : wordsOf(value).map(bare)
  })
  return named.filter(file => file !== '').map(basename)
}

// Wzorzec szukania. Flagi z osobną wartością (`-A 3`, `-g '*.ts'`) nie są wzorcem.
function patternOf(words: readonly string[]): string | undefined {
  const rest = words.slice(words[0] === 'git' ? 2 : 1)
  for (let i = 0; i < rest.length; i += 1) {
    const word = rest[i]!
    if (word === '--' || /^(?:-\w*e|--regexp)$/u.test(word)) return rest[i + 1] === undefined ? undefined : bare(rest[i + 1]!)
    if (/^(?:-\w*[ABCmgtTjMdDf]|--(?:glob|iglob|type|type-not|max-count|context|after-context|before-context))$/u.test(word)) i += 1
    else if (!/^-./u.test(word)) return bare(word)
  }
  return undefined
}

// Tytuł, który ktoś napisał dla ludzi: wiadomość commita, nazwa PR-a, temat wieści. Pierwszy wiersz,
// także z danych heredoc (`-m "$(cat <<'EOF' …)"`, `git commit -F - <<'EOF'`).
function titleOf(words: readonly string[], { kind, body }: Part): string | undefined {
  const firstLine = (value: string) => value.trim().split('\n')[0]!.trim()
  for (let i = 0; i < words.length; i += 1) {
    const [whole, inline] = /^--(?:message|title|subject|task-title)(?:=([\s\S]*))?$/u.exec(words[i]!) ?? (kind === 'seal' ? /^-\w*m$/u.exec(words[i]!) : null) ?? []
    const value = whole === undefined ? undefined : (inline ?? words[i + 1])
    if (value === undefined) continue
    const line = firstLine(bare(value) === NESTED ? body : bare(value))
    if (line !== '' && !line.includes(NESTED)) return line
  }
  return kind === 'seal' && words.includes('-') ? firstLine(body) || undefined : undefined
}

function addressOf(words: readonly string[]): string | undefined {
  const found = words.map(bare).find(word => /^https?:\/\/\S/u.test(word))
  return found?.replace(/^https?:\/\/(?:www\.)?/u, '')
}

// Łatka podana wprost (`git apply <<'EOF'`) mówi sama, który plik przerabia.
const PATCHED = /^(?:\+\+\+ (?!\/dev\/null)(?:b\/)?|--- (?:a\/)?(?=\S+\s*\n\+\+\+ \/dev\/null))(\S+)/mu
const SEARCH = /^(?:rg|ag|[a-z]*grep|git grep)\b/u
const CONDITION = /^(?:test\b|\[)/u

function targetOf(part: Part): string {
  const words = wordsOf(part.text)
  const said = spoken(part.text)
  // Adres w API (`gh api repos/o/r/pulls/12/comments`) mówi coś tylko w całości.
  const literal = (/^(?:gh|glab) api\b/u.test(part.text) ? said : said.map(shortPath)).join(' ')
  switch (part.kind) {
    case 'runes':
      return filesOf(said, part.names).join(' ') || literal
    case 'look':
      return (SEARCH.test(part.text) ? patternOf(said) : undefined) || literal
    case 'shape': {
      const file = isWritingScript(part.text, part.body)
        ? writtenBy(codeOf(part.text, part.body))
        : (redirected(words) ?? filesOf(said[0] === 'git' ? said.slice(1) : said, part.names).at(-1) ?? PATCHED.exec(part.body)?.[1])
      return file === undefined ? literal : basename(valueOf(bare(file), part.names))
    }
    case 'seal':
    case 'far':
      // Opcje połączenia (`ssh -o BatchMode=yes devbox`) zasłaniają, dokąd idzie wieść.
      return titleOf(words, part) ?? addressOf(words) ?? literal.replace(/ -o \w+=\S+/gu, '')
    case 'glass':
    case 'news':
      return addressOf(words) ?? literal
    default:
      return literal
  }
}

// Skrypt spoza listy zdradza robotę nazwą: `bin/ci`, `./test.sh`, `npm run e2e`, `node tools/build.mjs`.
// To podpowiedź tylko dla oka: z nazwy nie wiadomo, czy kod 0 znaczy zielone testy, więc dla kroniki
// (`shellKind`) taki skrypt dalej jest kopaniem.
const SCRIPT_NAME = /^(?:(?:(?:ba|z|da)?sh|node|python[\d.]*|ruby|tsx|bun|(?:npm|pnpm|yarn|bun) run)\s+(?:-\S+\s+)*)?(?:["']?[^\s"'()]*\/)?([\w.:-]+)/u
const NAMED: readonly [ShellKind, RegExp][] = [
  ['test', /(?:^|[-_.:])(?:test\w?|specs?|e2e|ci)(?=$|[-_.:])/iu],
  ['build', /(?:^|[-_.:])(?:build|compile|lint|typecheck|check|verify)(?=$|[-_.:])/iu],
  ['far', /(?:^|[-_.:])(?:deploy|release|publish|sync|upload)(?=$|[-_.:])/iu],
  ['glass', /(?:^|[-_.:])(?:browse|screenshots?|click)(?=$|[-_.:])/iu],
]

function namedKind(text: string): ShellKind {
  const name = SCRIPT_NAME.exec(text)?.[1] ?? ''
  return NAMED.find(([, pattern]) => pattern.test(name))?.[0] ?? 'dig'
}

// Na co czeka sen: na komendę, która sama wypatruje końca (`gh run watch`), w pętli na jej warunek,
// a poza pętlą na to, co stoi za snem. Gdy nic takiego nie ma, mówi sam sen: ile.
function awaitedBy(sleep: Part, parts: readonly Part[]): Part {
  const at = parts.indexOf(sleep)
  const isAwaited = (part: Part) => !/^sleep\b/u.test(part.text) && !part.text.includes(NESTED) && (!part.isHelper || CONDITION.test(part.text))
  const before = parts.slice(0, at).findLast(isAwaited)
  const after = parts.slice(at + 1).find(isAwaited)
  return parts.find(part => part.kind === 'wait' && isAwaited(part)) ?? (sleep.loop === null ? (after ?? before) : (before ?? after)) ?? sleep
}

// Czekanie na znak w pliku (`until grep -q koniec log`, `[ -f gotowe ]`) nazywa plik, nie wzorzec.
function awaitedTarget(part: Part): string {
  const files = part.kind === 'look' ? filesOf(spoken(part.text), part.names) : []
  return (SEARCH.test(part.text) ? files.slice(1) : CONDITION.test(part.text) ? files.filter(file => !/^\]+$/u.test(file)) : []).join(' ') || targetOf(part)
}

// Co łańcuch robi i czym: rodzaj i cel z tej samej części.
export function shellWork(command: unknown): { kind: ShellKind; target: string } {
  const parts = partsIn(command)
  const lead = leadOf(parts)
  if (lead === undefined) return { kind: 'dig', target: typeof command === 'string' ? spoken(command).join(' ') : '' }
  const target = /^sleep\b/u.test(lead.text) ? awaitedTarget(awaitedBy(lead, parts)) : targetOf(lead)
  return { kind: lead.kind === 'dig' ? namedKind(lead.text) : lead.kind, target: target.replace(/\s+/gu, ' ') }
}
