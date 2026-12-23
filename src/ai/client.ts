import { z } from 'zod'
import { SYSTEM_PROMPT, userMessage } from '../../server/prompt'
import { briefSchema, debriefSchema, type Brief, type Debrief } from '../../server/schema'
import type { Backend } from '../data/backend'
import type { Profile } from '../domain/types'

export type AiAction = 'brief' | 'debrief'

export interface AiConfig {
  provider: 'server' | 'local'
  url: string
  model: string
}

export const DEFAULT_LOCAL_MODEL = 'gemma4:26b-a4b-it-qat'
export const LOCAL_CONTEXT_TOKENS = 16384

export function aiConfig(profile: Profile): AiConfig {
  const c = profile.context.ai
  return { provider: c?.provider ?? 'server', url: (c?.url ?? '').replace(/\/+$/, ''), model: c?.model || DEFAULT_LOCAL_MODEL }
}

export type AiStatus =
  | { kind: 'server'; provider: 'anthropic' | 'local' | 'none'; model: string | null }
  | { kind: 'local'; reachable: boolean; hasModel: boolean; model: string; error?: string }

export async function aiStatus(cfg: AiConfig): Promise<AiStatus | null> {
  if (cfg.provider === 'local') {
    if (!cfg.url) return { kind: 'local', reachable: false, hasModel: false, model: cfg.model, error: 'No address set in Settings.' }
    try {
      const r = await fetch(`${cfg.url}/api/tags`, { signal: AbortSignal.timeout(6000) })
      if (!r.ok) return { kind: 'local', reachable: false, hasModel: false, model: cfg.model, error: `HTTP ${r.status}` }
      const body = (await r.json()) as { models?: { name: string }[] }
      const names = (body.models ?? []).map((m) => m.name)
      const hasModel = names.some((n) => n === cfg.model || n === `${cfg.model}:latest`)
      return { kind: 'local', reachable: true, hasModel, model: cfg.model, error: hasModel ? undefined : `Model ${cfg.model} is not downloaded on that machine.` }
    } catch {
      return { kind: 'local', reachable: false, hasModel: false, model: cfg.model, error: 'Cannot reach your machine. Is it on, is Ollama running, and is this device connected to Tailscale?' }
    }
  }
  try {
    const r = await fetch('/api/admin')
    if (!r.ok) return null
    const body = (await r.json()) as { provider: 'anthropic' | 'local' | 'none'; model: string | null }
    return { kind: 'server', ...body }
  } catch {
    return null
  }
}

async function runLocal<T extends z.ZodType>(cfg: AiConfig, schema: T, user: string): Promise<z.infer<T>> {
  let r: Response
  try {
    r = await fetch(`${cfg.url}/api/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model: cfg.model,
        stream: false,
        format: z.toJSONSchema(schema),
        think: false,
        keep_alive: '30m',
        options: { temperature: 0.3, num_ctx: LOCAL_CONTEXT_TOKENS },
        messages: [{ role: 'system', content: SYSTEM_PROMPT }, { role: 'user', content: `${user}\n\nRespond only with JSON matching this schema:\n${JSON.stringify(z.toJSONSchema(schema))}` }],
      }),
      signal: AbortSignal.timeout(240000),
    })
  } catch {
    throw new Error('Could not reach your machine. Check it is on, Ollama is running, and this device is on Tailscale.')
  }
  if (!r.ok) throw new Error(`Your machine answered with HTTP ${r.status}.`)
  const body = (await r.json()) as { message?: { content?: string }; done_reason?: string }
  if (body.done_reason === 'length') throw new Error('The model ran out of room before finishing its answer. Try again.')
  let parsed: unknown
  try { parsed = JSON.parse(body.message?.content ?? '') } catch { throw new Error('The model did not return valid JSON. Try again.') }
  const out = schema.safeParse(parsed)
  if (!out.success) throw new Error('The model’s answer did not pass validation, so it was discarded. Try again.')
  return out.data
}

async function runServer<T>(backend: Backend, action: AiAction, snapshot: unknown): Promise<T> {
  const token = await backend.accessToken()
  const r = await fetch('/api/admin', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ action, snapshot }),
  })
  const body = (await r.json().catch(() => ({ error: `HTTP ${r.status}` }))) as { error?: string; result?: T }
  if (!r.ok || !body.result) throw new Error(body.error ?? `HTTP ${r.status}`)
  return body.result
}

export function runAi(action: 'brief', cfg: AiConfig, backend: Backend, snapshot: unknown): Promise<Brief>
export function runAi(action: 'debrief', cfg: AiConfig, backend: Backend, snapshot: unknown): Promise<Debrief>
export function runAi(action: AiAction, cfg: AiConfig, backend: Backend, snapshot: unknown): Promise<Brief | Debrief> {
  if (cfg.provider === 'server') return runServer(backend, action, snapshot)
  const json = JSON.stringify(snapshot)
  if (json.length > 60000) return Promise.reject(new Error('Snapshot too large.'))
  return action === 'brief' ? runLocal(cfg, briefSchema, userMessage(action, json)) : runLocal(cfg, debriefSchema, userMessage(action, json))
}
