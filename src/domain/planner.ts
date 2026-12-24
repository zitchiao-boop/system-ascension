import type { SystemState } from './types'

export interface DayCapacity {
  checkedIn: boolean
  capacity: number
  committed: number
  remaining: number
  slotsLeft: number
}

export function dayCapacity(state: SystemState): DayCapacity {
  const today = state.today
  const rules = state.profile.rules
  const checkin = state.checkins.find((c) => c.day === today)
  const open = state.quests.filter((q) => q.quest_date <= today && (q.status === 'offered' || q.status === 'accepted'))
  const committed = open.filter((q) => q.status === 'accepted' || q.mandatory).reduce((s, q) => s + q.est_minutes, 0)
  const slotsLeft = Math.max(0, rules.maxDailyQuests - state.quests.filter((q) => q.quest_date === today).length)
  if (!checkin) return { checkedIn: false, capacity: 0, committed, remaining: 0, slotsLeft }
  const factor = rules.energyFactor[String(checkin.energy) as '1' | '2' | '3' | '4' | '5']
  const capacity = Math.round(checkin.minutes * factor)
  return { checkedIn: true, capacity, committed, remaining: Math.max(0, capacity - committed), slotsLeft }
}
