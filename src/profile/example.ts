import type { OnboardingProfile } from './types'

export const exampleProfile: OnboardingProfile = {
  context: {
    targetWam: 70,
    aspirations: '',
    constraints: '',
  },
  suggested: {
    INT: { score: 1, why: 'Academic performance, reasoning, knowledge, problem-solving.' },
    TEC: { score: 1, why: 'Count only what you can do without AI help.' },
    FIN: { score: 1, why: 'Savings, income, financial literacy.' },
    DIS: { score: 1, why: 'Consistency is proven by streaks inside the System.' },
    VIT: { score: 1, why: 'Training, sleep and nutrition as they are today.' },
    CHA: { score: 1, why: 'Communication, confidence, leadership.' },
    INF: { score: 1, why: 'Network, portfolio, reputation, mentoring.' },
  },
  units: [],
  wam: null,
  weightedCredits: null,
}
