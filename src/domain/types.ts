import { z } from 'zod'

export const ATTRS = ['INT', 'TEC', 'FIN', 'DIS', 'VIT', 'CHA', 'INF'] as const
export type Attr = (typeof ATTRS)[number]

export const ATTR_INFO: Record<Attr, { name: string; scope: string }> = {
  INT: { name: 'Intelligence', scope: 'Academic performance, reasoning, knowledge, memory, problem-solving' },
  TEC: { name: 'Technical Mastery', scope: 'Programming, algorithms, engineering, security, networks, cloud, system design' },
  FIN: { name: 'Financial Power', scope: 'Income, savings, investing, literacy, business, wealth creation' },
  DIS: { name: 'Discipline', scope: 'Consistency, time management, focus, execution, reliability' },
  VIT: { name: 'Vitality', scope: 'Strength, exercise, nutrition, sleep, recovery, health' },
  CHA: { name: 'Charisma', scope: 'Communication, speaking, confidence, negotiation, leadership' },
  INF: { name: 'Influence', scope: 'Reputation, network, portfolio, mentorship, public contributions' },
}

export const RANKS = ['E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS'] as const
export type Rank = (typeof RANKS)[number]

export const DIFFICULTIES = ['E', 'D', 'C', 'B', 'A', 'S'] as const
export type Difficulty = (typeof DIFFICULTIES)[number]

export const CATEGORIES = ['main', 'daily', 'weekly', 'monthly', 'side', 'hidden', 'emergency', 'boss', 'promotion', 'legendary', 'recovery'] as const
export type Category = (typeof CATEGORIES)[number]

export const CATEGORY_LABEL: Record<Category, string> = {
  main: 'Main Story', daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly', side: 'Side', hidden: 'Hidden',
  emergency: 'Emergency', boss: 'Boss Battle', promotion: 'Promotion', legendary: 'Legendary', recovery: 'Recovery',
}

export const EVIDENCE_LEVELS = ['self', 'artifact', 'verified'] as const
export type EvidenceLevel = (typeof EVIDENCE_LEVELS)[number]

export const EVIDENCE_LABEL: Record<EvidenceLevel, string> = {
  self: 'Self-reported',
  artifact: 'Artifact (link, file, commit, screenshot)',
  verified: 'Verified by someone or something else (mark, grader, reviewer)',
}

export const INDEPENDENCE = ['independent', 'ai-assisted', 'na'] as const
export type Independence = (typeof INDEPENDENCE)[number]

export type QuestStatus = 'offered' | 'accepted' | 'completed' | 'partial' | 'failed' | 'rejected' | 'expired'
export type Outcome = 'completed' | 'partial' | 'failed'

const num = z.number().nonnegative()
const pos = z.number().positive()

export const rulesSchema = z.object({
  version: z.number(),
  minutesCap: pos,
  baseFactor: pos,
  difficulty: z.object({ E: pos, D: pos, C: pos, B: pos, A: pos, S: pos }),
  evidence: z.object({ self: pos, artifact: pos, verified: pos }),
  independence: z.object({ independent: pos, 'ai-assisted': pos, na: pos }),
  repeat: z.object({ windowDays: z.number().int().min(1).max(60), lowRate: num, highRate: num }),
  dailyCap: z.object({ perAttr: pos, beyond: z.number().min(0).max(1) }),
  split: z.object({ primary: z.number().min(0).max(1), secondary: z.number().min(0).max(1) }),
  meritRate: z.number().min(0).max(1),
  attrCurve: z.object({ base: pos, exp: pos }),
  globalCurve: z.object({ base: pos, exp: pos }),
  energyFactor: z.object({ '1': pos, '2': pos, '3': pos, '4': pos, '5': pos }),
  maxDailyQuests: z.number().int().min(1).max(20),
  ranks: z.array(z.object({
    rank: z.enum(RANKS),
    minLevel: z.number().int().min(1),
    trials: z.array(z.object({ key: z.string().min(1), title: z.string().min(1), criteria: z.string().min(1) })),
  })),
})
export type Rules = z.infer<typeof rulesSchema>

