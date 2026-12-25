import { expect, test } from 'claude-code/testing'

import { inBackground, isCommitCommand, onlyReads, proofOf, shellKind, shellWork } from '../hooks/shell'

test('shell commands are told apart by kind', () => {
  for (const [command, kind] of [
    ['npm test', 'test'],
    ['cd /repo && claude plugin test .', 'test'],
    ['CI=1 npx vitest run', 'test'],
    ['pnpm exec vitest run', 'test'],
    ['yarn jest --ci', 'test'],
    ['git status', 'trail'],
    ['git diff --check', 'trail'],
    ['git add . && git commit -m x', 'seal'],
    ['npm install', 'install'],
    ['npx -p typescript@5 tsc -p .', 'build'],
    ['npx vue-tsc --noEmit', 'build'],
    ['node --check a.mjs', 'build'],
    ['npm -w pkg run build', 'build'],
    ['rm -rf dist', 'tear'],
    ['ls -la | head', 'roam'],
    ['cat a.ts | grep x', 'runes'],
    ['grep -rn x src | head', 'look'],
    ['git switch -c nowa', 'path'],
    ['mkdir -p out && cp a out', 'haul'],
    ['gh pr view 12', 'news'],
    ['ssh box uptime', 'far'],
    ['git fetch origin', 'far'],
    ['orca snapshot --page $P', 'glass'],
    ['sleep 30', 'wait'],
    ['./run.sh', 'dig'],
    // Próba stali także za `make`, menedżerem pakietów i opakowaniem na przedzie.
    ['make test', 'test'],
    ['make check', 'test'],
    ['make', 'build'],
    ['pnpm vitest run', 'test'],
    ['uv run pytest -q', 'test'],
    ['uv run -q --with numpy pytest', 'test'],
    ['env CI=1 npm test', 'test'],
    ['git -C /repo commit -m x', 'seal'],
    ['/usr/bin/time -p npm test', 'test'],
    ['bash -lc "cd web && npm test" > log 2>&1', 'test'],
    ['TOKEN=$(gh auth token --user x) gh pr create --title y', 'seal'],
  ] as const) expect([command, shellKind(command)]).toEqual([command, kind])
})

// Bez rozpoznania czerwony przebieg wraca do kroniki jako zawał, a zielony ginie.
test('test runs behind wrappers, monorepo filters and other ecosystems are still test runs', () => {
  for (const command of [
    'timeout 300 npm test',
    'timeout -s KILL 120 pytest -x',
    'nice -n 10 npm test',
    'xvfb-run -a npm test',
    'npm t',
    'pnpm -r test',
    'pnpm --filter web test',
    'npm -w pkg test',
    'npm --workspace=pkg run test',
    'yarn workspace web test',
    './gradlew test',
    'mvn -q clean verify',
    './mvnw test',
    'vendor/bin/phpunit',
    './node_modules/.bin/jest',
    'php artisan test',
    'composer test',
    'tox -e py311',
    'tox',
    'nox -s tests',
    'cargo nextest run',
    'npx cypress run',
    'swift test',
    'flutter test',
    'bazel test //...',
    'ctest',
    'py.test',
    'make -C pkg test',
    'make tests',
    '(npm test)',
    'bin/rails test',
    '.venv/bin/pytest -q',
    'npx playwright test',
    'node --import tsx --test tests/a.test.ts',
    'npm run build && npm test -- --watch=false',
    'for i in 1 2 3; do (cd a; npm test); done',
  ]) expect([command, shellKind(command)]).toEqual([command, 'test'])
  for (const [command, kind] of [
    ['./gradlew build -x test', 'dig'],
    ['npm install test-utils', 'install'],
    ['npx cypress open', 'dig'],
    ['make -j4', 'build'],
    ['timeout 5 ./deploy.sh', 'dig'],
    // Sesja tox/nox od lintu, typów albo dokumentacji to nie próba testów.
    ['tox -e lint', 'dig'],
    ['nox -s typecheck', 'dig'],
    ['tox -e docs', 'dig'],
    // Pytanie runnera o wersję, pomoc albo listę niczego nie sprawdza.
    ['npx vitest --version', 'dig'],
    ['pytest --collect-only -q', 'dig'],
    ['npx jest --listTests', 'dig'],
    ['npx playwright install', 'dig'],
    ['npx playwright test --list', 'dig'],
  ] as const) expect([command, shellKind(command)]).toEqual([command, kind])
})

