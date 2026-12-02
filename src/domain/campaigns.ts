import type { Attr } from './types'

export interface Campaign {
  id: string
  numeral: string
  title: string
  objective: string
  boss: string
  attrs: Attr[]
  tree: string | null
  module: 'built' | 'partial' | 'planned'
  moduleNote: string
}

export const CAMPAIGNS: Campaign[] = [
  {
    id: 'final-semester', numeral: 'I', title: 'The Final Semester',
    objective: 'Complete the Monash Computer Science degree with a final WAM of at least 70.',
    boss: 'Undergraduate degree completion', attrs: ['INT', 'DIS'], tree: 'academic', module: 'built',
    moduleNote: 'Units, assessments, weighted forecasting and the verified Monash WAM calculator are live.',
  },
  {
    id: 'engineer', numeral: 'II', title: "The Engineer's Awakening",
    objective: 'Develop genuine independent software engineering competency.',
    boss: 'Independently design, build, test, deploy and explain a production-quality application', attrs: ['TEC'], tree: 'engineer', module: 'partial',
    moduleNote: 'Skill tree and evidence-gated mastery are live. Timed practical exams arrive with Boss Battles.',
  },
  {
    id: 'security', numeral: 'III', title: 'The Security Ascension',
    objective: 'Become employable as a cybersecurity engineer. Offensive practice only in authorised labs, CTFs and permitted systems.',
    boss: 'A substantial documented security project plus interview readiness', attrs: ['TEC'], tree: 'security', module: 'partial',
    moduleNote: 'Skill tree is live.',
  },
  {
    id: 'big-tech', numeral: 'IV', title: 'The Gateway to Big Tech',
    objective: 'Secure a competitive graduate engineering position.',
    boss: 'Obtain and accept a suitable graduate engineering offer', attrs: ['INF', 'CHA', 'TEC'], tree: null, module: 'planned',
    moduleNote: 'Application tracker and employer database are next on the roadmap. Use side quests until then.',
  },
  {
    id: 'scholar', numeral: 'V', title: "The Scholar's Path",
    objective: 'Secure a suitable postgraduate offer before undergraduate completion.',
    boss: 'Secure an appropriate postgraduate offer', attrs: ['INT', 'INF'], tree: null, module: 'planned',
    moduleNote: 'University database with source URL, verification date and status per requirement is on the roadmap.',
  },
  {
    id: 'wealth', numeral: 'VI', title: 'The Wealth Ascension',
    objective: 'Build sustainable financial independence. Projections always state assumptions; returns are never guaranteed.',
    boss: 'Become financially capable of acquiring and maintaining a Lamborghini Aventador responsibly', attrs: ['FIN'], tree: 'wealth', module: 'partial',
    moduleNote: 'Skill tree is live. The Financial Vault (income, expenses, net worth) is on the roadmap.',
  },
  {
    id: 'physical', numeral: 'VII', title: 'The Physical Awakening',
    objective: 'Develop a stronger, healthier, more capable body. Rest days are part of training.',
    boss: 'Sustained strength, health and body composition goals you set', attrs: ['VIT'], tree: 'physical', module: 'partial',
    moduleNote: 'Skill tree and check-in sleep and energy tracking are live. Workout and nutrition logs are on the roadmap.',
  },
  {
    id: 'social', numeral: 'VIII', title: 'The Social Architect',
    objective: 'Develop communication, leadership, influence and meaningful relationships.',
    boss: 'Lead, speak and connect with real-world results', attrs: ['CHA', 'INF'], tree: 'social', module: 'partial',
    moduleNote: 'Skill tree is live.',
  },
]

export const TREE_LABEL: Record<string, string> = {
  engineer: "Engineer's Awakening",
  security: 'Security Ascension',
  wealth: 'Wealth Ascension',
  physical: 'Physical Awakening',
  social: 'Social Architect',
  academic: 'Academic Foundations',
}
