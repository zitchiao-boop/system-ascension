import { PGlite } from '@electric-sql/pglite'
import { beforeEach, describe, expect, it } from 'vitest'
import { migrate, signIn } from '../db/local'
import { analyse } from './analysis'
import { planDay } from './planner'
import type { SystemState } from './types'

let db: PGlite

async function rpc<T = unknown>(fn: string, args: unknown[] = []): Promise<T> {
  const params = args.map((_, i) => `$${i + 1}`).join(', ')
  return (await db.query<{ r: T }>(`select public.${fn}(${params}) as r`, args)).rows[0].r
}

const state = () => rpc<SystemState>('get_state')

beforeEach(async () => {
  db = new PGlite()
  await migrate(db)
  await signIn(db)
  await db.query(`select set_config('system.now', '2026-12-01T02:00:00Z', false)`)
  await rpc('complete_onboarding', [JSON.stringify({ displayName: 'P', baselines: {} })])
})

describe('daily planner', () => {
  it('refuses to plan without a check-in', async () => {
    const p = planDay(await state())
    expect(p.proposals).toHaveLength(0)
    expect(p.notes[0]).toMatch(/Check in/)
  })

  it('fits optional missions inside capacity and keeps mandatory ones', async () => {
    await rpc('save_checkin', ['2026-12-01', 60, 3, 7, ''])
    const p = planDay(await state())
    expect(p.capacity).toBe(51)
    const optional = p.proposals.filter((q) => !q.mandatory).reduce((s, q) => s + q.estMinutes, 0)
    const mandatory = p.proposals.filter((q) => q.mandatory).reduce((s, q) => s + q.estMinutes, 0)
    expect(optional + mandatory).toBeLessThanOrEqual(p.capacity + mandatory)
    expect(p.proposals.some((q) => q.repeatKey === 'dis:shutdown')).toBe(true)
  })

  it('never exceeds the daily quest limit', async () => {
    await rpc('save_checkin', ['2026-12-01', 900, 5, 8, ''])
    const p = planDay(await state())
    expect(p.proposals.length).toBeLessThanOrEqual(6)
  })

  it('reduces intensity on low energy', async () => {
    await rpc('save_checkin', ['2026-12-01', 300, 1, 4, ''])
    const p = planDay(await state())
    expect(p.proposals.some((q) => q.repeatKey === 'vit:recovery')).toBe(true)
    expect(p.proposals.some((q) => q.repeatKey === 'vit:training')).toBe(false)
  })

  it('turns a near assessment into an urgent mandatory mission and a notice', async () => {
    const u = await rpc<string>('upsert_unit', [JSON.stringify({ code: 'FIT3155', status: 'enrolled' })])
    await rpc('upsert_assessment', [JSON.stringify({ unitId: u, name: 'Final exam', weight: 60, due: '2026-12-03' })])
    await rpc('save_checkin', ['2026-12-01', 240, 4, 7, ''])
    const s = await state()
    const p = planDay(s)
    const prep = p.proposals.find((q) => q.title.includes('Final exam'))!
    expect(prep.mandatory).toBe(true)
    expect(prep.category).toBe('emergency')
    expect(analyse(s).some((n) => n.kind === 'EMERGENCY')).toBe(true)
  })

  it('does not re-propose missions already created today', async () => {
    await rpc('save_checkin', ['2026-12-01', 240, 4, 7, ''])
    const first = planDay(await state())
    await rpc('create_quests', [JSON.stringify(first.proposals)])
    const second = planDay(await state())
    const keys = new Set(first.proposals.map((q) => q.repeatKey))
    expect(second.proposals.filter((q) => keys.has(q.repeatKey))).toHaveLength(0)
  })
})
