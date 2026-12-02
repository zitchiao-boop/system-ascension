import { z } from 'zod'

const attr = z.enum(['INT', 'TEC', 'FIN', 'DIS', 'VIT', 'CHA', 'INF'])

export const proposalSchema = z.object({
  category: z.enum(['main', 'daily', 'weekly', 'side', 'emergency', 'recovery']),
  title: z.string().min(3).max(120),
  narrative: z.string().max(300),
  objective: z.string().min(5).max(400),
  attr,
  secondaryAttr: attr.nullable(),
  difficulty: z.enum(['E', 'D', 'C', 'B', 'A', 'S']),
  estMinutes: z.number().int().min(5).max(240),
  mandatory: z.boolean(),
  criteria: z.array(z.string().min(3).max(160)).min(1).max(4),
  evidenceRequired: z.enum(['self', 'artifact', 'verified']),
  contributesTo: z.string().max(160),
  reason: z.string().min(5).max(300),
})

export const noticeSchema = z.object({
  kind: z.enum(['SYSTEM NOTICE', 'WEAKNESS DETECTED', 'OPPORTUNITY DETECTED', 'RECOVERY']),
  text: z.string().min(5).max(400),
  action: z.string().min(3).max(300),
})

export const briefSchema = z.object({
  summary: z.string().min(10).max(800),
  bottleneck: z.string().min(5).max(300),
  notices: z.array(noticeSchema).max(4),
  proposals: z.array(proposalSchema).max(5),
  unverified: z.array(z.string().max(200)).max(5),
})

export const debriefSchema = z.object({
  summary: z.string().min(10).max(600),
  causes: z.array(z.string().max(200)).min(1).max(4),
  weaknesses: z.array(z.string().max(200)).max(3),
  proposals: z.array(proposalSchema).max(2),
})

export type Brief = z.infer<typeof briefSchema>
export type Debrief = z.infer<typeof debriefSchema>
export type Proposal = z.infer<typeof proposalSchema>

export const requestSchema = z.object({
  action: z.enum(['brief', 'debrief']),
  snapshot: z.record(z.string(), z.unknown()),
})
