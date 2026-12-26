// Scena poza Kruxem: kto z hordy na niej stoi, czyj dymek wisi i jakie znaki
// czekają na płótno. Każde zdarzenie to jedno przejście `crewAfter`; stan trzyma
// register.ts, jednym `update`. Kumpel mówi tylko wtedy, gdy stoi na scenie, i tylko
// o swoim kroku; na wynik reaguje ruchem, nie dymkiem.

import type { KruxActivity, KruxCrew, KruxCue, KruxEvent, KruxHordeMember, KruxScene } from '../types'
import { mateStep } from './mate-voice'
import { EVENT_HOLD_MS } from './mood'

export const EMPTY_CREW: KruxCrew = { members: [], bubble: null, cues: [] }

// Starsze znaki płótno już zagrało; tyle wystarczy na kilka zdarzeń naraz.
const CUES_KEPT = 8

export type CrewEvent =
  // Subagent z głównej pętli wchodzi na scenę.
  | { kind: 'spawn'; member: KruxHordeMember }
  // Narzędzie albo faza kumpla (dumanie, pisanie): jego poza i dymek z krokiem.
  | { kind: 'mate-tool'; agentId: string; doing: KruxActivity }
  // Narzędzie Kruxa: koniec dymka kumpla i reakcja Kruxa, gdy coś się stało.
  | { kind: 'own-tool'; event: KruxEvent | null }
  // Wynik narzędzia kumpla: reakcja na własną robotę.
  | { kind: 'mate-event'; agentId: string; event: KruxEvent }
  // Pętla kumpla skończona: oddaje zwój i schodzi ze sceny razem ze swoim krokiem.
  | { kind: 'mate-done'; agentId: string }
  // Silnik widzi przy życiu tylko tych; reszta schodzi bez zakończenia i bez zwoju.
  | { kind: 'running'; ids: ReadonlySet<string> }
  // Minął czas znaków.
  | { kind: 'expire' }

// Między narzędziami ork duma i pisze przy stanowisku ostatniego z nich, bez wyprawy po sprzęt.
// Rogu, pytania i czekania nie przeciąga: z ławy wstaje.
const PASSING: ReadonlySet<KruxScene> = new Set(['think', 'write', 'horn', 'ask', 'wait'])

export function staysAt(station: KruxScene, phase: KruxScene): boolean {
  return (phase === 'think' || phase === 'write') && !PASSING.has(station)
}

// Stan sprzed tej wersji nie ma znaków: brak to pusta lista.
export function cuesOf(crew: KruxCrew): KruxCue[] {
  return crew.cues ?? []
}

function cued(crew: KruxCrew, cue: KruxCue, now: number): KruxCue[] {
  return [...cuesOf(crew).filter(old => old.until > now), cue].slice(-CUES_KEPT)
}

export function crewAfter(crew: KruxCrew, event: CrewEvent, now: number): KruxCrew {
  const { members, bubble } = crew
  switch (event.kind) {
    case 'spawn':
      return { ...crew, members: [...members.filter(other => other.agentId !== event.member.agentId), event.member] }
    case 'mate-tool': {
      const member = members.find(other => other.agentId === event.agentId)
      if (member === undefined) return crew
      // Róg zostaje dla Kruxa: kumpel, który sam woła hordę, dalej kuje.
      const scene = event.doing.scene === 'horn' ? 'hammer' : event.doing.scene
      const next = member.startedAt !== undefined && staysAt(member.scene, scene) ? member : { ...member, scene, target: event.doing.target, ...(event.doing.startedAt === undefined ? {} : { startedAt: event.doing.startedAt }) }
      const moved = members.map(other => (other === member ? next : other))
      return { ...crew, members: moved, bubble: { kind: 'step', key: member.agentId, speaker: member.mate ?? 'ork', text: mateStep(member.mate, event.doing) } }
    }
    case 'own-tool': {
      if (event.event === null) return bubble === null ? crew : { ...crew, bubble: null }
      return { ...crew, bubble: null, cues: cued(crew, { key: 'krux', kind: event.event, until: now + EVENT_HOLD_MS }, now) }
    }
    case 'mate-event': {
      if (!members.some(other => other.agentId === event.agentId)) return crew
      return { ...crew, cues: cued(crew, { key: event.agentId, kind: event.event, until: now + EVENT_HOLD_MS }, now) }
    }
    case 'mate-done': {
      const left = members.filter(other => other.agentId !== event.agentId)
      if (left.length === members.length) return crew
      return {
        members: left,
        bubble: bubble?.key === event.agentId ? null : bubble,
        cues: cued(crew, { key: event.agentId, kind: 'handoff', until: now + EVENT_HOLD_MS }, now),
      }
    }
    case 'running': {
      const left = members.filter(other => event.ids.has(other.agentId))
      if (left.length === members.length) return crew
      return { ...crew, members: left, bubble: bubble !== null && !event.ids.has(bubble.key) ? null : bubble }
    }
    case 'expire': {
      const cues = cuesOf(crew)
      const fresh = cues.filter(cue => cue.until > now)
      return fresh.length === cues.length ? crew : { ...crew, cues: fresh }
    }
  }
}
