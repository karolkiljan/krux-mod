// Worker pluginu Orca: czyta pliki sceny, które mod Krux pisze w sesjach Claude Code
// uruchomionych z Orca (`hooks/orca.ts`), wybiera jedną i podaje ją panelom kuźni oraz pasowi
// stanu. Bez pliku sceny zostaje sam stan agenta z Orca (`agent.status.changed`).
import { watch } from 'node:fs'
import type { FSWatcher } from 'node:fs'
import { mkdir, readdir, readFile, unlink } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { OrcaWorkerApi } from 'orca/worker'

import { ORCA_SCENE_DIR, parseOrcaScene } from '../hooks/orca.ts'
import type { OrcaScene } from '../hooks/orca.ts'
import type { Kuznia } from './protocol.ts'

// Scena bez zapisu tak długo to sesja, która padła bez `session.end`: pomijamy ją.
const STALE_MS = 12 * 60 * 60 * 1000
// Plik skończonej sesji worker usuwa po dobie: to jego katalog, mod plików nie kasuje.
const ENDED_KEEP_MS = 24 * 60 * 60 * 1000
// Kilka zapisów naraz (mod pisze po zmianie stanu) daje jeden odczyt katalogu.
const RESCAN_MS = 60
// Zapasowy odczyt, gdy `fs.watch` przegapi zdarzenie (sieciowy dysk, uśpienie).
const POLL_MS = 5000

// Wybór sceny spośród sesji obszaru roboczego na wierzchu Orca (`workspace`: id sesji jego agentów):
// sesja agenta, który ostatnio zmienił stan w Orca, potem pracująca, potem najnowsza. Scena innego
// obszaru nie trafia ani do panelu, ani na pasek stanu, choćby jej agent ruszył się ostatni; bez sceny
// tego obszaru nie ma sceny.
export function pickScene(scenes: readonly OrcaScene[], lastSession: string | null, workspace: ReadonlySet<string>): OrcaScene | null {
  const here = (id: string | null) => id !== null && workspace.has(id)
  // Od najnowszej: po `/clear` ta sama sesja Orca ma dwa pliki, a liczy się ten, który jeszcze pisze.
  const live = scenes.filter(scene => !scene.ended && (here(scene.session) || here(scene.orcaSession))).sort((a, b) => b.at - a.at)
  const own = lastSession === null ? undefined : live.find(scene => scene.session === lastSession || scene.orcaSession === lastSession)
  if (own !== undefined) return own
  return live.find(scene => scene.working) ?? live[0] ?? null
}

// Tekst i kolor pasa stanu z tej samej sceny, którą rysuje panel.
export function statusOf(view: Kuznia): { text: string; tone: 'neutral' | 'accent' | 'success' | 'danger'; tooltip: string } {
  const { scene } = view
  if (scene === null) return { text: view.agentWorking ? 'Krux kuć' : 'Krux czuwać', tone: view.agentWorking ? 'accent' : 'neutral', tooltip: 'Kuźnia Kruxa: brak sceny z moda, tylko stan agenta' }
  const text = scene.waiting ? 'Krux czekać na hordę' : scene.working ? (scene.activity?.verb ?? 'Krux kuć') : 'Krux czuwać'
  const horde = scene.members.length > 0 ? ` · horda: ${scene.members.length}` : ''
  const tone = scene.red ? 'danger' : scene.moods.faces.Krux === 'proud' ? 'success' : scene.working ? 'accent' : 'neutral'
  const target = scene.working && scene.activity?.target ? `${scene.activity.target}\n` : ''
  return { text: `${text}${horde}`, tone, tooltip: `${target}${scene.root}` }
}

// Sprzątanie bieżącego uruchomienia: podgląd katalogu i zegary (`deactivate`).
let stop: (() => void) | null = null

export function deactivate(): void {
  stop?.()
  stop = null
}

export default function activate(orca: OrcaWorkerApi): void {
  const dir = join(homedir(), ORCA_SCENE_DIR)
  let view: Kuznia = { scene: null, agentWorking: false }
  let sent = ''
  let lastSession: string | null = null
  const working = new Map<string, boolean>()
  let timer: ReturnType<typeof setTimeout> | null = null
  let watcher: FSWatcher | null = null

  async function readScenes(): Promise<OrcaScene[]> {
    const names = await readdir(dir).catch(() => [] as string[])
    const now = Date.now()
    const scenes: OrcaScene[] = []
    for (const name of names) {
      if (!name.endsWith('.json')) continue
      const path = join(dir, name)
      const scene = parseOrcaScene(await readFile(path, 'utf8').catch(() => ''))
      if (scene === null) continue
      if (scene.ended && now - scene.at > ENDED_KEEP_MS) {
        await unlink(path).catch(() => undefined)
        continue
      }
      if (now - scene.at <= STALE_MS) scenes.push(scene)
    }
    return scenes
  }

  // Id sesji agentów obszaru roboczego na wierzchu (`agents.list`, `agent:read`). Zmianę obszaru worker
  // widzi przy następnym odczycie (zapasowy co `POLL_MS`), bo `workspace.changed` wymaga
  // `workspace:read`. Bez odpowiedzi Orca obszar jest nieznany, więc żadnej sceny: pusta kuźnia, nie cudza.
  async function workspaceSessions(): Promise<Set<string>> {
    try {
      const { agents } = await orca.host.call('agents.list')
      return new Set(agents.flatMap(agent => (agent.sessionId ? [agent.sessionId] : [])))
    } catch (error) {
      orca.log(`agenci obszaru roboczego: ${String(error)}`)
      return new Set<string>()
    }
  }

  async function refresh(): Promise<void> {
    const scene = pickScene(await readScenes(), lastSession, await workspaceSessions())
    const next: Kuznia = { scene, agentWorking: [...working.values()].some(Boolean) }
    const text = JSON.stringify(next)
    if (text === sent) return
    sent = text
    view = next
    orca.panels.post('krux.scena', view)
    const status = statusOf(view)
    await orca.host.call('statusBar.update', { id: 'krux', text: status.text, tone: status.tone, tooltip: status.tooltip }).catch(error => orca.log(`pas stanu: ${String(error)}`))
  }

  function soon(): void {
    if (timer !== null) return
    timer = setTimeout(() => {
      timer = null
      refresh().catch(error => orca.log(`odczyt sceny: ${String(error)}`))
    }, RESCAN_MS)
  }

  orca.panels.handle('krux.scena', async () => {
    await refresh()
    return view
  })

  orca.events.on('agent.status.changed', event => {
    working.set(event.paneKey, event.state === 'working')
    if (event.sessionId !== undefined) lastSession = event.sessionId
    soon()
  })

  let stopped = false
  void mkdir(dir, { recursive: true })
    .then(() => {
      if (stopped) return
      watcher = watch(dir, () => soon())
      watcher.on('error', error => orca.log(`podgląd katalogu: ${String(error)}`))
    })
    .catch(error => orca.log(`katalog sceny: ${String(error)}`))
  const poll = setInterval(soon, POLL_MS)
  soon()

  deactivate()
  stop = () => {
    stopped = true
    clearInterval(poll)
    if (timer !== null) clearTimeout(timer)
    timer = null
    watcher?.close()
  }
}
