import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { pgliteBackend, supabaseBackend, type Backend } from './backend'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const cloudConfigured = Boolean(url && anon)

let client: SupabaseClient | null = null
export function supabase() {
  if (!cloudConfigured) throw new Error('Supabase is not configured')
  client ??= createClient(url!, anon!, { auth: { persistSession: true, autoRefreshToken: true } })
  return client
}

export function cloudBackend(): Backend {
  return supabaseBackend(supabase())
}

export async function localBackend(): Promise<Backend> {
  const [{ PGlite }, { migrate, signIn }] = await Promise.all([import('@electric-sql/pglite'), import('../db/local')])
  const db = new PGlite('idb://system-local-preview')
  await migrate(db)
  await signIn(db)
  return pgliteBackend(db)
}

export async function wipeLocal() {
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase('/pglite/system-local-preview')
    req.onsuccess = req.onerror = req.onblocked = () => resolve()
  })
}
