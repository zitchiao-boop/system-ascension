import { motion } from 'motion/react'
import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useLoaded } from '../data/store'
import { TREE_LABEL } from '../domain/campaigns'
import { layoutTree, skillStatuses } from '../domain/skills'
import type { EvidenceLevel, SkillNode, SkillStatus } from '../domain/types'
import { Dialog } from '../ui/Dialog'
import { Button, Chip, Field, Input, PageTitle, Select, SysLabel, cx } from '../ui/kit'
import { QuestForm } from '../ui/Quests'

const W = 196, H = 74, GX = 64, GY = 22

const STATUS_STYLE: Record<SkillStatus, string> = {
  locked: 'border-white/[0.07] text-smoke/60 bg-obsidian',
  available: 'border-ice/35 text-silver bg-obsidian',
  in_progress: 'border-ice text-ink bg-ice-soft shadow-[0_0_24px_-6px_var(--color-ice)]',
  completed: 'border-jade/60 text-ink bg-jade-soft',
  mastered: 'border-gold/70 text-ink bg-gold-soft shadow-[0_0_24px_-6px_var(--color-gold)]',
  revision: 'border-ember/60 text-ink bg-ember-soft',
}

const STATUS_LABEL: Record<SkillStatus, string> = {
  locked: 'Locked', available: 'Available', in_progress: 'In progress', completed: 'Completed', mastered: 'Mastered', revision: 'Revision required',
}

