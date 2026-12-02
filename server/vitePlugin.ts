import type { IncomingMessage, ServerResponse } from 'node:http'
import { loadEnv, type Plugin } from 'vite'
import { envFrom, handleAdmin } from './admin.ts'

async function toRequest(req: IncomingMessage) {
  const chunks: Buffer[] = []
  for await (const c of req) chunks.push(c as Buffer)
  const body = chunks.length ? Buffer.concat(chunks) : undefined
  const headers = new Headers()
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v)
  return new Request(`http://localhost${req.url}`, { method: req.method, headers, body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body })
}

export function adminApi(): Plugin {
  return {
    name: 'system-admin-api',
    configureServer(server) {
      const env = envFrom({ ...loadEnv(server.config.mode, process.cwd(), ''), SYSTEM_DEV_LOCAL: '1' })
      server.middlewares.use('/api/admin', async (req: IncomingMessage, res: ServerResponse) => {
        const remote = req.socket.remoteAddress ?? ''
        const local = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1'
        const response = await handleAdmin(await toRequest(req), { ...env, allowUnauthenticatedLocal: local })
        res.statusCode = response.status
        response.headers.forEach((v, k) => res.setHeader(k, v))
        res.end(Buffer.from(await response.arrayBuffer()))
      })
    },
  }
}
