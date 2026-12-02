import { describe, expect, it } from 'vitest'
import type { Assessment, Unit } from './types'
import { unitStanding, unitWeighting, wamForecast } from './wam'

const unit = (code: string, over: Partial<Unit> = {}): Unit => ({
  id: code, code, name: '', credit_points: 6, status: 'completed', final_mark: null, target_mark: null, semester: '', note: '', ...over,
})

describe('Monash WAM', () => {
  it('weights level 1 units at half', () => {
    expect(unitWeighting('FIT1045')).toBe(0.5)
    expect(unitWeighting('FIT2004')).toBe(1)
    expect(unitWeighting('MAT1830')).toBe(0.5)
    expect(unitWeighting('FIT3155')).toBe(1)
  })

  it('computes the weighted average including failed units', () => {
    const units = [unit('FIT1045', { final_mark: 80 }), unit('FIT2004', { final_mark: 40 }), unit('FIT2004', { id: 'r', final_mark: 65 })]
    const f = wamForecast(null, units, [])
    expect(f.current).toBe((80 * 3 + 40 * 6 + 65 * 6) / 15)
  })

  it('combines a baseline with new units and solves the needed average', () => {
    const units = [unit('FIT3155', { status: 'enrolled' }), unit('FIT3183', { status: 'enrolled' })]
    const f = wamForecast({ wam: 68, weightedCredits: 120, verified: false, note: '' }, units, [], 70)
    expect(f.current).toBe(68)
    expect(f.neededAverage).toBe(90)
    expect(f.maxAchievable).toBe(70.909)
  })
})

describe('unit standing', () => {
  it('computes mark so far and what is needed on the rest', () => {
    const u = unit('FIT3155', { status: 'enrolled', target_mark: 70 })
    const a: Assessment[] = [
      { id: '1', unit_id: 'FIT3155', name: 'A1', weight: 20, score: 16, max_score: 20, due: null, hurdle: false },
      { id: '2', unit_id: 'FIT3155', name: 'A2', weight: 20, score: 12, max_score: 20, due: null, hurdle: false },
      { id: '3', unit_id: 'FIT3155', name: 'Exam', weight: 60, score: null, max_score: 100, due: null, hurdle: true },
    ]
    const s = unitStanding(u, a)
    expect(s.earned).toBe(28)
    expect(s.soFar).toBe(70)
    expect(s.neededForTarget).toBeCloseTo(70, 6)
    expect(s.projected).toBe(70)
  })
})
