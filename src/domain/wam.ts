import type { Assessment, Unit, WamBaseline } from './types'

export const WAM_SOURCE = {
  rule: 'WAM = sum(mark x credit points x weighting) / sum(credit points x weighting). Level 1 units (first digit of the unit code is 1) weigh 0.5; all other units weigh 1. Failed and repeated units are included.',
  urls: [
    'https://www.monash.edu/students/admin/assessments/results/wam',
    'https://connect.monash.edu (FAQ-9138)',
    'Monash Grading Schema Procedure (PDF)',
  ],
  verifiedOn: '2026-12-01',
}

export function unitWeighting(code: string) {
  const level = Number(code.charAt(3))
  return level === 1 ? 0.5 : 1
}

export function round3(x: number) {
  return Math.round(x * 1000 + Number.EPSILON) / 1000
}

export interface UnitStanding {
  graded: number
  earned: number
  remainingWeight: number
  enteredWeight: number
  soFar: number | null
  neededForTarget: number | null
  projected: number | null
}

export function unitStanding(unit: Unit, assessments: Assessment[], target = unit.target_mark ?? 70): UnitStanding {
  const own = assessments.filter((a) => a.unit_id === unit.id)
  const enteredWeight = own.reduce((s, a) => s + a.weight, 0)
  const graded = own.filter((a) => a.score !== null).reduce((s, a) => s + a.weight, 0)
  const earned = own.filter((a) => a.score !== null).reduce((s, a) => s + (a.score! / a.max_score) * a.weight, 0)
  const remainingWeight = Math.max(0, 100 - graded)
  const soFar = graded > 0 ? (earned / graded) * 100 : null
  const neededForTarget = remainingWeight > 0 ? ((target - earned) / remainingWeight) * 100 : null
  const projected = unit.final_mark ?? (soFar === null ? null : earned + (remainingWeight * soFar) / 100)
  return { graded, earned, remainingWeight, enteredWeight, soFar, neededForTarget, projected }
}

export interface WamForecast {
  current: number | null
  knownWeighted: number
  remainingWeighted: number
  projected: number | null
  neededAverage: number | null
  maxAchievable: number | null
  minAchievable: number | null
}

export function wamForecast(baseline: WamBaseline | null, units: Unit[], assessments: Assessment[], target = 70): WamForecast {
  let sum = baseline ? baseline.wam * baseline.weightedCredits : 0
  let known = baseline ? baseline.weightedCredits : 0
  for (const u of units) {
    if (u.status === 'completed' && u.final_mark !== null) {
      const w = u.credit_points * unitWeighting(u.code)
      sum += u.final_mark * w
      known += w
    }
  }
  const remaining = units.filter((u) => !(u.status === 'completed' && u.final_mark !== null))
  const remainingWeighted = remaining.reduce((s, u) => s + u.credit_points * unitWeighting(u.code), 0)
  let projSum = sum
  let projW = known
  for (const u of remaining) {
    const p = unitStanding(u, assessments).projected
    if (p !== null) {
      const w = u.credit_points * unitWeighting(u.code)
      projSum += p * w
      projW += w
    }
  }
  const total = known + remainingWeighted
  return {
    current: known > 0 ? round3(sum / known) : null,
    knownWeighted: known,
    remainingWeighted,
    projected: projW > 0 ? round3(projSum / projW) : null,
    neededAverage: remainingWeighted > 0 ? round3((target * total - sum) / remainingWeighted) : null,
    maxAchievable: total > 0 ? round3((sum + 100 * remainingWeighted) / total) : null,
    minAchievable: total > 0 ? round3(sum / total) : null,
  }
}
