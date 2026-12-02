import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Backend, Args } from './backend'
import { friendly } from './backend'
import type { Attr, Rank, SystemState } from '../domain/types'
import { levelFor } from '../domain/xp'
import { ATTRS } from '../domain/types'

export type Spectacle =
  | { kind: 'complete'; title: string; xp: number; attrXp: Partial<Record<Attr, number>>; merit: number; outcome: 'completed' | 'partial' }
  | { kind: 'failed'; title: string }
  | { kind: 'level'; level: number }
  | { kind: 'attr'; attr: Attr; level: number }
  | { kind: 'rank'; rank: Rank }
  | { kind: 'achievement'; key: string; title: string; hidden: boolean }
  | { kind: 'acquired'; count: number }

interface Ctx {
  backend: Backend
  state: SystemState | null
  error: string | null
  busy: boolean
  refresh: () => Promise<SystemState | null>
  act: <T>(fn: string, args?: Args, opts?: { quiet?: boolean }) => Promise<T | undefined>
  toast: (msg: string, tone?: 'info' | 'error') => void
  toasts: { id: number; msg: string; tone: 'info' | 'error' }[]
  spectacles: Spectacle[]
  pushSpectacle: (...s: Spectacle[]) => void
  leadSpectacle: (s: Spectacle) => void
  shiftSpectacle: () => void
}

const SystemCtx = createContext<Ctx | null>(null)

export function useSystem() {
  const c = useContext(SystemCtx)
  if (!c) throw new Error('useSystem outside provider')
  return c
}

export function useLoaded() {
  const c = useSystem()
  return { ...c, state: c.state! }
}

function levels(s: SystemState) {
  const g = s.profile.rules.globalCurve
  const a = s.profile.rules.attrCurve
  return {
    global: levelFor(s.totalXp, g.base, g.exp),
    attrs: Object.fromEntries(ATTRS.map((k) => [k, levelFor(s.attrXp[k] ?? 0, a.base, a.exp)])) as Record<Attr, number>,
    rank: s.profile.rank,
    achievements: new Set(s.achievements.map((x) => x.key)),
    onboarded: Boolean(s.profile.onboarded_at),
  }
}

export function SystemProvider({ backend, children }: { backend: Backend; children: ReactNode }) {
  const [state, setState] = useState<SystemState | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [toasts, setToasts] = useState<Ctx['toasts']>([])
  const [spectacles, setSpectacles] = useState<Spectacle[]>([])
  const prev = useRef<ReturnType<typeof levels> | null>(null)
  const started = useRef(false)

  const pushSpectacle = useCallback((...s: Spectacle[]) => setSpectacles((x) => [...x, ...s]), [])
  const leadSpectacle = useCallback((s: Spectacle) => setSpectacles((x) => [s, ...x]), [])
  const shiftSpectacle = useCallback(() => setSpectacles((x) => x.slice(1)), [])

  const toast = useCallback((msg: string, tone: 'info' | 'error' = 'info') => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t, { id, msg, tone }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === 'error' ? 6000 : 3500)
  }, [])

  const refresh = useCallback(async () => {
    try {
      const s = await backend.call<SystemState>('get_state')
      const now = levels(s)
      const was = prev.current
      if (was && was.onboarded) {
        const out: Spectacle[] = []
        for (const k of ATTRS) if (now.attrs[k] > was.attrs[k]) out.push({ kind: 'attr', attr: k, level: now.attrs[k] })
        if (now.global > was.global) out.push({ kind: 'level', level: now.global })
        if (now.rank !== was.rank) out.push({ kind: 'rank', rank: now.rank })
        for (const a of s.achievements) {
          if (!was.achievements.has(a.key)) {
            const d = s.achievementDefs.find((x) => x.key === a.key)
            if (d) out.push({ kind: 'achievement', key: d.key, title: d.title, hidden: d.hidden })
          }
        }
        if (out.length) pushSpectacle(...out)
      }
      prev.current = now
      setState(s)
      setError(null)
      return s
    } catch (e) {
      setError(friendly(e))
      return null
    }
  }, [backend, pushSpectacle])

  const act = useCallback(async <T,>(fn: string, args: Args = {}, opts: { quiet?: boolean } = {}) => {
    setBusy(true)
    try {
      const r = await backend.call<T>(fn, args)
      await refresh()
      return r
    } catch (e) {
      if (!opts.quiet) toast(friendly(e), 'error')
      throw e
    } finally {
      setBusy(false)
    }
  }, [backend, refresh, toast])

  useEffect(() => {
    if (started.current) return
    started.current = true
    backend.call('start_day').catch(() => undefined).finally(() => refresh())
  }, [backend, refresh])

  useEffect(() => {
    const onFocus = () => { if (!document.hidden) backend.call('start_day').catch(() => undefined).finally(() => refresh()) }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)
    const t = setInterval(() => { if (!document.hidden) refresh() }, 60000)
    return () => {
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
      clearInterval(t)
    }
  }, [backend, refresh])

  const value = useMemo<Ctx>(() => ({ backend, state, error, busy, refresh, act, toast, toasts, spectacles, pushSpectacle, leadSpectacle, shiftSpectacle }),
    [backend, state, error, busy, refresh, act, toast, toasts, spectacles, pushSpectacle, leadSpectacle, shiftSpectacle])

  return <SystemCtx.Provider value={value}>{children}</SystemCtx.Provider>
}

export function idemKey() {
  return crypto.randomUUID()
}
