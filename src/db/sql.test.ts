import { PGlite } from '@electric-sql/pglite'
import { beforeEach, describe, expect, it } from 'vitest'
import { previewXp, levelFor } from '../domain/xp'
import { DIFFICULTIES, EVIDENCE_LEVELS, INDEPENDENCE, ATTRS, type Rules, type SystemState } from '../domain/types'
import { rulesSchema } from '../domain/types'
import { migrate, signIn } from './local'

let db: PGlite
const B = '00000000-0000-4000-8000-0000000000bb'

async function rpc<T = unknown>(fn: string, args: unknown[] = []): Promise<T> {
  const params = args.map((_, i) => `$${i + 1}`).join(', ')
  const res = await db.query<{ r: T }>(`select public.${fn}(${params}) as r`, args)
  return res.rows[0].r
}

async function fails(fn: string, args: unknown[], msg: string) {
  await expect(rpc(fn, args)).rejects.toThrow(msg)
}

async function setNow(iso: string) {
  await db.query(`select set_config('system.now', $1, false)`, [iso])
}

const state = () => rpc<SystemState>('get_state')

async function makeQuest(over: Record<string, unknown> = {}) {
  const ids = await rpc<string[]>('create_quests', [JSON.stringify([{ category: 'daily', title: 'Q', attr: 'INT', difficulty: 'C', estMinutes: 60, ...over }])])
  return ids[0]
}

async function accepted(over: Record<string, unknown> = {}) {
  const id = await makeQuest(over)
  await rpc('update_quest', [id, JSON.stringify({ action: 'accept' })])
  return id
}

let n = 0
const key = () => `idem-key-${++n}-${Math.random().toString(36).slice(2)}`

const complete = (id: string, o: Partial<{ outcome: string; fraction: number | null; ev: string; evidence: string; ind: string; note: string; idem: string }> = {}) =>
  rpc<{ duplicate: boolean; xp: number; attrXp: Record<string, number>; merit: number; recoveryQuestId: string | null; unlocked: string[] }>('complete_quest', [
    id, o.outcome ?? 'completed', o.fraction ?? null, o.ev ?? 'self', o.evidence ?? '', o.ind ?? 'na', o.note ?? '', o.idem ?? key(),
  ])

beforeEach(async () => {
  db = new PGlite()
  await migrate(db)
  await signIn(db)
  await setNow('2026-12-01T02:00:00Z')
})

describe('migrations', () => {
  it('apply cleanly and seed skill nodes and achievements', async () => {
    const s = await state()
    expect(s.skillNodes.length).toBeGreaterThan(40)
    expect(s.achievementDefs.length).toBe(12)
    expect(s.profile.rank).toBe('E')
    expect(s.today).toBe('2026-12-01')
  })

  it('are idempotent when re-run', async () => {
    await migrate(db)
    const r = await db.query<{ n: number }>('select count(*)::int as n from public._migrations')
    expect(r.rows[0].n).toBe(4)
  })

  it('default rules satisfy both the SQL and the TypeScript validators', async () => {
    const r = await rpc<Rules>('default_rules')
    expect(rulesSchema.safeParse(r).success).toBe(true)
    expect(await rpc<boolean>('rules_valid', [JSON.stringify(r)])).toBe(true)
    expect(await rpc<boolean>('rules_valid', [JSON.stringify({ ...r, difficulty: { ...r.difficulty, S: 0 } })])).toBe(false)
  })

  it('requires a signed-in user', async () => {
    await db.query(`select set_config('request.jwt.claim.sub', '', false)`)
    await fails('get_state', [], 'not_authenticated')
  })
})

