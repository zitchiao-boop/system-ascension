import type { Attr, PlayerContext } from '../domain/types'

export interface OnboardingProfile {
  context: PlayerContext
  suggested: Record<Attr, { score: number; why: string }>
  units: { code: string; status: 'planned' | 'enrolled'; semester: string }[]
  wam: number | null
  weightedCredits: number | null
}
