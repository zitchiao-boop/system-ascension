import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { envFrom, handleAdmin } from './admin.ts'

let server: Server
let base = ''
let reply: unknown = null
let lastBody: { format?: unknown; messages?: { role: string; content: string }[] } = {}

const good = {
  summary: 'Academic work is behind; independent coding has not started.',
  bottleneck: 'FIT3155 exam preparation',
  notices: [{ kind: 'SYSTEM NOTICE', text: 'Exam preparation is the bottleneck.', action: 'Do two revision blocks.' }],
  proposals: [{
    category: 'main', title: 'Past paper under time', narrative: '', objective: 'Do one past paper in 90 minutes.', attr: 'INT', secondaryAttr: null,
    difficulty: 'B', estMinutes: 90, mandatory: true, criteria: ['Timed', 'Marked'], evidenceRequired: 'self', contributesTo: 'Campaign I', reason: 'Exam in 3 days.',
  }],
  unverified: [],
}

beforeAll(async () => {
  server = createServer((req, res) => {
    let b = ''
    req.on('data', (c) => (b += c))
    req.on('end', () => {
      lastBody = JSON.parse(b)
      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify({ message: { content: JSON.stringify(reply) } }))
    })
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterAll(() => server.close())

const post = (body: unknown, env = envFrom({ LOCAL_AI_BASE_URL: base, LOCAL_AI_MODEL: 'test', SYSTEM_DEV_LOCAL: '1' })) =>
  handleAdmin(new Request('http://x/api/admin', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }), env)

describe('AI administrator endpoint', () => {
  it('reports provider status without secrets', async () => {
    const r = await handleAdmin(new Request('http://x/api/admin'), envFrom({ ANTHROPIC_API_KEY: 'sk-secret' }))
    const body = await r.json()
    expect(body).toEqual({ provider: 'anthropic', model: 'claude-opus-5-5' })
    expect(JSON.stringify(body)).not.toContain('sk-secret')
  })

  it('returns schema-validated proposals from a local model', async () => {
    reply = good
    const r = await post({ action: 'brief', snapshot: { today: '2026-12-01' } })
    expect(r.status).toBe(200)
    const body = (await r.json()) as { result: { proposals: { title: string }[] } }
    expect(body.result.proposals[0].title).toBe('Past paper under time')
    expect(lastBody.format).toBeTruthy()
    expect(lastBody.messages?.[1].content).toContain('<snapshot>')
  })

  it('rejects model output that breaks the schema', async () => {
    reply = { ...good, proposals: [{ ...good.proposals[0], estMinutes: 5000 }] }
    const r = await post({ action: 'brief', snapshot: {} })
    expect(r.status).toBe(502)
  })

  it('refuses unauthenticated calls when not in local dev', async () => {
    const r = await post({ action: 'brief', snapshot: {} }, envFrom({ LOCAL_AI_BASE_URL: base, LOCAL_AI_MODEL: 'test' }))
    expect(r.status).toBe(503)
  })

  it('requires a bearer token when Supabase is configured', async () => {
    const r = await post({ action: 'brief', snapshot: {} }, envFrom({ LOCAL_AI_BASE_URL: base, LOCAL_AI_MODEL: 'test', VITE_SUPABASE_URL: 'http://127.0.0.1:1', VITE_SUPABASE_ANON_KEY: 'anon' }))
    expect(r.status).toBe(401)
  })

  it('rejects malformed requests and oversized snapshots', async () => {
    expect((await post({ action: 'hack', snapshot: {} })).status).toBe(400)
    expect((await post({ action: 'brief', snapshot: { big: 'x'.repeat(70000) } })).status).toBe(413)
  })
})