describe('XP formula parity between Postgres and TypeScript', () => {
  it('matches for 300 random cases', async () => {
    const r = await rpc<Rules>('default_rules')
    let seed = 7
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)]
    for (let i = 0; i < 300; i++) {
      const attr = pick(ATTRS)
      const sec = rnd() < 0.5 ? null : pick(ATTRS)
      const input = {
        minutes: 1 + Math.floor(rnd() * 400), difficulty: pick(DIFFICULTIES), evidence: pick(EVIDENCE_LEVELS),
        independence: pick(INDEPENDENCE), attr, secondary: sec, fraction: Math.round(rnd() * 100) / 100, repeats: Math.floor(rnd() * 6),
      }
      const today = { [attr]: Math.floor(rnd() * 400), ...(sec ? { [sec]: Math.floor(rnd() * 400) } : {}) }
      const raw = await rpc<string>('quest_raw_xp', [JSON.stringify(r), input.minutes, input.difficulty, input.evidence, input.independence, input.attr, input.fraction, input.repeats])
      const split = await rpc<Record<string, number>>('split_award', [JSON.stringify(r), raw, input.attr, input.secondary, JSON.stringify(today)])
      const ts = previewXp(r, input, today)
      expect(Number(raw)).toBeCloseTo(ts.raw, 6)
      expect(split).toEqual(ts.attrXp)
    }
  })

  it('level thresholds agree', async () => {
    for (const xp of [0, 99, 100, 101, 282, 283, 1000, 5196, 5197, 99999]) {
      const sql = await rpc<number>('level_for', [xp, 100, 1.5])
      expect(sql).toBe(levelFor(xp, 100, 1.5))
    }
  })
})

describe('quest lifecycle', () => {
  it('awards XP once and records an auditable event', async () => {
    const id = await accepted()
    const res = await complete(id)
    expect(res.duplicate).toBe(false)
    expect(res.xp).toBe(34)
    const s = await state()
    expect(s.totalXp).toBe(34)
    expect(s.attrXp.INT).toBe(34)
    expect(s.quests.find((q) => q.id === id)!.status).toBe('completed')
    expect(s.events.filter((e) => e.quest_id === id && e.kind === 'quest_completed')).toHaveLength(1)
  })

  it('a retried request with the same idempotency key does not double-award', async () => {
    const id = await accepted()
    const k = key()
    const a = await complete(id, { idem: k })
    const b = await complete(id, { idem: k })
    expect(b.duplicate).toBe(true)
    expect(b.xp).toBe(a.xp)
    expect((await state()).totalXp).toBe(a.xp)
  })

  it('a double-click with different keys still awards only once', async () => {
    const id = await accepted()
    const a = await complete(id)
    const b = await complete(id)
    expect(b.duplicate).toBe(true)
    expect((await state()).totalXp).toBe(a.xp)
  })

  it('concurrent submissions award once', async () => {
    const id = await accepted()
    const results = await Promise.allSettled([complete(id), complete(id), complete(id)])
    const ok = results.filter((r) => r.status === 'fulfilled').map((r) => (r as PromiseFulfilledResult<{ duplicate: boolean; xp: number }>).value)
    expect(ok.filter((r) => !r.duplicate)).toHaveLength(1)
    expect((await state()).totalXp).toBe(ok.find((r) => !r.duplicate)!.xp)
  })

  it('cannot complete a quest that was never accepted', async () => {
    const id = await makeQuest()
    await fails('complete_quest', [id, 'completed', null, 'self', '', 'na', '', key()], 'quest_not_accepted')
  })

  it('enforces evidence requirements', async () => {
    const id = await accepted({ evidenceRequired: 'artifact' })
    await fails('complete_quest', [id, 'completed', null, 'self', '', 'na', '', key()], 'evidence_insufficient')
    await fails('complete_quest', [id, 'completed', null, 'artifact', '', 'na', '', key()], 'evidence_missing')
    const ok = await complete(id, { ev: 'artifact', evidence: 'github.com/me/repo/commit/abc' })
    expect(ok.xp).toBeGreaterThan(0)
  })

  it('partial completion scales XP and validates the fraction', async () => {
    const id = await accepted()
    await fails('complete_quest', [id, 'partial', 1, 'self', '', 'na', '', key()], 'invalid_fraction')
    const res = await complete(id, { outcome: 'partial', fraction: 0.5 })
    expect(res.xp).toBe(17)
  })

  it('failure gives no XP, keeps history, and creates an easier recovery quest for tomorrow', async () => {
    const id = await accepted({ difficulty: 'B', estMinutes: 90 })
    const res = await complete(id, { outcome: 'failed', note: 'Ran out of time because I started too late in the evening.' })
    expect(res.xp).toBe(0)
    const s = await state()
    const rec = s.quests.find((q) => q.id === res.recoveryQuestId)!
    expect(rec.category).toBe('recovery')
    expect(rec.difficulty).toBe('C')
    expect(rec.est_minutes).toBe(45)
    expect(rec.quest_date).toBe('2026-12-02')
    expect(s.achievements.map((a) => a.key)).toContain('honest_ledger')
  })

  it('technical XP rewards independence over AI assistance', async () => {
    const a = await accepted({ attr: 'TEC' })
    const b = await accepted({ attr: 'TEC' })
    const ind = await complete(a, { ind: 'independent' })
    const ai = await complete(b, { ind: 'ai-assisted' })
    expect(ind.xp).toBeGreaterThan(ai.xp * 1.9)
  })

  it('repeated low-effort quests decay within the window', async () => {
    const xps: number[] = []
    for (let i = 0; i < 4; i++) {
      const id = await accepted({ difficulty: 'E', estMinutes: 30, repeatKey: 'pushups', category: 'side' })
      xps.push((await complete(id)).xp)
    }
    expect(xps[0]).toBeGreaterThan(xps[1])
    expect(xps[1]).toBeGreaterThan(xps[2])
    expect(xps[2]).toBeGreaterThan(xps[3])
  })

  it('soft daily cap halves XP above the per-attribute limit', async () => {
    let total = 0
    for (let i = 0; i < 4; i++) {
      const id = await accepted({ difficulty: 'S', estMinutes: 180, evidenceRequired: 'self', attr: 'INT' })
      total += (await complete(id, { ev: 'verified', evidence: 'exam mark' })).xp
    }
    const uncapped = Math.round(180 * 2.5 * 1.25 * 0.8) * 4
    expect(total).toBeLessThan(uncapped)
    expect(total).toBe(300 + 75 + 225 * 3)
  })

  it('accepting requires prerequisites to be completed', async () => {
    const first = await makeQuest()
    const second = await makeQuest({ prerequisites: [first] })
    await fails('update_quest', [second, JSON.stringify({ action: 'accept' })], 'prerequisites_incomplete')
    await rpc('update_quest', [first, JSON.stringify({ action: 'accept' })])
    await complete(first)
    await rpc('update_quest', [second, JSON.stringify({ action: 'accept' })])
  })

  it('locks difficulty and minutes once accepted so XP cannot be inflated', async () => {
    const id = await accepted()
    await rpc('update_quest', [id, JSON.stringify({ action: 'edit', difficulty: 'S', estMinutes: 180, title: 'Renamed' })])
    const q = (await state()).quests.find((x) => x.id === id)!
    expect(q.difficulty).toBe('C')
    expect(q.est_minutes).toBe(60)
    expect(q.title).toBe('Renamed')
  })

  it('rules-generated quests are created once per day even from two devices', async () => {
    const draft = { category: 'daily', title: 'Recall', attr: 'INT', difficulty: 'D', estMinutes: 30, source: 'rules', repeatKey: 'recall:FIT3155' }
    const a = await rpc<string[]>('create_quests', [JSON.stringify([draft])])
    const b = await rpc<string[]>('create_quests', [JSON.stringify([draft])])
    expect(a).toHaveLength(1)
    expect(b).toHaveLength(0)
  })

  it('start_day expires stale daily quests but not future ones', async () => {
    const old = await makeQuest({ questDate: '2026-11-29' })
    const fut = await makeQuest({ questDate: '2026-12-03' })
    expect(await rpc<number>('start_day')).toBe(1)
    const s = await state()
    expect(s.quests.find((q) => q.id === old)!.status).toBe('expired')
    expect(s.quests.find((q) => q.id === fut)!.status).toBe('offered')
  })
})

