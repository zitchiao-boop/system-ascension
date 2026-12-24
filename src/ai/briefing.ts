import { useEffect, useMemo, useState } from 'react'
import type { Brief } from '../../server/schema'
import { useLoaded } from '../data/store'
import { buildSnapshot } from '../domain/snapshot'
import { aiConfig, aiStatus, runAi, type AiStatus } from './client'

export type SavedBrief = { at: string; day?: string; brief: Brief }

const BRIEF_KEY = 'system.lastBrief'
const listeners = new Set<() => void>()
let current: SavedBrief | null = read()
let pending: Promise<SavedBrief> | null = null
let lastError: string | null = null

function read(): SavedBrief | null {
  try {
    const v = localStorage.getItem(BRIEF_KEY)
    return v ? (JSON.parse(v) as SavedBrief) : null
  } catch {
    return null
  }
}

function write(s: SavedBrief) {
  current = s
  try { localStorage.setItem(BRIEF_KEY, JSON.stringify(s)) } catch { return }
}

function emit() {
  for (const l of listeners) l()
}

export function useBriefing() {
  const { state, backend } = useLoaded()
  const cfg = useMemo(() => aiConfig(state.profile), [state.profile])
  const [status, setStatus] = useState<AiStatus | null>(null)
  const [, setTick] = useState(0)

  useEffect(() => {
    const l = () => setTick((n) => n + 1)
    listeners.add(l)
    return () => { listeners.delete(l) }
  }, [])

  useEffect(() => {
    let live = true
    setStatus(null)
    aiStatus(cfg).then((s) => { if (live) setStatus(s) })
    return () => { live = false }
  }, [cfg])

  const ready = !!status && (status.kind === 'local' ? status.reachable && status.hasModel : status.provider !== 'none')
  const consent = state.profile.ai_consent

  const run = async () => {
    lastError = null
    if (!consent) { lastError = 'AI consent is off. Turn it on in System Administrator first.'; emit(); return }
    if (pending) return
    const p = runAi('brief', cfg, backend, buildSnapshot(state)).then((brief) => {
      const s = { at: new Date().toISOString(), day: state.today, brief }
      write(s)
      return s
    })
    pending = p
    emit()
    try { await p } catch (e) { lastError = e instanceof Error ? e.message : String(e) } finally { pending = null; emit() }
  }

  const clearProposals = () => {
    if (!current) return
    write({ ...current, brief: { ...current.brief, proposals: [] } })
    emit()
  }

  const saved = current
  return {
    cfg,
    status,
    ready,
    consent,
    saved,
    todays: saved && saved.day === state.today ? saved : null,
    loading: pending !== null,
    error: lastError,
    run,
    clearProposals,
  }
}
