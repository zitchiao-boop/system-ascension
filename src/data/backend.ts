import type { SupabaseClient } from '@supabase/supabase-js'
import type { PGlite } from '@electric-sql/pglite'

export type Args = Record<string, unknown>

export interface Backend {
  mode: 'cloud' | 'local'
  call<T>(fn: string, args?: Args): Promise<T>
  accessToken(): Promise<string | null>
}

export class SystemError extends Error {
  code: string
  constructor(code: string) {
    super(code)
    this.code = code
  }
}

function toError(e: unknown) {
  const msg = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e)
  const code = Object.keys(FRIENDLY).filter((k) => msg.includes(k)).sort((a, b) => b.length - a.length)[0]
  return new SystemError(code ?? msg)
}

export const FRIENDLY: Record<string, string> = {
  not_authenticated: 'You are signed out. Sign in again.',
  quest_not_found: 'That quest no longer exists.',
  quest_already_resolved: 'That quest is already resolved.',
  quest_not_offered: 'Only offered quests can be accepted.',
  quest_not_accepted: 'Accept the quest before resolving it.',
  prerequisites_incomplete: 'Complete its prerequisite quests first.',
  evidence_insufficient: 'This quest needs stronger evidence than that.',
  evidence_missing: 'Add the evidence itself (a link, file name, mark or reviewer).',
  invalid_fraction: 'Partial completion must be between 1% and 99%.',
  idempotency_key_required: 'Request was malformed. Try again.',
  invalid_rules: 'Those rules are invalid and were not saved.',
  title_locked: 'That title is still locked.',
  already_onboarded: 'Onboarding is already complete.',
  invalid_baseline: 'Baselines must be between 1 and 5.',
  checkin_day_out_of_range: 'Check-ins can only be logged for the last 7 days.',
  unknown_trial: 'Unknown promotion trial.',
  trial_needs_artifact_or_verified_evidence: 'Promotion trials need an artifact or verified evidence.',
  level_too_low: 'Your global level is too low for promotion.',
  trials_incomplete: 'Every promotion trial must be passed first.',
  max_rank: 'You are already at the highest rank.',
  rank_not_configured: 'The next rank has no requirements configured.',
  weights_exceed_100: 'Assessment weights in a unit cannot exceed 100%.',
  unit_not_found: 'That unit no longer exists.',
  skill_prerequisites_incomplete: 'Complete the prerequisite skills first.',
  mastery_needs_artifact_or_verified_evidence: 'Mastery needs an artifact or verified evidence of at least a sentence.',
  not_enough_merit: 'Not enough Merit for that reward yet.',
  over_reward_budget: 'That would exceed your monthly reward budget. The System will not encourage overspending.',
  reward_not_found: 'That reward no longer exists.',
  invalid_timezone: 'Unknown timezone.',
}

export function friendly(e: unknown) {
  if (e instanceof SystemError) return FRIENDLY[e.code] ?? e.code
  return e instanceof Error ? e.message : String(e)
}

export function supabaseBackend(client: SupabaseClient): Backend {
  return {
    mode: 'cloud',
    async call<T>(fn: string, args: Args = {}) {
      const { data, error } = await client.rpc(fn, args)
      if (error) throw toError(error)
      return data as T
    },
    async accessToken() {
      const { data } = await client.auth.getSession()
      return data.session?.access_token ?? null
    },
  }
}

export function pgliteBackend(db: PGlite): Backend {
  let queue = Promise.resolve() as Promise<unknown>
  return {
    mode: 'local',
    call<T>(fn: string, args: Args = {}) {
      const run = async () => {
        if (!/^[a-z_]+$/.test(fn)) throw new SystemError('invalid_function')
        const names = Object.keys(args)
        names.forEach((n) => { if (!/^p(_[a-z_]+)?$/.test(n)) throw new SystemError('invalid_argument') })
        const sql = `select public.${fn}(${names.map((n, i) => `${n} => $${i + 1}`).join(', ')}) as r`
        const values = names.map((n) => {
          const v = args[n]
          return v !== null && typeof v === 'object' ? JSON.stringify(v) : v
        })
        try {
          const res = await db.query<{ r: T }>(sql, values)
          return res.rows[0].r
        } catch (e) {
          throw toError(e)
        }
      }
      const p = queue.then(run, run)
      queue = p.catch(() => undefined)
      return p
    },
    async accessToken() {
      return null
    },
  }
}