describe('isolation between users', () => {
  it('another user cannot read or complete my quests', async () => {
    const id = await accepted()
    await signIn(db, B)
    await fails('complete_quest', [id, 'completed', null, 'self', '', 'na', '', key()], 'quest_not_found')
    await fails('update_quest', [id, JSON.stringify({ action: 'reject' })], 'quest_not_found')
    const s = await state()
    expect(s.quests).toHaveLength(0)
    expect(s.totalXp).toBe(0)
  })
})

describe('onboarding, ranks and trials', () => {
  it('onboarding sets baseline XP once and unlocks The Awakened', async () => {
    const res = await rpc<{ unlocked: string[] }>('complete_onboarding', [JSON.stringify({ displayName: 'Player', baselines: { TEC: 3, INT: 3, FIN: 1, DIS: 2, VIT: 2, CHA: 3, INF: 3 } })])
    expect(res.unlocked).toContain('awakened')
    const s = await state()
    expect(levelFor(s.attrXp.TEC!, 100, 1.5)).toBe(5)
    expect(levelFor(s.attrXp.FIN!, 100, 1.5)).toBe(1)
    expect(s.profile.rank).toBe('E')
    await fails('complete_onboarding', [JSON.stringify({ baselines: {} })], 'already_onboarded')
  })

  it('promotion needs both the level and every trial with evidence', async () => {
    await fails('promote_rank', [], 'level_too_low')
    await db.query(`insert into public.progression_events(user_id, kind, idempotency_key, xp) values ($1, 'baseline', 'test-xp', 3000)`, ['00000000-0000-4000-8000-000000000001'])
    await fails('promote_rank', [], 'trials_incomplete')
    await fails('pass_trial', ['D', 'd_consistency', 'self', 'I did it honestly I promise'], 'trial_needs_artifact_or_verified_evidence')
    await fails('pass_trial', ['D', 'nope', 'artifact', 'some long evidence text'], 'unknown_trial')
    await rpc('pass_trial', ['D', 'd_consistency', 'artifact', 'Screenshot of 6/7 days streak in the System'])
    await fails('promote_rank', [], 'trials_incomplete')
    await rpc('pass_trial', ['D', 'd_independent_problems', 'artifact', 'github.com/me/practice with 5 solutions + notes'])
    const r = await rpc<{ rank: string }>('promote_rank')
    expect(r.rank).toBe('D')
    expect((await state()).profile.rank).toBe('D')
  })
})

