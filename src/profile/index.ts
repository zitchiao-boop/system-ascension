import { exampleProfile } from './example'
import type { OnboardingProfile } from './types'

const local = import.meta.glob<{ profile: OnboardingProfile }>('./local.ts', { eager: true })

export const onboardingProfile: OnboardingProfile = Object.values(local)[0]?.profile ?? exampleProfile
export const hasLocalProfile = Object.keys(local).length > 0
