import { envFrom, handleAdmin } from '../server/admin.ts'

const env = envFrom({ ...process.env, SYSTEM_DEV_LOCAL: '0' })

export function GET(request: Request) {
  return handleAdmin(request, env)
}

export function POST(request: Request) {
  return handleAdmin(request, env)
}