// Model skleja odczyty nagłówkami, filtrami i pętlą. Kod 1 takiego łańcucha to odpowiedź („nie ma”),
// więc kronika nie widzi w nim zawału.
test('a chain that only reads says what it reads, also with headings, filters, assignments and loops', () => {
  for (const [command, kind] of [
    ['ls a; echo ---; grep x b', 'roam'],
    ['echo ---; grep x b; ls a', 'look'],
    ['S=/tmp/x; cat $S/a', 'runes'],
    ['cat a.txt | sort | uniq -c', 'runes'],
    ['for f in *.ts; do grep -c x $f; done', 'look'],
    ['for d in a b; do (cd $d; cat x); done', 'runes'],
    ["awk '{print $1}' a | cut -c1-9", 'runes'],
    ["awk '$1 > 3' a", 'runes'],
    ['if [ -f a ]; then cat a; fi', 'runes'],
    ["sed -n '1,9p' a", 'runes'],
    ["sed -n 's/ -i/x/p' a", 'runes'],
    ['N=$(wc -l < a); echo $N', 'look'],
    ['echo "ile: $(grep -c x a)"', 'look'],
    ['ls | while IFS= read -r f; do cat $f; done', 'roam'],
    ['diff <(sort a) <(sort b)', 'look'],
    ['echo x 2>/dev/null >&2', 'look'],
    ['echo "a > b"', 'look'],
    ['grep x $(git ls-files)', 'look'],
    ['echo $((1 + 2))', 'look'],
    ['grep x a > /tmp/b', 'look'],
    ['echo log; git log -3', 'trail'],
    ['sleep 3; cat log', 'runes'],
    ['until grep -q koniec log; do sleep 5; done', 'wait'],
    ['gh pr checks 12', 'news'],
  ] as const) expect([command, shellKind(command), onlyReads(command)]).toEqual([command, kind, true])
  for (const command of ['for f in *; do ./fix.sh $f; done', 'echo start; ./deploy.sh', 'echo x | xargs ./run.sh', 'OUT=$(./deploy.sh); echo "$OUT"', 'OUT=$(npm test); echo "$OUT"', 'echo "$(./deploy.sh)"', 'echo `./deploy.sh`', 'echo $(ls $(./gen.sh))', 'for f in $(./gen.sh); do echo $f; done', 'sort-imports.sh', 'date-fix.py --write', 'S=1', '']) {
    expect([command, shellKind(command), onlyReads(command)]).toEqual([command, 'dig', false])
  }
  // Odczyt wygrywa ze skryptem, który tylko przesiewa jego wyjście, ale ten skrypt może paść.
  expect([shellKind('cat a.json | python3 -c "import json"'), onlyReads('cat a.json | python3 -c "import json"')]).toEqual(['runes', false])
  expect(shellWork('python3 -c "print(1)"').kind).toBe('dig')
})