describe('dossier', () => {
  it('saves, keeps other fields, and rejects oversize text', async () => {
    await rpc('update_profile', [JSON.stringify({ dossier: '## Weekly schedule\nMon to Fri 9 h' })])
    await rpc('update_profile', [JSON.stringify({ rewardBudgetMyr: 50 })])
    const s = await state()
    expect(s.profile.dossier).toBe('## Weekly schedule\nMon to Fri 9 h')
    expect(s.profile.reward_budget_myr).toBe(50)
    await fails('update_profile', [JSON.stringify({ dossier: 'x'.repeat(16001) })], 'check')
  })
})

describe('rewards respect budget and merit', () => {
  it('blocks redemption beyond merit or the monthly budget, and is idempotent', async () => {
    await rpc('update_profile', [JSON.stringify({ rewardBudgetMyr: 100 })])
    const cheap = await rpc<string>('upsert_reward', [JSON.stringify({ name: 'Movie', meritCost: 5, costMyr: 30 })])
    const pricey = await rpc<string>('upsert_reward', [JSON.stringify({ name: 'Sneakers', meritCost: 5, costMyr: 400 })])
    await fails('redeem_reward', [cheap, key()], 'not_enough_merit')
    for (let i = 0; i < 3; i++) await complete(await accepted({ difficulty: 'B', estMinutes: 120 }))
    await fails('redeem_reward', [pricey, key()], 'over_reward_budget')
    const k = key()
    await rpc('redeem_reward', [cheap, k])
    const again = await rpc<{ duplicate: boolean }>('redeem_reward', [cheap, k])
    expect(again.duplicate).toBe(true)
    const s = await state()
    expect(s.monthSpentMyr).toBe(30)
  })
})

describe('skills', () => {
  it('enforces prerequisites and evidence for mastery', async () => {
    await fails('set_skill_status', ['eng.ds', 'in_progress', null, ''], 'skill_prerequisites_incomplete')
    await rpc('set_skill_status', ['eng.python', 'in_progress', null, ''])
    await fails('set_skill_status', ['eng.python', 'completed', null, ''], 'evidence_missing')
    await fails('set_skill_status', ['eng.python', 'mastered', 'self', 'I watched lots of tutorials'], 'mastery_needs_artifact_or_verified_evidence')
    await rpc('set_skill_status', ['eng.python', 'completed', 'artifact', 'github.com/me/scripts'])
    await rpc('set_skill_status', ['eng.ds', 'in_progress', null, ''])
  })
})

describe('units and assessments', () => {
  it('rejects weights over 100 and invalid codes', async () => {
    const u = await rpc<string>('upsert_unit', [JSON.stringify({ code: 'FIT3155', status: 'enrolled' })])
    await rpc('upsert_assessment', [JSON.stringify({ unitId: u, name: 'A1', weight: 60 })])
    await fails('upsert_assessment', [JSON.stringify({ unitId: u, name: 'Exam', weight: 50 })], 'weights_exceed_100')
    await expect(rpc('upsert_unit', [JSON.stringify({ code: 'fit31' })])).rejects.toThrow()
  })
})
