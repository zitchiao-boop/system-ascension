import type { Attr } from './types'

export interface History {
  events: { kind: string; xp: number; attr_xp: Partial<Record<Attr, number>>; created_at: string; detail: Record<string, unknown> }[]
  quests: { id: string; status: string; attr: Attr; category: string; campaign_id: string | null; est_minutes: number; quest_date: string; resolved_at: string | null; source: string; created_at: string; completion: null | { fraction: number; evidenceLevel: string | null; independence: string } }[]
  checkins: { day: string; minutes: number; energy: number; sleep_hours: number | null }[]
}

export interface Bucket {
  label: string
  start: string
  xp: number
  activityMinutes: number
  outcomes: number
  completed: number
  partial: number
  failed: number
  expired: number
  independent: number
  assisted: number
}

const DAY = 86400000

function isoDay(t: number) {
  return new Date(t).toISOString().slice(0, 10)
}

export function bucketSize(days: number) {
  return days <= 14 ? 1 : days <= 90 ? 7 : 30
}

export function buckets(h: History, today: string, days: number): Bucket[] {
  const size = bucketSize(days)
  const end = Date.parse(today + 'T00:00:00Z') + DAY
  const start = end - days * DAY
  const n = Math.ceil(days / size)
  const out: Bucket[] = Array.from({ length: n }, (_, i) => {
    const s = start + i * size * DAY
    const d = new Date(s)
    return {
      label: size === 30 ? d.toLocaleDateString(undefined, { month: 'short' }) : size === 7 ? d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : d.toLocaleDateString(undefined, { weekday: 'short' }),
      start: isoDay(s), xp: 0, activityMinutes: 0, outcomes: 0, completed: 0, partial: 0, failed: 0, expired: 0, independent: 0, assisted: 0,
    }
  })
  const idx = (iso: string) => {
    const t = Date.parse(iso.length === 10 ? iso + 'T00:00:00Z' : iso)
    if (t < start || t >= end) return -1
    return Math.min(n - 1, Math.floor((t - start) / (size * DAY)))
  }
  for (const e of h.events) {
    const i = idx(e.created_at)
    if (i < 0) continue
    if (e.kind === 'quest_completed' || e.kind === 'quest_partial') out[i].xp += e.xp
    if (e.kind === 'trial_passed') out[i].outcomes += 2
    if (e.kind === 'skill_changed' && (e.detail.to === 'completed' || e.detail.to === 'mastered')) out[i].outcomes += e.detail.to === 'mastered' ? 2 : 1
  }
  for (const q of h.quests) {
    const i = idx(q.resolved_at ?? q.quest_date)
    if (i < 0) continue
    if (q.status === 'completed') out[i].completed++
    if (q.status === 'partial') out[i].partial++
    if (q.status === 'failed') out[i].failed++
    if (q.status === 'expired') out[i].expired++
    if ((q.status === 'completed' || q.status === 'partial') && q.completion) {
      out[i].activityMinutes += q.est_minutes * (q.completion.fraction ?? 1)
      if (q.completion.evidenceLevel === 'artifact' || q.completion.evidenceLevel === 'verified') out[i].outcomes++
      if (q.attr === 'TEC' && q.completion.independence === 'independent') out[i].independent++
      if (q.attr === 'TEC' && q.completion.independence === 'ai-assisted') out[i].assisted++
    }
  }
  return out
}

export function attrTotals(h: History, sinceIso: string) {
  const t: Partial<Record<Attr, number>> = {}
  for (const e of h.events) {
    if (e.created_at < sinceIso || (e.kind !== 'quest_completed' && e.kind !== 'quest_partial')) continue
    for (const [k, v] of Object.entries(e.attr_xp)) t[k as Attr] = (t[k as Attr] ?? 0) + (v ?? 0)
  }
  return t
}

export function growthRate(h: History, today: string, days: number) {
  const end = Date.parse(today + 'T00:00:00Z') + DAY
  const mid = isoDay(end - (days / 2) * DAY)
  const startIso = isoDay(end - days * DAY)
  const first = attrTotals({ ...h, events: h.events.filter((e) => e.created_at < mid) }, startIso)
  const second = attrTotals(h, mid)
  return { first, second }
}
