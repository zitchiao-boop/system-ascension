import { motion } from 'motion/react'
import { Cpu, Eye, ShieldCheck } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useLoaded } from '../data/store'
import { weekReport } from '../domain/analysis'
import { CAMPAIGNS } from '../domain/campaigns'
import { buildSnapshot } from '../domain/snapshot'
import type { Quest, QuestDraft } from '../domain/types'
import type { Brief, Debrief, Proposal } from '../../server/schema'
import { aiConfig, aiStatus, runAi, type AiStatus } from '../ai/client'
import { Dialog } from '../ui/Dialog'
import { Button, Chip, Empty, PageTitle, Panel, Stat, SysLabel, cx } from '../ui/kit'
import { Notices } from './Dashboard'

type SavedBrief = { at: string; brief: Brief }
const BRIEF_KEY = 'system.lastBrief'
let pendingBrief: Promise<SavedBrief> | null = null

function loadBrief(): SavedBrief | null {
  try {
    const v = localStorage.getItem(BRIEF_KEY)
    return v ? (JSON.parse(v) as SavedBrief) : null
  } catch {
    return null
  }
}

function saveBrief(s: SavedBrief) {
  try { localStorage.setItem(BRIEF_KEY, JSON.stringify(s)) } catch { return }
}

function ProposalList({ proposals, onDone }: { proposals: Proposal[]; onDone: () => void }) {
  const { state, act, busy, pushSpectacle } = useLoaded()
  const [picked, setPicked] = useState<Set<number>>(() => new Set(proposals.map((_, i) => i)))
  const accept = async () => {
    const drafts: QuestDraft[] = proposals.filter((_, i) => picked.has(i)).map((p) => ({ ...p, source: 'ai', questDate: state.today }))
    if (!drafts.length) return
    try {
      const ids = await act<string[]>('create_quests', { p_quests: drafts })
      if (ids?.length) pushSpectacle({ kind: 'acquired', count: ids.length })
      onDone()
    } catch { return }
  }
  if (!proposals.length) return <p className="text-[13px] text-smoke">No missions proposed.</p>
  return (
    <div className="space-y-2">
      {proposals.map((p, i) => (
        <label key={i} className={cx('flex cursor-pointer gap-3 rounded-[3px] border p-3', picked.has(i) ? 'border-ice/40 bg-ice-soft' : 'border-white/[0.07]')}>
          <input type="checkbox" className="mt-1 accent-[var(--color-ice)]" checked={picked.has(i)} onChange={() => setPicked((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n })} />
          <div className="min-w-0">
            <div className="text-[14px] text-ink">{p.title}</div>
            <div className="font-mono text-[11px] text-smoke">{p.attr} · {p.difficulty} · {p.estMinutes} min · evidence {p.evidenceRequired}{p.mandatory ? ' · mandatory' : ''}</div>
            <p className="mt-1 text-[12.5px] text-silver">{p.objective}</p>
            <p className="mt-1 text-[12px] text-smoke">Why: {p.reason}</p>
          </div>
        </label>
      ))}
      <div className="flex justify-end pt-1"><Button tone="primary" disabled={busy || picked.size === 0} onClick={accept}>Add {picked.size} as offered quests</Button></div>
    </div>
  )
}

