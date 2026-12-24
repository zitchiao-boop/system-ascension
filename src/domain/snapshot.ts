import { analyse, attributeLevels } from './analysis'
import { dayCapacity } from './planner'
import type { Quest, SystemState } from './types'
import { unitStanding, wamForecast } from './wam'
import { levelFor } from './xp'

function slimQuest(q: Quest) {
  return {
    title: q.title, category: q.category, attr: q.attr, difficulty: q.difficulty, minutes: q.est_minutes, date: q.quest_date, status: q.status,
    mandatory: q.mandatory, independence: q.completion?.independence, evidenceLevel: q.completion?.evidenceLevel,
  }
}

export function buildSnapshot(state: SystemState, failed?: Quest) {
  const rules = state.profile.rules
  const checkin = state.checkins.find((c) => c.day === state.today)
  const day = dayCapacity(state)
  const target = state.profile.context.targetWam ?? 70
  const recent = state.quests.filter((q) => q.quest_date >= new Date(Date.parse(state.today) - 14 * 86400000).toISOString().slice(0, 10))
  return {
    today: state.today,
    weekday: new Date(`${state.today}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' }),
    dossier: state.profile.dossier?.trim() || null,
    player: {
      rank: state.profile.rank,
      globalLevel: levelFor(state.totalXp, rules.globalCurve.base, rules.globalCurve.exp),
      attributeLevels: attributeLevels(state),
      streak: state.streak,
      context: { ...state.profile.context, ai: undefined },
    },
    checkin: checkin ? { freeMinutes: checkin.minutes, energy: checkin.energy, sleepHours: checkin.sleep_hours } : null,
    remainingCapacityMinutes: day.remaining,
    missionSlotsLeft: day.slotsLeft,
    academics: {
      wam: wamForecast(state.profile.wam_baseline, state.units, state.assessments, target),
      targetWam: target,
      units: state.units.filter((u) => u.status !== 'completed').map((u) => ({
        code: u.code, status: u.status, standing: unitStanding(u, state.assessments, u.target_mark ?? target),
        assessments: state.assessments.filter((a) => a.unit_id === u.id).map((a) => ({ name: a.name, weight: a.weight, scored: a.score !== null ? Math.round((a.score / a.max_score) * 100) : null, due: a.due })),
      })),
    },
    skillsInProgress: state.skillProgress.filter((p) => p.status === 'in_progress' || p.status === 'revision').map((p) => state.skillNodes.find((n) => n.id === p.node_id)?.title ?? p.node_id),
    skillsCompleted: state.skillProgress.filter((p) => p.status === 'completed' || p.status === 'mastered').map((p) => state.skillNodes.find((n) => n.id === p.node_id)?.title ?? p.node_id),
    openQuests: state.quests.filter((q) => q.status === 'offered' || q.status === 'accepted').map(slimQuest),
    last14Days: recent.filter((q) => !['offered', 'accepted'].includes(q.status)).map(slimQuest),
    ruleEngineNotices: analyse(state).map((n) => `${n.kind}: ${n.text}`),
    rewardBudgetMyrLeft: Math.max(0, state.profile.reward_budget_myr - state.monthSpentMyr),
    ...(failed ? { failedQuest: { ...slimQuest(failed), objective: failed.objective, criteria: failed.criteria, playerNote: failed.debrief?.note ?? '' } } : {}),
  }
}