export interface Quest {
  id: string
  category: Category
  title: string
  narrative: string
  objective: string
  attr: Attr
  secondary_attr: Attr | null
  skill_id: string | null
  campaign_id: string | null
  difficulty: Difficulty
  est_minutes: number
  quest_date: string
  deadline: string | null
  mandatory: boolean
  criteria: string[]
  evidence_required: EvidenceLevel
  contributes_to: string
  reason: string
  repeat_key: string | null
  prerequisites: string[]
  parent_quest_id: string | null
  source: 'rules' | 'ai' | 'manual' | 'system'
  status: QuestStatus
  completion: null | {
    evidenceLevel: EvidenceLevel | null
    evidence: string
    independence: Independence
    fraction: number
    xp: number
    attrXp: Partial<Record<Attr, number>>
    merit: number
    repeats: number
    note: string
  }
  debrief: null | { note: string; source: string; summary?: string; causes?: string[] }
  created_at: string
  updated_at: string
  resolved_at: string | null
}

export interface QuestDraft {
  category: Category
  title: string
  narrative?: string
  objective?: string
  attr: Attr
  secondaryAttr?: Attr | null
  skillId?: string | null
  campaignId?: string | null
  difficulty: Difficulty
  estMinutes: number
  questDate?: string
  deadline?: string | null
  mandatory?: boolean
  criteria?: string[]
  evidenceRequired?: EvidenceLevel
  contributesTo?: string
  reason?: string
  repeatKey?: string | null
  prerequisites?: string[]
  source?: 'rules' | 'ai' | 'manual'
}

export interface Profile {
  display_name: string
  timezone: string
  rank: Rank
  title: string | null
  context: PlayerContext
  wam_baseline: WamBaseline | null
  dossier?: string
  reward_budget_myr: number
  ai_consent: boolean
  ai_consent_at: string | null
  onboarded_at: string | null
  rules: Rules
  created_at: string
  updated_at: string
}

export interface PlayerContext {
  age?: number
  location?: string
  citizenship?: string
  degree?: string
  expectedCompletion?: string
  targetWam?: number
  aspirations?: string
  constraints?: string
  dailyFixed?: string
  ai?: { provider: 'server' | 'local'; url?: string; model?: string }
}

export interface WamBaseline {
  wam: number
  weightedCredits: number
  verified: boolean
  note: string
}

export interface Checkin { day: string; minutes: number; energy: number; sleep_hours: number | null; note: string; created_at: string }

export interface ProgressionEvent {
  id: number
  kind: string
  quest_id: string | null
  idempotency_key: string
  xp: number
  attr_xp: Partial<Record<Attr, number>>
  merit: number
  detail: Record<string, unknown>
  created_at: string
}

export interface Trial { rank: Rank; trial_key: string; evidence_level: EvidenceLevel; evidence: string; passed_at: string }
export interface AchievementDef { key: string; title: string; description: string; hidden: boolean; grants_title: string | null; ord: number }
export interface Achievement { key: string; unlocked_at: string }

export interface Unit {
  id: string
  code: string
  name: string
  credit_points: number
  status: 'planned' | 'enrolled' | 'completed'
  final_mark: number | null
  target_mark: number | null
  semester: string
  note: string
}

export interface Assessment {
  id: string
  unit_id: string
  name: string
  weight: number
  score: number | null
  max_score: number
  due: string | null
  hurdle: boolean
}

export type SkillStatus = 'locked' | 'available' | 'in_progress' | 'completed' | 'mastered' | 'revision'

export interface SkillNode { id: string; tree: string; title: string; attr: Attr; prereqs: string[]; objectives: string[]; assessment: string; mastery: string; ord: number }
export interface SkillProgress { node_id: string; status: Exclude<SkillStatus, 'locked' | 'available'>; evidence_level: EvidenceLevel | null; evidence: string; updated_at: string }

export interface Reward { id: string; name: string; kind: 'leisure' | 'purchase' | 'experience'; merit_cost: number; cost_myr: number; note: string }

export interface SystemState {
  serverNow: string
  today: string
  profile: Profile
  attrXp: Partial<Record<Attr, number>>
  todayAttrXp: Partial<Record<Attr, number>>
  totalXp: number
  merit: number
  streak: number
  monthSpentMyr: number
  quests: Quest[]
  checkins: Checkin[]
  events: ProgressionEvent[]
  trials: Trial[]
  achievementDefs: AchievementDef[]
  achievements: Achievement[]
  units: Unit[]
  assessments: Assessment[]
  skillNodes: SkillNode[]
  skillProgress: SkillProgress[]
  rewards: Reward[]
}
