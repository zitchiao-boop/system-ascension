import { useState } from 'react'
import type { Proposal } from '../../server/schema'
import { useLoaded } from '../data/store'
import type { QuestDraft } from '../domain/types'
import { Button, cx } from './kit'

export function ProposalList({ proposals, onDone }: { proposals: Proposal[]; onDone: () => void }) {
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
