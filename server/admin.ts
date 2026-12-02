import Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { briefSchema, debriefSchema, requestSchema } from './schema.ts'

export interface AdminEnv {
  provider: 'anthropic' | 'local' | 'none'
  anthropicKey?: string
  anthropicModel: string
  localBaseUrl?: string
  localModel?: string
  supabaseUrl?: string
  supabaseAnon?: string
  allowUnauthenticatedLocal: boolean
}

export function envFrom(e: Record<string, string | undefined>): AdminEnv {
  const provider = (e.SYSTEM_AI_PROVIDER as AdminEnv['provider']) ?? (e.ANTHROPIC_API_KEY ? 'anthropic' : e.LOCAL_AI_BASE_URL ? 'local' : 'none')
  return {
    provider,
    anthropicKey: e.ANTHROPIC_API_KEY,
    anthropicModel: e.ANTHROPIC_MODEL || 'claude-opus-5-5',
    localBaseUrl: e.LOCAL_AI_BASE_URL,
    localModel: e.LOCAL_AI_MODEL,
    supabaseUrl: e.VITE_SUPABASE_URL || e.SUPABASE_URL,
    supabaseAnon: e.VITE_SUPABASE_ANON_KEY || e.SUPABASE_ANON_KEY,
    allowUnauthenticatedLocal: e.SYSTEM_DEV_LOCAL === '1',
  }
}

const SYSTEM_PROMPT = `You are the System Administrator of a personal progression system modelled on the "System" in progression fiction, used by one real person.
Your job: analyse their real records and propose a small number of concrete, realistic missions that move their real life forward.

Rules you must follow:
- Be honest and specific about weaknesses. No empty praise, no hype.
- Only use facts present in the snapshot. You have not browsed the web. If a recommendation depends on an external fact (deadlines, admission requirements, salaries, returns), list it in "unverified" instead of stating it as fact.
- Proposals must fit the remaining capacity in minutes given in the snapshot, and you propose at most 5. Prefer fewer, higher-leverage missions.
- Distinguish AI-assisted work from independent ability. Technical missions that build independent skill should require evidence and forbid AI-generated code.
- Recovery and rest are legitimate. Never propose punishment, deprivation, unsafe exercise, extreme diets, or spending beyond the stated budget.
- Offensive security practice only in authorised labs, CTFs or the player's own systems.
- You never award XP. Proposals are suggestions the player accepts or rejects.
Write in clear plain English, in the voice of a calm, precise system interface.`

export class AdminError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function authorise(req: Request, env: AdminEnv) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (env.supabaseUrl && env.supabaseAnon) {
    if (!token) throw new AdminError(401, 'Sign in required.')
    const sb = createClient(env.supabaseUrl, env.supabaseAnon, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } })
    const { data, error } = await sb.auth.getUser(token)
    if (error || !data.user) throw new AdminError(401, 'Session is invalid or expired.')
    const { data: prof, error: pe } = await sb.from('profiles').select('ai_consent').eq('user_id', data.user.id).single()
    if (pe || !prof?.ai_consent) throw new AdminError(403, 'AI consent is off. Turn it on in Settings first.')
    return
  }
  if (!env.allowUnauthenticatedLocal) throw new AdminError(503, 'Server has no Supabase configuration and local mode is not enabled.')
}

