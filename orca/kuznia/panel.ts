// Panel kuźni w Orca: strona z podpisem, pokojem i kopalnią. Klatkę liczy `rysunek.ts` tym samym
// silnikiem płótna co pas moda; scenę podaje worker (`orca/worker.ts`), zegar klatek tyka tutaj.
import { FRAME_MS, SPEAKER_COLOR } from '../../hooks/sprites.ts'
import type { Kuznia } from '../protocol.ts'
import { klatka, plotna, tick } from './rysunek.ts'

// Tło sceny: ta sama skała co tło Desktopu, w jasnym motywie też, bo piksele mają własne kolory.
const ROCK = '#14110f'

const style = document.createElement('style')
style.textContent = `
  html, body { margin: 0; height: 100%; }
  body { display: flex; flex-direction: column; gap: 8px; padding: 8px; box-sizing: border-box;
    font: 12px system-ui, sans-serif; color: var(--orca-foreground); background: var(--orca-background); overflow: hidden; }
  #caption { display: flex; gap: 8px; align-items: baseline; min-height: 16px; white-space: nowrap; overflow: hidden; }
  #verb { font-weight: 600; color: ${SPEAKER_COLOR.Krux}; }
  #target, #tally, #source { color: var(--orca-muted-foreground); overflow: hidden; text-overflow: ellipsis; }
  #source { font-size: 11px; }
  .stage { background: ${ROCK}; border-radius: 6px; overflow: hidden; line-height: 0; }
  .stage svg { width: 100%; height: auto; display: block; }
  #mine { flex: 1; min-height: 0; }
`
document.head.append(style)
document.body.innerHTML = '<div id="caption"><span id="verb"></span><span id="target"></span><span id="tally"></span></div><div id="band" class="stage"></div><div id="mine" class="stage"></div><div id="source"></div>'

const byId = (id: string) => document.getElementById(id)!
const bandEl = byId('band')
const mineEl = byId('mine')

let view: Kuznia = { scene: null, agentWorking: false }
const canvases = plotna()
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')

function setText(id: string, text: string): void {
  const element = byId(id)
  if (element.textContent !== text) element.textContent = text
}

function setSvg(element: HTMLElement, source: string): void {
  if (element.dataset.source === source) return
  element.dataset.source = source
  element.innerHTML = source
}

function draw(): void {
  const width = bandEl.clientWidth
  if (width === 0) return
  const frame = klatka(canvases, view, Date.now(), width, mineEl.clientHeight, reduced.matches)
  setText('verb', frame.verb)
  setText('target', frame.target)
  setText('tally', frame.tally)
  setText('source', frame.source)
  setSvg(bandEl, frame.band)
  setSvg(mineEl, frame.mine)
}

function show(next: Kuznia): void {
  view = next
  draw()
}

orca.plugin.on('krux.scena', show)
orca.plugin.request('krux.scena').then(show).catch(() => draw())
new ResizeObserver(() => draw()).observe(document.body)
setInterval(() => {
  if (document.hidden) return
  tick(canvases)
  draw()
}, FRAME_MS)
draw()