// Przeróbka pliku przez powłokę: podpis mówi, który plik, jak przy narzędziu Edit.
test('a command that writes a file is an edit and names the file', () => {
  for (const [command, target] of [
    ["sed -i '' 's/a/b/' src/a.ts", 'a.ts'],
    ['echo x > src/a.ts', 'a.ts'],
    ['printf "%s" x >> .env', '.env'],
    ['sort -o a a', 'a'],
    ['awk -i inplace 1 a', 'a'],
    ["perl -pi -e 's/a/b/' lib/a.pl", 'a.pl'],
    ['echo x | tee conf/a.yml', 'a.yml'],
    ["cat > notes/plan.md <<'EOF'\nnpm test\nopen('inny.txt', 'w')\nEOF", 'plan.md'],
    ["F=notes/plan.md; cat > $F <<'EOF'\nx\nEOF", 'plan.md'],
    ["python3 - <<'PY'\np='hooks/band.ts'\ns=open(p).read()\nopen(p,'w').write(s)\nPY", 'band.ts'],
    ["python3 - <<'PY'\nfrom pathlib import Path\nPath('src/x.rb').write_text('a')\nPY\ngit diff --stat", 'x.rb'],
    ["node <<'JS'\nconst f = 'a/b.json'\nfs.writeFileSync(f, '{}')\nJS", 'b.json'],
    ["python3 -c \"open('a.txt','w').write('x')\"", 'a.txt'],
    ['python3 -c "open(\\"a.txt\\", \\"w\\").write(x)"', 'a.txt'],
    ['cat a.log > b.log 2>err.log', 'b.log'],
    ['cat a &> b.log', 'b.log'],
    ['git apply poprawka.diff', 'poprawka.diff'],
    ["git apply <<'EOF'\n--- a/src/x.rb\n+++ b/src/x.rb\n@@ -1 +1 @@\nEOF", 'x.rb'],
    // Łatka, która kasuje plik, ma nazwę tylko po stronie „przed”.
    ["git apply <<'EOF'\n--- a/src/x.rb\n+++ /dev/null\n@@ -1 +0,0 @@\n-a\nEOF", 'x.rb'],
    // Nazwa składana w skrypcie jest nieznana, więc podpis jej nie zgaduje.
    ["python3 - <<'PY'\nopen(f'{x}.ts','w').write(s)\nPY", 'python3'],
    ["python3 - <<'PY'\nopen(os.path.join(d, 'x.ts'), 'w').write(s)\nPY", 'python3'],
  ] as const) expect([command, shellWork(command)]).toEqual([command, { kind: 'shape', target }])
  // Skrypt, który tylko czyta, oraz przeróbka z testami za nią to nie samo kucie.
  expect(shellKind("python3 - <<'PY'\nprint(open('a').read())\nPY")).toBe('dig')
  expect(shellKind("python3 - <<'PY'\nprint(open(os.path.join(root, 'app/x.rb')).read())\nPY")).toBe('dig')
  expect(shellKind("node - <<'JS'\nwindow.open(url, '_blank', 'width=400')\nJS")).toBe('dig')
  // Cyfra na końcu nazwy to nie numer strumienia: `list2>out` zapisuje zwykłe wyjście.
  expect(shellKind('cat list2>out')).toBe('shape')
  // Do pliku idą tu same błędy albo nic, więc to dalej odczyt.
  for (const command of ['cat a.log 2>err.log', 'cat a.log 2>> err.log', 'cat a.log >&2', 'cat a.log >> /dev/stderr', 'cat a.log >/dev/null']) expect([command, shellKind(command), onlyReads(command)]).toEqual([command, 'runes', true])
  expect(shellWork("sed -i '' 's/a/b/' a.ts && npm test")).toEqual({ kind: 'test', target: 'npm test' })
})

// Dawniej 40% podpisów pokazywało `cd …`, nagłówek albo opakowanie zamiast roboty.
test('the caption shows the part that names the scene, without the way to it', () => {
  for (const [command, kind, target] of [
    ['cd /Users/x/repo && git status --short', 'trail', 'git status --short'],
    ['cd /repo; npm test -- --watch=false 2>&1 | tail -20', 'test', 'npm test -- --watch=false'],
    ['(cd web && npm run build) > log 2>&1', 'build', 'npm run build'],
    ['set -e; export A=1; timeout 60 node /Users/x/a/tool.mjs --in "/Users/x/a b.json"', 'dig', 'node tool.mjs --in "/Users/x/a b.json"'],
    ['npx vitest run app/frontend/__tests__/pages/Show.test.ts', 'test', 'vitest run Show.test.ts'],
    ['cat hooks/a.ts hooks/b.ts | head -50', 'runes', 'a.ts b.ts'],
    ['for f in src/a.ts src/b.ts; do sed -n 1,9p "$f"; done', 'runes', 'a.ts b.ts'],
    ['grep -rn -A 3 --include="*.ts" "KruxScene" hooks types', 'look', 'KruxScene'],
    ["git grep -n 'x y' -- src", 'look', 'x y'],
    ['git push --force origin main', 'seal', 'git push --force origin main'],
    ['git commit -am "x: y"', 'seal', 'x: y'],
    ["git add -A && git commit -m \"$(cat <<'EOF'\nPodpis bez cd\n\nOpis: \"dalszy\".\nEOF\n)\" && git push", 'seal', 'Podpis bez cd'],
    ["git commit -q -F - <<'EOF'\nPodpis bez cd\n\nOpis.\nEOF", 'seal', 'Podpis bez cd'],
    ['gh pr create --title "Nowy pas" --body "$(cat x.md)"', 'seal', 'Nowy pas'],
    ['curl -s -H "Authorization: Bearer abc" https://www.example.com/v1 | jq .', 'far', 'example.com/v1'],
    ['ssh -o BatchMode=yes -o ConnectTimeout=8 box uptime', 'far', 'ssh box uptime'],
    ['orca orchestration send --to t1 --subject "Gotowe: poprawka" --body x', 'far', 'Gotowe: poprawka'],
    ['gh api repos/o/r/pulls/12/comments', 'far', 'gh api repos/o/r/pulls/12/comments'],
    ['grep -c "" src/a.ts', 'look', 'grep -c "" src/a.ts'],
    ['cd /x', 'dig', 'cd /x'],
    ['', 'dig', ''],
  ] as const) expect([command, shellWork(command)]).toEqual([command, { kind, target }])
})