async function runAnthropic<T extends z.ZodType>(env: AdminEnv, schema: T, user: string): Promise<z.infer<T>> {
  if (!env.anthropicKey) throw new AdminError(503, 'ANTHROPIC_API_KEY is not set on the server.')
  const client = new Anthropic({ apiKey: env.anthropicKey })
  try {
    const res = await client.beta.messages.parse({
      model: env.anthropicModel,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: SYSTEM_PROMPT,
      output_config: { effort: 'medium', format: betaZodOutputFormat(schema) },
      messages: [{ role: 'user', content: user }],
    })
    if (res.stop_reason === 'refusal') throw new AdminError(422, 'The model declined this request.')
    if (!res.parsed_output) throw new AdminError(502, 'The model returned output that did not match the schema.')
    return res.parsed_output as z.infer<T>
  } catch (e) {
    if (e instanceof AdminError) throw e
    if (e instanceof Anthropic.AuthenticationError) throw new AdminError(502, 'Anthropic API key was rejected.')
    if (e instanceof Anthropic.RateLimitError) throw new AdminError(429, 'Anthropic rate limit reached. Try again shortly.')
    if (e instanceof Anthropic.APIError) throw new AdminError(502, `Anthropic API error ${e.status ?? ''}`.trim())
    throw new AdminError(502, 'Could not reach the Anthropic API.')
  }
}

async function runLocal<T extends z.ZodType>(env: AdminEnv, schema: T, user: string): Promise<z.infer<T>> {
  if (!env.localBaseUrl || !env.localModel) throw new AdminError(503, 'LOCAL_AI_BASE_URL and LOCAL_AI_MODEL must be set.')
  const jsonSchema = z.toJSONSchema(schema)
  let res: Response
  try {
    res = await fetch(`${env.localBaseUrl.replace(/\/$/, '')}/api/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model: env.localModel,
        stream: false,
        format: jsonSchema,
        options: { temperature: 0.4 },
        messages: [{ role: 'system', content: SYSTEM_PROMPT }, { role: 'user', content: user + '\n\nRespond only with JSON matching the required schema.' }],
      }),
      signal: AbortSignal.timeout(180000),
    })
  } catch {
    throw new AdminError(502, `Could not reach the local model at ${env.localBaseUrl}. Is Ollama running and reachable on the network?`)
  }
  if (!res.ok) throw new AdminError(502, `Local model returned HTTP ${res.status}.`)
  const body = (await res.json()) as { message?: { content?: string } }
  let parsed: unknown
  try { parsed = JSON.parse(body.message?.content ?? '') } catch { throw new AdminError(502, 'Local model did not return valid JSON.') }
  const out = schema.safeParse(parsed)
  if (!out.success) throw new AdminError(502, 'Local model output failed schema validation.')
  return out.data
}

export async function handleAdmin(req: Request, env: AdminEnv): Promise<Response> {
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
  try {
    if (req.method === 'GET') return json(200, { provider: env.provider, model: env.provider === 'anthropic' ? env.anthropicModel : env.provider === 'local' ? env.localModel : null })
    if (req.method !== 'POST') throw new AdminError(405, 'Method not allowed.')
    if (env.provider === 'none') throw new AdminError(503, 'No AI provider is configured on the server. The rule-based engine still works.')
    await authorise(req, env)
    const parsed = requestSchema.safeParse(await req.json().catch(() => null))
    if (!parsed.success) throw new AdminError(400, 'Malformed request.')
    const snapshot = JSON.stringify(parsed.data.snapshot)
    if (snapshot.length > 60000) throw new AdminError(413, 'Snapshot too large.')
    const schema = parsed.data.action === 'brief' ? briefSchema : debriefSchema
    const task = parsed.data.action === 'brief'
      ? 'Produce today’s briefing: identify the single biggest bottleneck, up to 4 notices, and up to 5 mission proposals that fit the remaining capacity.'
      : 'The player failed the quest in "failedQuest". Produce a post-battle analysis: likely causes, weaknesses it reveals, and at most 2 smaller recovery missions.'
    const user = `${task}\n\n<snapshot>\n${snapshot}\n</snapshot>`
    const run = env.provider === 'anthropic' ? runAnthropic : runLocal
    const result = await run(env, schema, user)
    return json(200, { provider: env.provider, result })
  } catch (e) {
    if (e instanceof AdminError) return json(e.status, { error: e.message })
    return json(500, { error: 'Unexpected server error.' })
  }
}
