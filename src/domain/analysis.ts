import { CAMPAIGNS } from './campaigns'
import type { Attr, Quest, SystemState } from './types'
import { ATTRS, ATTR_INFO } from './types'
import { unitStanding, wamForecast } from './wam'
import { levelFor } from './xp'

export type NoticeKind = 'SYSTEM NOTICE' | 'WEAKNESS DETECTED' | 'OPPORTUNITY DETECTED' | 'EMERGENCY' | 'RECOVERY'

export interface Notice { kind: NoticeKind; text: string; action: string; weight: number }

function daysAgo(today: string, iso: string) {
  return Math.round((Date.parse(today + 'T00:00:00Z') - Date.parse(iso.slice(0, 10) + 'T00:00:00Z')) / 86400000)
}

function daysUntil(today: string, day: string) {
  return Math.round((Date.parse(day + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / 86400000)
}

export function resolvedSince(quests: Quest[], today: string, days: number) {
  return quests.filter((q) => q.resolved_at && ['completed', 'partial', 'failed'].includes(q.status) && daysAgo(today, q.resolved_at) < days)
}

export function attributeLevels(state: SystemState) {
  const c = state.profile.rules.attrCurve
  return Object.fromEntries(ATTRS.map((a) => [a, levelFor(state.attrXp[a] ?? 0, c.base, c.exp)])) as Record<Attr, number>
}

export function analyse(state: SystemState): Notice[] {
  const out: Notice[] = []
  const { today } = state
  const target = state.profile.context.targetWam ?? 70

  if (!state.checkins.some((c) => c.day === today)) {
    out.push({ kind: 'SYSTEM NOTICE', text: 'No check-in recorded today. Missions cannot be sized without your real time and energy.', action: 'Check in to receive today’s missions.', weight: 100 })
  }

  for (const a of state.assessments) {
    if (a.score !== null || !a.due) continue
    const unit = state.units.find((u) => u.id === a.unit_id)
    const d = daysUntil(today, a.due)
    if (!unit || d < 0 || d > 7) continue
    const prepared = state.quests.some((q) => q.repeat_key === `asm:${a.id}` && q.status === 'completed')
    out.push({
      kind: d <= 3 ? 'EMERGENCY' : 'OPPORTUNITY DETECTED',
      text: `${unit.code} ${a.name} (${a.weight}%) is due in ${d} day${d === 1 ? '' : 's'}${prepared ? '' : ' and no preparation quest has been completed'}.`,
      action: 'Prioritise preparation over optional side quests.',
      weight: 90 - d * 5 + a.weight / 2,
    })
  }

  const wam = wamForecast(state.profile.wam_baseline, state.units, state.assessments, target)
  if (wam.neededAverage !== null) {
    if (wam.maxAchievable !== null && wam.maxAchievable < target) {
      out.push({ kind: 'WEAKNESS DETECTED', text: `A WAM of ${target} is no longer reachable with the units entered (maximum ${wam.maxAchievable.toFixed(3)}).`, action: 'Check your baseline WAM and units, or adjust the target honestly.', weight: 85 })
    } else if (wam.neededAverage > 75) {
      out.push({ kind: 'SYSTEM NOTICE', text: `Academic performance is the primary bottleneck in Campaign I. You need an average of ${wam.neededAverage.toFixed(1)} across remaining units to reach ${target}.`, action: 'Prioritise two academic revision quests over optional portfolio work today.', weight: 80 })
    }
  }
  for (const u of state.units.filter((x) => x.status === 'enrolled')) {
    const st = unitStanding(u, state.assessments)
    if (st.neededForTarget !== null && st.neededForTarget > 90 && st.graded > 0) {
      out.push({ kind: 'WEAKNESS DETECTED', text: `${u.code} needs ${st.neededForTarget.toFixed(0)}% on the remaining ${st.remainingWeight}% to reach its target mark.`, action: `Find the highest-weight remaining ${u.code} assessment and attack its weakest topic.`, weight: 70 })
    }
  }

  const recent = resolvedSince(state.quests, today, 14)
  const tec = recent.filter((q) => q.attr === 'TEC' && q.status !== 'failed' && q.completion)
  const assisted = tec.filter((q) => q.completion!.independence === 'ai-assisted').length
  if (tec.length >= 4 && assisted / tec.length >= 0.6) {
    out.push({ kind: 'WEAKNESS DETECTED', text: `${assisted} of your last ${tec.length} technical quests were AI-assisted. Project output is high, but independent ability is unproven.`, action: 'A remedial chain is recommended: next technical quests are no-AI with an explanation.', weight: 75 })
  }

  const failed = recent.filter((q) => q.status === 'failed').length
  if (recent.length >= 5 && failed / recent.length >= 0.4) {
    out.push({ kind: 'RECOVERY', text: `${failed} of ${recent.length} quests in 14 days failed. The plan is too heavy for your current capacity, not proof you can't do it.`, action: 'Lower daily minutes in your check-in or reject optional quests until the completion rate recovers.', weight: 78 })
  }

  const recentAttrs = new Set<string>()
  for (const e of state.events) {
    if ((e.kind === 'quest_completed' || e.kind === 'quest_partial') && daysAgo(today, e.created_at) < 14) Object.keys(e.attr_xp).forEach((k) => recentAttrs.add(k))
  }
  const since = state.profile.onboarded_at ? daysAgo(today, state.profile.onboarded_at) : 0
  if (since >= 14 && state.events.some((e) => e.kind === 'quest_completed')) {
    const neglected = ATTRS.filter((a) => !recentAttrs.has(a))
    if (neglected.length > 0) {
      out.push({ kind: 'SYSTEM NOTICE', text: `No progress in ${neglected.map((a) => ATTR_INFO[a].name).join(', ')} for 14 days.`, action: 'Accept one small quest in a neglected attribute this week.', weight: 40 })
    }
  }

  const planned = state.quests.filter((q) => q.source === 'manual' && daysAgo(today, q.created_at) < 7).length
  const done = recent.filter((q) => daysAgo(today, q.resolved_at!) < 7 && q.status === 'completed').length
  if (planned >= 8 && done < planned / 3) {
    out.push({ kind: 'WEAKNESS DETECTED', text: `You created ${planned} quests this week and completed ${done}. More planning than execution.`, action: 'Stop adding quests. Finish two existing ones first.', weight: 60 })
  }

  return out.sort((a, b) => b.weight - a.weight)
}

export function primaryObjective(state: SystemState) {
  const notices = analyse(state)
  const top = notices.find((n) => n.kind !== 'SYSTEM NOTICE' || !n.text.startsWith('No check-in'))
  const wam = wamForecast(state.profile.wam_baseline, state.units, state.assessments, state.profile.context.targetWam ?? 70)
  const campaign = CAMPAIGNS[0]
  return { campaign, wam, top }
}

export interface WeekReport {
  from: string
  to: string
  completed: Quest[]
  partial: Quest[]
  failed: Quest[]
  expired: Quest[]
  xp: number
  byAttr: Partial<Record<Attr, number>>
  minutesByCampaign: Record<string, number>
  activityMinutes: number
  outcomeEvidence: number
  independentTec: number
  assistedTec: number
}

export function weekReport(state: SystemState, endDay = state.today): WeekReport {
  const from = new Date(Date.parse(endDay + 'T00:00:00Z') - 6 * 86400000).toISOString().slice(0, 10)
  const inRange = (d: string | null) => !!d && d.slice(0, 10) >= from && d.slice(0, 10) <= endDay
  const qs = state.quests.filter((q) => inRange(q.quest_date))
  const completed = qs.filter((q) => q.status === 'completed')
  const partial = qs.filter((q) => q.status === 'partial')
  const byAttr: Partial<Record<Attr, number>> = {}
  let xp = 0
  for (const e of state.events) {
    if (!inRange(e.created_at) || (e.kind !== 'quest_completed' && e.kind !== 'quest_partial')) continue
    xp += e.xp
    for (const [k, v] of Object.entries(e.attr_xp)) byAttr[k as Attr] = (byAttr[k as Attr] ?? 0) + (v ?? 0)
  }
  const minutesByCampaign: Record<string, number> = {}
  for (const q of [...completed, ...partial]) {
    const k = q.campaign_id ?? 'other'
    minutesByCampaign[k] = (minutesByCampaign[k] ?? 0) + q.est_minutes * (q.completion?.fraction ?? 1)
  }
  const done = [...completed, ...partial]
  return {
    from, to: endDay, completed, partial,
    failed: qs.filter((q) => q.status === 'failed'),
    expired: qs.filter((q) => q.status === 'expired'),
    xp, byAttr, minutesByCampaign,
    activityMinutes: Object.values(minutesByCampaign).reduce((a, b) => a + b, 0),
    outcomeEvidence: done.filter((q) => q.completion?.evidenceLevel === 'verified' || q.completion?.evidenceLevel === 'artifact').length,
    independentTec: done.filter((q) => q.attr === 'TEC' && q.completion?.independence === 'independent').length,
    assistedTec: done.filter((q) => q.attr === 'TEC' && q.completion?.independence === 'ai-assisted').length,
  }
}