// Programem bywa zmienna, a jej wartość stoi w tym samym łańcuchu albo w domyślnej po `:-`.
test('a program held in a variable is recognised, an unknown one is not guessed', () => {
  for (const [command, kind, target] of [
    ['O="${ORCA_CLI_COMMAND:-orca}"; $O bot item show 12 --json', 'far', 'orca bot item show 12 --json'],
    ['"${ORCA_CLI_COMMAND:-orca}" goto --page $P --url https://example.com/a', 'glass', 'example.com/a'],
    ['O=/Applications/Orca.app/Contents/Resources/bin/orca; S=$($O screenshot --page $P | grep png)', 'glass', 'orca screenshot --page $P'],
    ['P="npx playwright-cli"; $P open x', 'glass', 'playwright-cli open x'],
    ['CODE="/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code"; "$CODE" --install-extension a.vsix', 'dig', 'code --install-extension a.vsix'],
    ['. lib.sh; $O bot item show 12', 'dig', '$O bot item show 12'],
  ] as const) expect([command, shellWork(command)]).toEqual([command, { kind, target }])
})

// Czekanie widać najdłużej, więc podpis mówi, na co Claude czeka, a nie ile sekund śpi.
test('a wait names what it waits for, and a short nap is not a wait', () => {
  for (const [command, target] of [
    ['sleep 30', 'sleep 30'],
    ['sleep 60 && gh pr checks 12', 'gh pr checks 12'],
    ['until [ -f /tmp/gotowe ]; do sleep 2; done; tail -5 /tmp/a.log', 'gotowe'],
    ['timeout 300 bash -c "until grep -q \'^exit\' tmp/ci.log; do sleep 5; done"; tail tmp/ci.log', 'ci.log'],
    ['for i in $(seq 30); do gh run view 12 && break; sleep 10; done', 'gh run view 12'],
    ['sleep 20; gh pr checks 12 --watch 2>&1 | tail -3', 'gh pr checks 12 --watch'],
    ['npm start & sleep 15; curl -s http://localhost:3000/up', 'localhost:3000/up'],
    ['gh run watch 12 --exit-status', 'gh run watch 12 --exit-status'],
    ['tail -f log/dev.log', 'tail -f log/dev.log'],
  ] as const) expect([command, shellWork(command)]).toEqual([command, { kind: 'wait', target }])
  expect(shellKind('sleep 3; cat out.log')).toBe('runes')
  // Drzemka za pętlą to dalej drzemka: pętla przed nią na nic nie czeka.
  expect(shellKind('for p in 1 2; do kill $p; done; sleep 2; psql -c "select 1"')).toBe('dig')
  expect(shellKind('sleep 2m')).toBe('wait')
})