export function Admin() {
  const { state, backend, act, busy } = useLoaded()
  const cfg = useMemo(() => aiConfig(state.profile), [state.profile])
  const [status, setStatus] = useState<AiStatus | null>(null)
  const [preview, setPreview] = useState<{ title: string; data: unknown } | null>(null)
  const [saved, setSaved] = useState<SavedBrief | null>(loadBrief)
  const brief = saved?.brief ?? null
  const [debrief, setDebrief] = useState<{ quest: Quest; result: Debrief } | null>(null)
  const [loading, setLoading] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const report = useMemo(() => weekReport(state), [state])
  const failed = state.quests.filter((q) => q.status === 'failed').slice(0, 5)

  useEffect(() => {
    let live = true
    setStatus(null)
    aiStatus(cfg).then((s) => { if (live) setStatus(s) })
    return () => { live = false }
  }, [cfg])

  const ready = !!status && (status.kind === 'local' ? status.reachable && status.hasModel : status.provider !== 'none')
  const guard = () => {
    setError(null)
    if (!state.profile.ai_consent) { setError('Turn on AI consent first.'); return false }
    return true
  }
  const follow = async (p: Promise<SavedBrief>) => {
    setLoading('brief')
    try { setSaved(await p) } catch (e) { setError(e instanceof Error ? e.message : String(e)) } finally { setLoading(null) }
  }
  useEffect(() => { if (pendingBrief) follow(pendingBrief) }, [])
  const runBrief = () => {
    if (!guard()) return
    const p = runAi('brief', cfg, backend, buildSnapshot(state)).then((b) => {
      const s = { at: new Date().toISOString(), brief: b }
      saveBrief(s)
      return s
    })
    pendingBrief = p
    p.finally(() => { if (pendingBrief === p) pendingBrief = null }).catch(() => undefined)
    follow(p)
  }
  const clearProposals = () => {
    if (!saved) return
    const s = { ...saved, brief: { ...saved.brief, proposals: [] } }
    saveBrief(s)
    setSaved(s)
  }
  const runDebrief = async (q: Quest) => {
    if (!guard()) return
    setLoading(q.id)
    try { setDebrief({ quest: q, result: await runAi('debrief', cfg, backend, buildSnapshot(state, q)) }) } catch (e) { setError(e instanceof Error ? e.message : String(e)) } finally { setLoading(null) }
  }
  const providerLabel = !status ? 'Checking…'
    : status.kind === 'local' ? `Your machine · ${status.model}${status.reachable ? (status.hasModel ? '' : ' · model missing') : ' · offline'}`
    : status.provider === 'anthropic' ? `Claude (${status.model})` : status.provider === 'local' ? `Server model (${status.model})` : 'Not configured'

  return (
    <div className="space-y-5">
      <PageTitle kicker="System Administrator" title="Analysis & strategy" />
      <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-5">
          <Panel label="Rule engine · always on"><Notices limit={8} /></Panel>

          <Panel label={`Weekly report · ${report.from} → ${report.to}`}>
            <div className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-4">
              <Stat label="Completed" value={report.completed.length} tone="ice" />
              <Stat label="Partial" value={report.partial.length} />
              <Stat label="Missed" value={report.failed.length + report.expired.length} tone={report.failed.length + report.expired.length > report.completed.length ? 'ember' : undefined} sub={`${report.failed.length} failed · ${report.expired.length} expired`} />
              <Stat label="XP" value={report.xp} />
              <Stat label="Hours (activity)" value={(report.activityMinutes / 60).toFixed(1)} />
              <Stat label="Evidenced outcomes" value={report.outcomeEvidence} tone="gold" />
              <Stat label="TEC solo / AI" value={`${report.independentTec} / ${report.assistedTec}`} />
              <Stat label="Top campaign" value={(() => { const top = Object.entries(report.minutesByCampaign).sort((a, b) => b[1] - a[1])[0]; return top ? CAMPAIGNS.find((c) => c.id === top[0])?.numeral ?? '–' : '–' })()} />
            </div>
            {report.failed.length + report.expired.length > 0 && (
              <div className="border-t border-white/[0.05] px-4 py-3">
                <SysLabel>Missed missions</SysLabel>
                <ul className="mt-1 space-y-0.5 text-[12.5px] text-smoke">{[...report.failed, ...report.expired].slice(0, 8).map((q) => <li key={q.id}>{q.status === 'failed' ? '✕' : '○'} {q.title}</li>)}</ul>
              </div>
            )}
          </Panel>
        </div>

        <div className="space-y-5">
          <Panel label={<span className="inline-flex items-center gap-2"><Cpu size={12} />AI administrator</span>} right={<Chip tone={ready ? 'jade' : status?.kind === 'local' ? 'ember' : 'plain'}>{providerLabel}</Chip>}>
            <div className="space-y-4 p-4">
              <div className="flex items-start gap-3 rounded-[3px] border border-white/[0.07] p-3">
                <ShieldCheck size={16} className={state.profile.ai_consent ? 'mt-0.5 text-jade' : 'mt-0.5 text-smoke'} />
                <div className="min-w-0 flex-1 text-[12.5px] text-silver">
                  {state.profile.ai_consent
                    ? <>Consent given {state.profile.ai_consent_at ? new Date(state.profile.ai_consent_at).toLocaleDateString() : ''}. Only the summary snapshot you can preview below is sent, never evidence links or notes{cfg.provider === 'local' ? '. It goes only to your own machine over your private network' : ''}.</>
                    : <>Off. Nothing is sent to any AI provider until you turn this on.</>}
                </div>
                <Button tone={state.profile.ai_consent ? 'quiet' : 'primary'} disabled={busy} onClick={() => act('set_ai_consent', { p_consent: !state.profile.ai_consent }).catch(() => undefined)}>{state.profile.ai_consent ? 'Revoke' : 'Consent'}</Button>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button tone="primary" disabled={!state.profile.ai_consent || !ready || loading !== null} onClick={runBrief}>{loading === 'brief' ? 'Analysing…' : 'Request briefing'}</Button>
                <Button tone="quiet" onClick={() => setPreview({ title: 'Data that would be sent', data: buildSnapshot(state) })}><Eye size={13} />Preview data</Button>
              </div>
              {status?.kind === 'local' && status.error && <p className="text-[12px] text-ember">{status.error}</p>}
              {status?.kind === 'server' && status.provider === 'none' && <p className="text-[12px] text-smoke">No AI provider is set up. Choose your own machine in Settings, or set <code className="text-silver">ANTHROPIC_API_KEY</code> on the server. See the README.</p>}
              {loading === 'brief' && cfg.provider === 'local' && <p className="text-[12px] text-smoke">Local models can take a minute or two.</p>}
              {error && <p className="text-[12.5px] text-ember">{error}</p>}
            </div>
            {brief && saved && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4 border-t border-white/[0.06] p-4">
                <div className="sys-label text-[9.5px]">Briefing generated {new Date(saved.at).toLocaleString()}</div>
                <div>
                  <div className="font-mono text-[10.5px] tracking-[0.16em] text-ember">[BOTTLENECK]</div>
                  <p className="mt-1 text-[14px] text-ink">{brief.bottleneck}</p>
                  <p className="mt-2 text-[13px] leading-relaxed text-silver">{brief.summary}</p>
                </div>
                {brief.notices.map((n) => (
                  <div key={n.text}><div className="font-mono text-[10.5px] tracking-[0.16em] text-ice">[{n.kind}]</div><p className="text-[13px] text-ink">{n.text}</p><p className="text-[12px] text-smoke">Recommended: {n.action}</p></div>
                ))}
                {brief.unverified.length > 0 && (
                  <div className="rounded-[3px] border border-gold/30 p-3 text-[12px] text-gold">
                    <SysLabel className="text-gold">Unverified, check before acting</SysLabel>
                    <ul className="mt-1 list-disc pl-4">{brief.unverified.map((u) => <li key={u}>{u}</li>)}</ul>
                  </div>
                )}
                <div><SysLabel>Proposed missions (you decide)</SysLabel><div className="mt-2"><ProposalList proposals={brief.proposals} onDone={clearProposals} /></div></div>
              </motion.div>
            )}
          </Panel>

          <Panel label="Post-battle analysis">
            {failed.length === 0 ? <Empty>No failed quests on record.</Empty> : (
              <ul className="divide-y divide-white/[0.05]">
                {failed.map((q) => (
                  <li key={q.id} className="flex items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1"><div className="truncate text-[13.5px] text-ink">{q.title}</div><div className="truncate text-[12px] text-smoke">{q.debrief?.note || 'No note given'}</div></div>
                    <Button tone="quiet" disabled={!state.profile.ai_consent || !ready || loading !== null} onClick={() => runDebrief(q)}>{loading === q.id ? '…' : 'Analyse'}</Button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>

      <Dialog open={!!preview} onClose={() => setPreview(null)} title={preview?.title ?? ''} wide>
        <pre className="max-h-[60dvh] overflow-auto whitespace-pre-wrap break-words rounded-[3px] bg-black/40 p-3 font-mono text-[11px] text-silver">{JSON.stringify(preview?.data, null, 2)}</pre>
      </Dialog>
      <Dialog open={!!debrief} onClose={() => setDebrief(null)} title="Post-battle analysis" wide>
        {debrief && (
          <div className="space-y-4">
            <div className="text-[15px] text-ink">{debrief.quest.title}</div>
            <p className="text-[13.5px] text-silver">{debrief.result.summary}</p>
            <div><SysLabel>Likely causes</SysLabel><ul className="mt-1 list-disc pl-5 text-[13px] text-silver">{debrief.result.causes.map((c) => <li key={c}>{c}</li>)}</ul></div>
            {debrief.result.weaknesses.length > 0 && <div><SysLabel className="text-ember">Weaknesses</SysLabel><ul className="mt-1 list-disc pl-5 text-[13px] text-silver">{debrief.result.weaknesses.map((c) => <li key={c}>{c}</li>)}</ul></div>}
            <div><SysLabel>Recovery missions</SysLabel><div className="mt-2"><ProposalList proposals={debrief.result.proposals} onDone={() => setDebrief(null)} /></div></div>
          </div>
        )}
      </Dialog>
    </div>
  )
}
