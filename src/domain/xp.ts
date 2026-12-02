import type { Attr, Difficulty, EvidenceLevel, Independence, Rules } from './types'

export interface XpInput {
  minutes: number
  difficulty: Difficulty
  evidence: EvidenceLevel
  independence: Independence
  attr: Attr
  secondary: Attr | null
  fraction: number
  repeats: number
}

export function rawXp(r: Rules, i: Omit<XpInput, 'secondary'>) {
  const rate = i.difficulty === 'E' || i.difficulty === 'D' ? r.repeat.lowRate : r.repeat.highRate
  return (
    Math.min(i.minutes, r.minutesCap) *
    r.difficulty[i.difficulty] *
    r.evidence[i.evidence] *
    (i.attr === 'TEC' ? r.independence[i.independence] : 1) *
    i.fraction *
    r.baseFactor /
    (1 + i.repeats * rate)
  )
}

function roundHalfAway(x: number) {
  return Math.sign(x) * Math.round(Math.abs(x) + 1e-9)
}

export function cappedAward(r: Rules, raw: number, already: number) {
  const room = Math.max(0, r.dailyCap.perAttr - already)
  return roundHalfAway(Math.min(raw, room) + Math.max(0, raw - room) * r.dailyCap.beyond)
}

export function splitAward(r: Rules, raw: number, attr: Attr, secondary: Attr | null, today: Partial<Record<Attr, number>>) {
  const hasSecondary = secondary !== null && secondary !== attr
  const out: Partial<Record<Attr, number>> = {}
  out[attr] = cappedAward(r, hasSecondary ? raw * r.split.primary : raw, today[attr] ?? 0)
  if (hasSecondary) out[secondary] = cappedAward(r, raw * r.split.secondary, today[secondary] ?? 0)
  return out
}

export function previewXp(r: Rules, i: XpInput, today: Partial<Record<Attr, number>> = {}) {
  const raw = rawXp(r, i)
  const attrXp = splitAward(r, raw, i.attr, i.secondary, today)
  const total = Object.values(attrXp).reduce((a, b) => a + (b ?? 0), 0)
  return { raw, attrXp, total, merit: Math.floor(total * r.meritRate) }
}

export function levelFor(xp: number, base: number, exp: number) {
  return Math.floor(Math.pow(Math.max(xp, 0) / base, 1 / exp) + 1e-9) + 1
}

export function xpForLevel(level: number, base: number, exp: number) {
  return level <= 1 ? 0 : base * Math.pow(level - 1, exp)
}

export function levelProgress(xp: number, base: number, exp: number) {
  const level = levelFor(xp, base, exp)
  const floor = xpForLevel(level, base, exp)
  const next = xpForLevel(level + 1, base, exp)
  return { level, floor, next, into: xp - floor, span: next - floor, pct: (xp - floor) / (next - floor) }
}

export function baselineXp(r: Rules, score: number) {
  return Math.round(r.attrCurve.base * Math.pow(score * 2 - 2, r.attrCurve.exp))
}