// `for w in 390 768; do orca viewport …; sleep 2; done` to praca z przerwami, a nie czekanie.
test('a short sleep waits only in a loop that looks out for something', () => {
  for (const [command, kind] of [
    ['for id in 1 2 3; do gh issue close $id; sleep 1; done', 'far'],
    ['for w in 390 768; do orca viewport $w; sleep 2; orca screenshot; done', 'glass'],
    ['for a in 1 2; do for b in 3 4; do ./x.sh; sleep 2; done; sleep 2; done', 'dig'],
    ['for f in a b; do ./x.sh $f; sleep 45; done', 'wait'],
    ['for i in $(seq 9); do ./gotowe.sh && break; sleep 2; done', 'wait'],
    ['for i in 1 2; do ./gotowe.sh && { echo ok; exit 0; }; sleep 2; done', 'wait'],
    ['for a in 1 2; do until ./gotowe.sh; do sleep 2; done; done', 'wait'],
    ['while ! ./gotowe.sh; do sleep 2; done', 'wait'],
    // `read` bierze kolejne wiersze listy, więc to ta sama praca z przerwami co `for`.
    ['ls | while IFS= read -r f; do ./x.sh "$f"; sleep 2; done', 'dig'],
    // `|| exit 1` ucieka po błędzie, a `|| break` po `kill -0` znaczy, że proces już skończył.
    ['for f in a b; do ./x.sh $f || exit 1; sleep 2; done', 'dig'],
    ['for f in a b; do ./x.sh $f || exit; sleep 2; done', 'dig'],
    ['for i in 1 2 3; do kill -0 $PID || break; sleep 5; done', 'wait'],
  ] as const) expect([command, shellKind(command)]).toEqual([command, kind])
})

// Skrypt spoza listy mówi nazwą, co robi. Kronika mu nie wierzy: kod 0 skryptu `bin/ci` nie znaczy,
// że testy przeszły.
test('a script named after its job shows that job, but the chronicle still calls it digging', () => {
  for (const [command, kind] of [
    ['bin/ci', 'test'],
    ['./test.sh', 'test'],
    ['npm run -s e2e', 'test'],
    ['bash scripts/run-tests.sh', 'test'],
    ['node tools/build.mjs', 'build'],
    ['bin/verify quick', 'build'],
    ['scripts/deploy.sh staging', 'far'],
    ['npm run browse -- --url https://example.com', 'glass'],
  ] as const) expect([command, shellWork(command).kind, shellKind(command)]).toEqual([command, kind, 'dig'])
  // Słowo w środku innego słowa ani nazwa katalogu nic nie znaczą.
  for (const command of ['node contest.mjs', './latest.sh', 'python3 tests/data/gen.py', 'bundle show rails', 'rails runner build.rb', `python3 -c "print(open('/tmp/test.json').read())"`, `node -e "require('./build')"`]) expect([command, shellWork(command).kind]).toEqual([command, 'dig'])
})

test('shell separators inside quotes or escapes do not invent commands', () => {
  for (const command of ["printf 'x; npm test'", 'printf "x&& npm test"', "printf 'x|| npm test'", "printf 'x| npm test'", "printf 'x\n npm test'", 'printf x\\; npm test', 'printf "x\\\"; npm test"']) {
    expect([command, shellKind(command)]).toEqual([command, 'look'])
  }
  for (const command of ["printf 'x;' && npm test", 'printf "x;"; npm test', 'printf x\\\n; npm test', 'ls | npm test', 'ls || npm test', "printf 'x\\'; npm test"]) {
    expect([command, shellKind(command)]).toEqual([command, 'test'])
  }
})

test('heredoc input is data, while real commands after its delimiter still choose the work', () => {
  for (const command of [
    "cat <<'AUDIT_TEXT'\nnpm test\nAUDIT_TEXT",
    'cat <<"AUDIT_TEXT"\nnpm test\nAUDIT_TEXT',
    'cat <<\\AUDIT_TEXT\nnpm test\nAUDIT_TEXT',
    "cat <<AU'DIT'_TEXT\nnpm test\nAUDIT_TEXT",
    'cat <<-AUDIT_TEXT\n\tnpm test\n\tAUDIT_TEXT',
    "cat <<'END;TEXT'\nnpm test\nEND;TEXT",
    'cat <<ONE <<TWO\nnpm test\nONE\ngit commit -m fake\nTWO',
    // Dane z apostrofem, cudzysłowem i nawiasem nie otwierają cytatu ani podstawienia.
    "cat <<'EOF'\nit's \"$(npm test\nEOF",
  ]) {
    expect([command, shellKind(command)]).toEqual([command, 'look'])
    expect(shellKind(`${command}\nnpm test`)).toBe('test')
    expect(shellKind(`${command}\ngit commit -m real`)).toBe('seal')
  }
  // Podstawienie przed heredoc zostaje podstawieniem, a nie opakowaniem uciętym na spacji.
  expect(shellWork("D=$(mktemp -d /tmp/x.XXXX); cat > $D/a.mjs <<'EOF'\nx\nEOF\nnode $D/a.mjs")).toEqual({ kind: 'dig', target: 'node a.mjs' })
})

