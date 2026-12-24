import { PGlite } from '@electric-sql/pglite'
import { beforeEach, describe, expect, it } from 'vitest'
import { migrate, signIn } from '../db/local'
import { analyse } from './analysis'
import { dayCapacity } from './planner'
import { buildSnapshot } from './snapshot'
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

describe('day capacity', () => {
  it('is zero until the player checks in', async () => {
    const c = dayCapacity(await state())
    expect(c.checkedIn).toBe(false)
    expect(c.capacity).toBe(0)
  })

  it('scales free minutes by the energy factor', async () => {
    await rpc('save_checkin', ['2026-12-01', 60, 3, 7, ''])
    const c = dayCapacity(await state())
    expect(c.checkedIn).toBe(true)
    expect(c.capacity).toBe(51)
    expect(c.remaining).toBe(51)
  })

  it('subtracts accepted work and counts used mission slots', async () => {
    await rpc('save_checkin', ['2026-12-01', 120, 5, 8, ''])
    const ids = await rpc<string[]>('create_quests', [JSON.stringify([{ category: 'daily', title: 'Q', attr: 'INT', difficulty: 'C', estMinutes: 40, source: 'ai' }])])
    await rpc('update_quest', [ids[0], JSON.stringify({ action: 'accept' })])
    const s = await state()
    const c = dayCapacity(s)
    expect(c.committed).toBe(40)
    expect(c.remaining).toBe(c.capacity - 40)
    expect(c.slotsLeft).toBe(s.profile.rules.maxDailyQuests - 1)
  })

  it('sends capacity, slots and weekday to the AI snapshot', async () => {
    await rpc('save_checkin', ['2026-12-01', 60, 3, 7, ''])
    const snap = buildSnapshot(await state())
    expect(snap.remainingCapacityMinutes).toBe(51)
    expect(snap.missionSlotsLeft).toBe(6)
    expect(snap.weekday).toBe('Tuesday')
  })

  it('still raises an emergency notice for a near assessment', async () => {
    const u = await rpc<string>('upsert_unit', [JSON.stringify({ code: 'FIT3155', status: 'enrolled' })])
    await rpc('upsert_assessment', [JSON.stringify({ unitId: u, name: 'Final exam', weight: 60, due: '2026-12-03' })])
    expect(analyse(await state()).some((n) => n.kind === 'EMERGENCY')).toBe(true)
  })
})