function NodeDialog({ node, status, onClose }: { node: SkillNode; status: SkillStatus; onClose: () => void }) {
  const { state, act, busy } = useLoaded()
  const [level, setLevel] = useState<EvidenceLevel>('artifact')
  const [evidence, setEvidence] = useState('')
  const [quest, setQuest] = useState(false)
  const prog = state.skillProgress.find((p) => p.node_id === node.id)
  const set = async (s: string) => {
    try {
      await act('set_skill_status', { p_node: node.id, p_status: s, p_evidence_level: s === 'completed' || s === 'mastered' ? level : null, p_evidence: evidence })
      onClose()
    } catch { return }
  }
  const prereqs = node.prereqs.map((p) => state.skillNodes.find((n) => n.id === p)?.title ?? p)
  return (
    <>
      <Dialog open onClose={onClose} title={TREE_LABEL[node.tree] ?? node.tree} wide>
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2"><h2 className="font-display text-[28px] leading-none text-ink">{node.title}</h2><Chip tone={status === 'mastered' ? 'gold' : status === 'completed' ? 'jade' : status === 'revision' ? 'ember' : status === 'locked' ? 'plain' : 'ice'}>{STATUS_LABEL[status]}</Chip></div>
          {prereqs.length > 0 && <div className="text-[12.5px] text-smoke"><SysLabel className="mr-2">Requires</SysLabel>{prereqs.join(', ')}</div>}
          <div><SysLabel>Learning objectives</SysLabel><ul className="mt-1 space-y-0.5 text-[13.5px] text-silver">{node.objectives.map((o) => <li key={o} className="flex gap-2"><span className="text-ice">›</span>{o}</li>)}</ul></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-[3px] border border-white/[0.06] p-3"><SysLabel>Practical assessment · to complete</SysLabel><p className="mt-1 text-[13px] text-ink">{node.assessment}</p></div>
            <div className="rounded-[3px] border border-gold/25 p-3"><SysLabel className="text-gold">Mastery condition</SysLabel><p className="mt-1 text-[13px] text-ink">{node.mastery}</p></div>
          </div>
          {prog?.evidence && <div className="text-[12.5px] text-smoke"><SysLabel className="mr-2">Evidence on file</SysLabel>{prog.evidence}</div>}
          {status !== 'locked' && (
            <div className="space-y-3 border-t border-white/[0.06] pt-4">
              {(status === 'in_progress' || status === 'completed' || status === 'revision') && (
                <div className="grid gap-3 sm:grid-cols-[200px_1fr]">
                  <Field label="Evidence level"><Select value={level} onChange={(e) => setLevel(e.target.value as EvidenceLevel)}>
                    <option value="self">Self-reported</option><option value="artifact">Artifact</option><option value="verified">Verified</option>
                  </Select></Field>
                  <Field label="Evidence" hint="Completing needs evidence; mastery needs an artifact or verification and a full sentence."><Input value={evidence} onChange={(e) => setEvidence(e.target.value)} /></Field>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                {status === 'available' && <Button tone="primary" disabled={busy} onClick={() => set('in_progress')}>Begin training</Button>}
                {(status === 'in_progress' || status === 'revision') && <Button tone="primary" disabled={busy || evidence.trim().length < 3} onClick={() => set('completed')}>Mark completed</Button>}
                {(status === 'completed' || status === 'in_progress') && <Button tone="gold" disabled={busy || level === 'self' || evidence.trim().length < 15} onClick={() => set('mastered')}>Claim mastery</Button>}
                {(status === 'completed' || status === 'mastered') && <Button tone="danger" disabled={busy} onClick={() => set('revision')}>Needs revision</Button>}
                {status !== 'available' && <Button tone="quiet" disabled={busy} onClick={() => set('locked')}>Reset</Button>}
                <Button tone="quiet" onClick={() => setQuest(true)}>Create training quest</Button>
              </div>
            </div>
          )}
          {status === 'locked' && <p className="text-[12.5px] text-smoke">Complete the prerequisites to unlock this node.</p>}
        </div>
      </Dialog>
      {quest && <QuestForm open preset={{ category: 'side', title: `Train: ${node.title}`, objective: node.assessment, attr: node.attr, skillId: node.id, difficulty: 'C', estMinutes: 45, evidenceRequired: 'artifact', contributesTo: `Skill: ${node.title}` }} onClose={() => setQuest(false)} />}
    </>
  )
}

export function Skills() {
  const { state } = useLoaded()
  const { tree = 'engineer' } = useParams()
  const nav = useNavigate()
  const trees = Object.keys(TREE_LABEL)
  const nodes = useMemo(() => state.skillNodes.filter((n) => n.tree === tree), [state.skillNodes, tree])
  const status = useMemo(() => skillStatuses(state.skillNodes, state.skillProgress), [state.skillNodes, state.skillProgress])
  const { columns, pos } = useMemo(() => layoutTree(nodes), [nodes])
  const [sel, setSel] = useState<SkillNode | null>(null)
  const rows = Math.max(1, ...columns.map((c) => c.length))
  const width = columns.length * (W + GX) - GX
  const height = rows * (H + GY) - GY
  const xy = (id: string) => { const p = pos.get(id)!; return { x: p.col * (W + GX), y: p.row * (H + GY) } }
  const counts = nodes.reduce((m, n) => { const s = status.get(n.id)!; m[s] = (m[s] ?? 0) + 1; return m }, {} as Record<string, number>)

  return (
    <div>
      <PageTitle kicker="Skill Trees" title={TREE_LABEL[tree] ?? tree}>
        <div className="flex flex-wrap gap-2 font-mono text-[11px] text-smoke">
          {(['mastered', 'completed', 'in_progress', 'available'] as SkillStatus[]).map((s) => <span key={s}>{STATUS_LABEL[s]} {counts[s] ?? 0}</span>)}
        </div>
      </PageTitle>
      <div className="mb-5 flex gap-1 overflow-x-auto rounded-[3px] border border-white/[0.08] bg-black/20 p-1" role="tablist">
        {trees.map((t) => (
          <button key={t} role="tab" aria-selected={t === tree} onClick={() => nav(`/skills/${t}`)}
            className={cx('focus-ring shrink-0 rounded-[2px] px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.12em]', t === tree ? 'bg-ice-soft text-ice' : 'text-smoke hover:text-silver')}>
            {TREE_LABEL[t]}
          </button>
        ))}
      </div>
      <div className="panel overflow-x-auto rounded-[3px] p-5 sm:p-8">
        <div className="relative" style={{ width, height }}>
          <svg className="absolute inset-0 overflow-visible" width={width} height={height} aria-hidden>
            {nodes.flatMap((n) => n.prereqs.filter((p) => pos.has(p)).map((p) => {
              const a = xy(p), b = xy(n.id)
              const x1 = a.x + W, y1 = a.y + H / 2, x2 = b.x, y2 = b.y + H / 2
              const lit = ['completed', 'mastered'].includes(status.get(p)!)
              return <path key={p + n.id} d={`M${x1},${y1} C${x1 + GX / 2},${y1} ${x2 - GX / 2},${y2} ${x2},${y2}`} fill="none"
                stroke={lit ? 'var(--color-ice)' : 'oklch(1 0 0 / 0.12)'} strokeWidth={lit ? 1.4 : 1} strokeDasharray={lit ? undefined : '3 4'} />
            }))}
          </svg>
          {nodes.map((n, i) => {
            const s = status.get(n.id)!
            const { x, y } = xy(n.id)
            return (
              <motion.button key={n.id} onClick={() => setSel(n)}
                initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.025 }}
                className={cx('focus-ring absolute flex flex-col justify-between rounded-[3px] border px-3 py-2 text-left transition-colors hover:border-ice/70', STATUS_STYLE[s])}
                style={{ left: x, top: y, width: W, height: H }}>
                <span className="line-clamp-2 text-[13px] leading-tight">{n.title}</span>
                <span className="flex items-center justify-between font-mono text-[9.5px] uppercase tracking-[0.14em] opacity-80"><span>{STATUS_LABEL[s]}</span><span>{n.attr}</span></span>
              </motion.button>
            )
          })}
        </div>
      </div>
      <p className="mt-3 text-[12px] text-smoke">Mastery needs evidence of practical competence. Finishing course material alone only reaches "in progress".</p>
      {sel && <NodeDialog node={sel} status={status.get(sel.id)!} onClose={() => setSel(null)} />}
    </div>
  )
}