test('a heredoc marker inside a shell comment does not swallow real commands after the data', () => {
  expect(shellKind('cat <<DATA # documentation mentions <<NOT_A_DOCUMENT\nnpm test\nDATA\nnpm test')).toBe('test')
})

test('arithmetic bit shifts are not heredocs and keep later test commands visible', () => {
  for (const command of [
    'workers=$((1 << 2))\nnpm test',
    '((workers = 1 << 2)); npm test',
    'workers=$(((1 + 2) << 1))\nnpm test',
    '((workers = (1 << 2)));\ncat <<DATA\ngit commit -m fake\nDATA\nnpm test',
    'end=$(( $(date +%s) + 60 )); npm test',
  ]) expect([command, shellKind(command)]).toEqual([command, 'test'])
})

test('a commit counts wherever it stands in the chain, a preview does not', () => {
  for (const command of ['git commit -m x', 'if git diff --quiet; then git commit -m x; fi', 'git -c user.name="$(git config user.name)" commit -m x', "git commit -F - <<'EOF'\nx --dry-run\nEOF"]) expect([command, isCommitCommand(command)]).toEqual([command, true])
  for (const command of ['git commit --dry-run', 'echo "git commit"', 'git log', 42, undefined]) expect([command, isCommitCommand(command)]).toEqual([command, false])
})

test('a run left in the background has no result, also inside a group', () => {
  for (const command of ['npm test > log 2>&1 &', '(npm test > log 2>&1 &); sleep 2; cat log', 'npm test | tee log &']) expect([command, inBackground(command)]).toEqual([command, true])
  for (const command of ['npm test', 'npm run dev & npm test', 'npm test & wait', '']) expect([command, inBackground(command)]).toEqual([command, false])
})

// Kod 0 pętli, warunku, potoku albo następnej komendy to nie kod testów. Bez tego padłe testy robiły
// zieloną kreskę przy odpowiedzi.
test('the exit code tells about the leading work only when nothing after it can change it', () => {
  for (const command of ['npm test', 'cd a && CI=1 npm test', 'npm test && echo ok', 'npm test &&\n  echo ok;', '(cd a && npm test)', 'bash -lc "cd a && npm test"', 'npm test > log 2>&1']) expect([command, proofOf(command).ownsExit]).toEqual([command, true])
  for (const command of [
    'npm test 2>&1 | tail -5',
    'npm test |& tail -5',
    'npm test; echo $?',
    'npm test\ngit status',
    'npm test || echo padły',
    'npm test && echo ok || echo padły',
    '[ -d x ] || npm test',
    '! npm test',
    'npm test & wait',
    'for i in 1 2 3; do npm test; done',
    'if npm test; then echo ok; fi',
    'bash -c "npm test; echo koniec"',
    // Z dwóch takich samych robót liczy się ta, o której wiadomo mniej.
    'npx tsc -p a; npx tsc -p b',
  ]) expect([command, proofOf(command).ownsExit]).toEqual([command, false])
})

