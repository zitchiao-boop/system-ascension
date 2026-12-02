import { skillStatuses } from './skills'
import type { Attr, Difficulty, QuestDraft, SystemState } from './types'
import { unitStanding, wamForecast } from './wam'

export interface Plan {
  capacity: number
  committed: number
  proposals: QuestDraft[]
  overload: boolean
  notes: string[]
}

function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000)
}

function weekday(day: string) {
  return new Date(day + 'T00:00:00Z').getUTCDay()
}

function hash(s: string) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

interface Candidate { draft: QuestDraft; priority: number }

export function planDay(state: SystemState): Plan {
  const today = state.today
  const rules = state.profile.rules
  const checkin = state.checkins.find((c) => c.day === today)
  const notes: string[] = []
  if (!checkin) return { capacity: 0, committed: 0, proposals: [], overload: false, notes: ['Check in first: the System sizes today to your real time and energy.'] }

  const factor = rules.energyFactor[String(checkin.energy) as '1' | '2' | '3' | '4' | '5']
  const capacity = Math.round(checkin.minutes * factor)
  const open = state.quests.filter((q) => q.quest_date <= today && (q.status === 'offered' || q.status === 'accepted'))
  const todaysKeys = new Set(state.quests.filter((q) => q.quest_date === today && q.repeat_key).map((q) => q.repeat_key!))
  const committed = open.filter((q) => q.status === 'accepted' || q.mandatory).reduce((s, q) => s + q.est_minutes, 0)
  const lowEnergy = checkin.energy <= 2
  const c: Candidate[] = []
  const add = (draft: QuestDraft, priority: number) => {
    if (draft.repeatKey && todaysKeys.has(draft.repeatKey)) return
    c.push({ draft: { source: 'rules', questDate: today, ...draft }, priority })
  }

  const enrolled = state.units.filter((u) => u.status === 'enrolled')
  for (const a of state.assessments) {
    if (a.score !== null || !a.due) continue
    const unit = state.units.find((u) => u.id === a.unit_id)
    if (!unit || unit.status === 'completed') continue
    const days = daysBetween(today, a.due)
    if (days < 0 || days > 14) continue
    const difficulty: Difficulty = a.weight >= 30 ? 'B' : a.weight >= 15 ? 'C' : 'D'
    const urgent = days <= 3
    add({
      category: urgent ? 'emergency' : 'main',
      title: `Prepare ${unit.code}: ${a.name}`,
      narrative: `${a.name} is worth ${a.weight}% of ${unit.code} and is due in ${days} day${days === 1 ? '' : 's'}.`,
      objective: `Do one focused block of preparation for ${a.name}: past questions or the hardest open topic first.`,
      attr: 'INT', secondaryAttr: 'DIS', campaignId: 'final-semester', difficulty,
      estMinutes: lowEnergy ? 45 : urgent ? 90 : 60,
      deadline: a.due + 'T23:59:00+08:00', mandatory: urgent,
      criteria: ['Worked on the weakest topic, not the most comfortable one', 'Wrote down what is still unclear'],
      evidenceRequired: 'self',
      contributesTo: `Campaign I: ${unit.code} mark and final WAM`,
      reason: `Due in ${days} day${days === 1 ? '' : 's'}, weight ${a.weight}%.`,
      repeatKey: `asm:${a.id}`,
    }, 100 - days * 5 + a.weight)
  }

  if (enrolled.length > 0) {
    const unit = enrolled[hash(today) % enrolled.length]
    const st = unitStanding(unit, state.assessments)
    add({
      category: 'daily', title: `Active recall: ${unit.code}`,
      narrative: 'Memory fades unless it is pulled back out. Rereading notes does not count.',
      objective: `Close your notes and answer questions on one ${unit.code} topic from memory, then check and mark yourself.`,
      attr: 'INT', campaignId: 'final-semester', difficulty: 'D', estMinutes: 30,
      criteria: ['Answered from memory before looking', 'Recorded a score out of 10'],
      evidenceRequired: 'self',
      contributesTo: `Campaign I: ${unit.code}`,
      reason: st.neededForTarget !== null && st.soFar !== null ? `You need about ${Math.round(st.neededForTarget)}% on the rest of ${unit.code} to hit target.` : `Spaced recall for ${unit.code}.`,
      repeatKey: `recall:${unit.code}`,
    }, 60)
  }

  const status = skillStatuses(state.skillNodes, state.skillProgress)
  const engineer = state.skillNodes.filter((n) => n.tree === 'engineer')
  const active = engineer.find((n) => status.get(n.id) === 'in_progress' || status.get(n.id) === 'revision')
    ?? engineer.find((n) => status.get(n.id) === 'available')
  if (active) {
    const starting = status.get(active.id) === 'available'
    add({
      category: 'side', title: `${starting ? 'Begin' : 'Train'}: ${active.title}`,
      narrative: 'AI-assisted output is not the same as your own ability. This block is yours alone.',
      objective: starting ? `Start ${active.title}: ${active.objectives[0]}.` : `Practise ${active.title} with no AI: ${active.assessment}`,
      attr: 'TEC', skillId: active.id, campaignId: 'engineer', difficulty: 'C', estMinutes: lowEnergy ? 30 : 45,
      criteria: ['No AI generated any of the code', 'Can explain what you wrote out loud'],
      evidenceRequired: 'artifact',
      contributesTo: "Campaign II: The Engineer's Awakening",
      reason: 'Independent programming is the gap the System is built to close.',
      repeatKey: `skill:${active.id}`,
    }, 55)
  }

  if (lowEnergy) {
    add({
      category: 'daily', title: 'Recovery: walk and mobility',
      narrative: 'Low energy is information, not failure. Recovery is training.',
      objective: 'Easy 20-minute walk or mobility routine. Nothing intense.',
      attr: 'VIT', difficulty: 'E', estMinutes: 20, criteria: ['Kept it easy'], evidenceRequired: 'self',
      contributesTo: 'Campaign VII: The Physical Awakening', reason: `Energy ${checkin.energy}/5: recovery over intensity.`,
      repeatKey: 'vit:recovery',
    }, 50)
  } else {
    const trainedYesterday = state.quests.some((q) => q.repeat_key === 'vit:training' && q.status === 'completed' && daysBetween(q.quest_date, today) === 1)
    add(trainedYesterday ? {
      category: 'daily', title: 'Rest day: mobility and protein',
      narrative: 'Muscle is built during recovery. A planned rest day is part of the programme.',
      objective: '10 minutes of mobility and hit your protein target.',
      attr: 'VIT', difficulty: 'E', estMinutes: 15, criteria: ['Mobility done', 'Protein target hit'], evidenceRequired: 'self',
      contributesTo: 'Campaign VII: The Physical Awakening', reason: 'You trained yesterday.', repeatKey: 'vit:rest',
    } : {
      category: 'daily', title: 'Training session',
      narrative: 'Strength is earned one logged session at a time.',
      objective: 'Complete a planned workout with good form. Log sets, reps and weights.',
      attr: 'VIT', secondaryAttr: 'DIS', difficulty: 'C', estMinutes: 60,
      criteria: ['Warm-up done', 'Every set logged'], evidenceRequired: 'self',
      contributesTo: 'Campaign VII: The Physical Awakening', reason: 'Consistency builds the body.', repeatKey: 'vit:training',
    }, 45)
  }

  const rotation: { attr: Attr; title: string; objective: string; campaign: string; contributes: string }[] = [
    { attr: 'CHA', title: 'Real time with someone who matters', objective: 'Spend 30 minutes with a friend or family member, phone away.', campaign: 'social', contributes: 'Campaign VIII: meaningful relationships' },
    { attr: 'INF', title: 'One professional connection', objective: 'Send a thoughtful message to one engineer or alumnus you admire.', campaign: 'big-tech', contributes: 'Campaign IV: network' },
    { attr: 'FIN', title: 'Money check', objective: 'Record this week’s spending and note one thing to cut or keep.', campaign: 'wealth', contributes: 'Campaign VI: budgeting' },
    { attr: 'CHA', title: 'Clear communication rep', objective: 'Write one structured update (context, progress, blocker, next step) for work or study.', campaign: 'social', contributes: 'Campaign VIII: professional communication' },
  ]
  const pick = rotation[weekday(today) % rotation.length]
  add({
    category: 'side', title: pick.title, objective: pick.objective, attr: pick.attr, campaignId: pick.campaign,
    difficulty: 'E', estMinutes: pick.attr === 'CHA' && pick.title.startsWith('Real') ? 30 : 15, criteria: ['Done for real, not planned'],
    evidenceRequired: 'self', contributesTo: pick.contributes, reason: 'Balanced growth: neglected attributes become bottlenecks.',
    repeatKey: `rot:${pick.attr}:${pick.title}`,
  }, 30)

  if (weekday(today) === 1) {
    add({
      category: 'weekly', title: 'Weekly review',
      objective: 'Read the weekly report, pick the one bottleneck to attack this week, and set next week’s fixed commitments.',
      attr: 'DIS', difficulty: 'D', estMinutes: 30, mandatory: true, criteria: ['One bottleneck chosen', 'Calendar updated'],
      evidenceRequired: 'self', contributesTo: 'All campaigns', reason: 'Monday reset.', repeatKey: 'weekly:review',
    }, 90)
  }

  add({
    category: 'daily', title: 'Shutdown: log and set tomorrow',
    objective: 'Log every quest outcome honestly and choose tomorrow’s single most important task.',
    attr: 'DIS', difficulty: 'E', estMinutes: 10, mandatory: true, criteria: ['Every quest resolved', 'Tomorrow’s top task named'],
    evidenceRequired: 'self', contributesTo: 'Discipline: reliability', reason: 'Closing the loop daily is what makes the System accurate.',
    repeatKey: 'dis:shutdown',
  }, 80)

  const wam = wamForecast(state.profile.wam_baseline, state.units, state.assessments, state.profile.context.targetWam ?? 70)
  if (wam.neededAverage !== null && wam.neededAverage > 75) {
    for (const x of c) if (x.draft.campaignId === 'final-semester') x.priority += 25
    notes.push(`Campaign I is the bottleneck: you need a ${wam.neededAverage.toFixed(1)} average across remaining units.`)
  }

  c.sort((a, b) => Number(b.draft.mandatory ?? false) - Number(a.draft.mandatory ?? false) || b.priority - a.priority)
  const slots = Math.max(0, rules.maxDailyQuests - open.filter((q) => q.quest_date === today).length)
  const proposals: QuestDraft[] = []
  let used = committed
  for (const x of c) {
    if (proposals.length >= slots) break
    if (x.draft.mandatory || used + x.draft.estMinutes <= capacity) {
      proposals.push(x.draft)
      used += x.draft.estMinutes
    }
  }
  const overload = used > capacity
  if (overload) notes.push(`Mandatory work (${used} min) exceeds today’s capacity (${capacity} min). Reschedule or cut scope before starting.`)
  if (lowEnergy) notes.push('Low energy recorded: the System reduced intensity today.')
  return { capacity, committed, proposals, overload, notes }
}
