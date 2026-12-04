#!/usr/bin/env node
// Testy pluginu Orca (`orca/*.test.mts`): `node scripts/orca-test.mjs`.
// `orca plugin test` bierze każdy `*.test.*` pod katalogiem pluginu, więc w korzeniu repo złapałby
// też testy Claude Code z `tests/`, a z katalogu `orca/` nie wpuści importu `../hooks`. Skrypt
// kopiuje to, co plugin Orca ładuje (manifest, `orca/`, `hooks/`, `types/`), do katalogu
// tymczasowego i tam puszcza runner Orca.
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const copy = mkdtempSync(join(tmpdir(), 'krux-orca-test-'))
try {
  for (const part of ['orca-plugin.json', 'orca', 'hooks', 'types']) cpSync(join(root, part), join(copy, part), { recursive: true })
  const run = spawnSync('orca', ['plugin', 'test', copy, ...process.argv.slice(2)], { stdio: 'inherit' })
  process.exitCode = run.status ?? 1
} finally {
  rmSync(copy, { recursive: true, force: true })
}