test('the end of the output shows only when nothing hides it on the way', () => {
  for (const command of ['npm test; echo $?', 'npm test 2>&1 | tail -5', 'npm test | tee log | tail -5', 'npm test >&2; echo', 'npm test > /dev/stderr; echo', 'npx vitest -t "a > b" | tail', '(cd a && npm test) | tail -5', 'bash -c "npm test" | tail -5']) expect([command, proofOf(command).seesEnd]).toEqual([command, true])
  for (const command of [
    'npm test | head -5',
    'npm test | grep ok',
    'npm test | tail -5 | grep ok',
    'npm test > log 2>&1; echo $?',
    'npm test &> log; tail log',
    'npm test 2> /dev/null | tail -5',
    '(npm test) >& log; tail log',
    'bash -c "npm test" > log; tail log',
    'bash -c "npm test | head -5"',
    'npm test | tee log > /dev/null',
    '(npm test; echo koniec) | grep ok',
    '{ npm test; echo koniec; } > log',
    'npx vitest run a; npx vitest run b | head -5',
  ]) expect([command, proofOf(command).seesEnd]).toEqual([command, false])
})

test('in a loop, a function and a script nobody knows how many runs there were', () => {
  for (const [command, runs] of [
    ['npm test', 1],
    ['npx tsc -p . | tail; git status', 1],
    ['npx vitest run a | tail -3; npx vitest run b | tail -3', 2],
    ['bash -c "npx tsc -p a; npx tsc -p b"', 2],
    ['for d in a b; do bash -c "npx tsc -p $d" | tail; done', Infinity],
    ['for i in 1 2 3; do npm test; done; npx vitest run', Infinity],
    ['while read -r f; do npx vitest run $f; done < lista', Infinity],
    ['t() { npx vitest run "$1"; }; t a; t b', Infinity],
    ['function t {\n  npx vitest run "$1" | tail -3\n}\nt a', Infinity],
    ['ls *.rb | xargs -n1 ruby -c | tail -1', Infinity],
    ['npm test --workspaces | tail -5', Infinity],
    // Kroki skryptu: pierwszy powie „gotowe”, a drugi padnie.
    ['npm run build | head -20', Infinity],
    ['make | tail', Infinity],
    // Funkcja obok i grupa niczego nie powtarzają.
    ['q() { psql -c "$1"; }; npx vitest run', 1],
    ['{ npx vitest run; echo koniec; }', 1],
  ] as const) expect([command, proofOf(command).runs]).toEqual([command, runs])
})

// Pas czyta każdą komendę, także uciętą i dziwną. Wyjątek gubiłby scenę, a wolny wzorzec zatrzymał
// narzędzie, zanim ruszy.
test('any command, also broken or huge, is read quickly and without an error', () => {
  const odd = ["'", '"', '`', '$(', '$((', '((', '<<', "<<'EOF", 'cat <<EOF', '$(cat <<EOF', ')', '}', '&', '|', ';;', '\\', '"$(', 'a=$(', '$', '${', 'x() {', 'case $x in a) ls;; esac', 'for', 'sleep', 'git', '#', '\n\n', '$(…)', 'żółć | ąę']
  for (const command of [...odd, ...odd.flatMap(a => odd.map(b => a + b)), null, 7, {}, []]) {
    expect(typeof shellWork(command).target).toBe('string')
    onlyReads(command)
    inBackground(command)
    isCommitCommand(command)
    proofOf(command)
  }
  const started = performance.now()
  for (const long of [
    `python3 - <<'EOF'\n${'x = "a" + (b)\n'.repeat(20_000)}EOF`,
    `echo ${'a b '.repeat(50_000)}`,
    `echo "${'a\\" '.repeat(50_000)}"`,
    'ls; '.repeat(5000),
    'npm test | '.repeat(5000),
    '$(ls '.repeat(300),
    `A=${'(a'.repeat(3000)}`,
    `f${' -x'.repeat(20_000)}`,
    `npm${' -x y'.repeat(5000)}`,
    `python3 - <<'EOF'\n${'open(a, '.repeat(20_000)}\nEOF`,
    // Długi ciąg znaków bez przerwy: klucz, obrazek w base64.
    `python3 - <<'EOF'\nopen(p, 'w').write('${'a1'.repeat(100_000)}')\nEOF`,
    `python3 - <<'EOF'\nx.write_text('${'a1'.repeat(100_000)}')\nPath(b).write_text(f'{x}')\nEOF`,
    `node -e "x='${'a1'.repeat(100_000)}'"`,
  ]) shellWork(long)
  expect(performance.now() - started).toBeLessThan(3000)
})
