import { Check, Lock } from 'lucide-react'
import { useState } from 'react'
import { useLoaded } from '../data/store'
import { ATTRS, ATTR_INFO, RANKS, type Rank } from '../domain/types'
import { levelProgress } from '../domain/xp'
import { Dialog } from '../ui/Dialog'
import { Bar, Button, Chip, Field, Input, PageTitle, Panel, RankGlyph, Select, SysLabel, cx } from '../ui/kit'

const KIND_LABEL: Record<string, string> = {
  baseline: 'Baseline set', quest_completed: 'Quest completed', quest_partial: 'Partial clear', quest_failed: 'Quest failed',
  trial_passed: 'Trial passed', rank_promoted: 'Rank promoted', achievement_unlocked: 'Achievement', reward_redeemed: 'Reward redeemed',
  rules_changed: 'Rules changed', skill_changed: 'Skill status changed',
}

function TrialDialog({ rank, trial, onClose }: { rank: Rank; trial: { key: string; title: string; criteria: string } | null; onClose: () => void }) {
  const { act, busy } = useLoaded()
  const [level, setLevel] = useState<'artifact' | 'verified'>('artifact')
  const [evidence, setEvidence] = useState('')
  if (!trial) return null
  return (
    <Dialog open onClose={onClose} title={`Promotion trial · ${rank}-Rank`}>
      <div className="space-y-4">
        <div className="text-[16px] text-ink">{trial.title}</div>
        <p className="text-[13.5px] text-silver">{trial.criteria}</p>
        <Field label="Evidence level"><Select value={level} onChange={(e) => setLevel(e.target.value as 'artifact' | 'verified')}>
          <option value="artifact">Artifact (repo, file, recording, screenshot)</option>
          <option value="verified">Verified by someone or something else</option>
        </Select></Field>
        <Field label="Evidence" hint="At least a full sentence. This is permanent and auditable."><Input value={evidence} onChange={(e) => setEvidence(e.target.value)} /></Field>
        <div className="flex justify-end"><Button tone="gold" disabled={busy || evidence.trim().length < 15} onClick={async () => {
          try { await act('pass_trial', { p_rank: rank, p_key: trial.key, p_evidence_level: level, p_evidence: evidence }); onClose() } catch { return }
        }}>Submit evidence</Button></div>
      </div>
    </Dialog>
  )
}

export function Status() {
  const { state, act, busy } = useLoaded()
  const rules = state.profile.rules
  const g = levelProgress(state.totalXp, rules.globalCurve.base, rules.globalCurve.exp)
  const currentIdx = RANKS.indexOf(state.profile.rank)
  const next = RANKS[currentIdx + 1] as Rank | undefined
  const nextReq = rules.ranks.find((r) => r.rank === next)
  const passed = new Set(state.trials.map((t) => `${t.rank}:${t.trial_key}`))
  const [trial, setTrial] = useState<{ rank: Rank; t: { key: string; title: string; criteria: string } } | null>(null)
  const canPromote = !!nextReq && g.level >= nextReq.minLevel && nextReq.trials.every((t) => passed.has(`${next}:${t.key}`))

  return (
    <div className="space-y-5">
      <PageTitle kicker="Player Status" title={state.profile.display_name}>
        {state.profile.title && <Chip tone="gold">{state.profile.title}</Chip>}
      </PageTitle>

      <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
        <Panel label="Attributes">
          <div className="divide-y divide-white/[0.05]">
            {ATTRS.map((a) => {
              const xp = state.attrXp[a] ?? 0
              const p = levelProgress(xp, rules.attrCurve.base, rules.attrCurve.exp)
              return (
                <div key={a} className="px-4 py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <div><span className="font-mono text-[13px] text-ink">{a}</span><span className="ml-2 text-[13px] text-silver">{ATTR_INFO[a].name}</span></div>
                    <span className="font-mono text-[13px] text-ice">Lv.{p.level}</span>
                  </div>
                  <Bar pct={p.pct} thin className="mt-2" />
                  <div className="mt-1.5 flex justify-between gap-3 text-[11.5px] text-smoke">
                    <span className="truncate">{ATTR_INFO[a].scope}</span>
                    <span className="shrink-0 font-mono">{Math.round(xp)} XP · today {state.todayAttrXp[a] ?? 0}/{rules.dailyCap.perAttr}</span>
                  </div>
                </div>
              )
            })}
          </div>
          <p className="border-t border-white/[0.05] px-4 py-3 text-[11.5px] leading-relaxed text-smoke">
            Levels measure logged, evidenced effort under the System's rules. They are not scientific measures of intelligence, charisma or health.
          </p>
        </Panel>

        <div className="space-y-5">
          <Panel label="Rank ladder">
            <div className="flex items-center gap-1.5 overflow-x-auto px-4 py-4">
              {RANKS.map((r, i) => (
                <div key={r} className={cx('flex items-center gap-1.5', i > currentIdx && 'opacity-35')}>
                  <RankGlyph rank={r} size={r === state.profile.rank ? 'md' : 'sm'} />
                  {i < RANKS.length - 1 && <span className="h-px w-3 bg-white/15" />}
                </div>
              ))}
            </div>
            {next && nextReq ? (
              <div className="space-y-3 border-t border-white/[0.05] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <SysLabel>Promotion to {next}-Rank</SysLabel>
                    <div className="mt-1 text-[13.5px] text-silver">Global level {g.level} / {nextReq.minLevel} required</div>
                  </div>
                  <Button tone="gold" disabled={!canPromote || busy} onClick={() => act('promote_rank').catch(() => undefined)}>Request promotion</Button>
                </div>
                <Bar pct={g.level / nextReq.minLevel} thin gold />
                <ul className="space-y-2">
                  {nextReq.trials.map((t) => {
                    const ok = passed.has(`${next}:${t.key}`)
                    return (
                      <li key={t.key} className="flex items-start gap-3 rounded-[3px] border border-white/[0.06] p-3">
                        <span className={cx('mt-0.5 grid h-5 w-5 shrink-0 place-items-center border', ok ? 'border-jade text-jade' : 'border-white/15 text-smoke')}>{ok ? <Check size={12} /> : <Lock size={10} />}</span>
                        <div className="min-w-0 flex-1">
                          <div className="text-[13.5px] text-ink">{t.title}</div>
                          <div className="text-[12.5px] text-smoke">{t.criteria}</div>
                        </div>
                        {!ok && <Button tone="quiet" onClick={() => setTrial({ rank: next, t })}>Submit</Button>}
                      </li>
                    )
                  })}
                </ul>
              </div>
            ) : <p className="border-t border-white/[0.05] p-4 text-[13px] text-gold">Maximum rank reached.</p>}
          </Panel>

          <Panel label="Progression ledger" right={<span className="sys-label">latest {Math.min(state.events.length, 40)}</span>}>
            <ul className="max-h-[420px] divide-y divide-white/[0.04] overflow-y-auto">
              {state.events.slice(0, 40).map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[12.5px]">
                  <div className="min-w-0">
                    <div className="text-silver">{KIND_LABEL[e.kind] ?? e.kind}{typeof e.detail.title === 'string' ? `: ${e.detail.title}` : typeof e.detail.key === 'string' ? `: ${state.achievementDefs.find((d) => d.key === e.detail.key)?.title ?? e.detail.key}` : typeof e.detail.node === 'string' ? `: ${state.skillNodes.find((n) => n.id === e.detail.node)?.title ?? e.detail.node} → ${String(e.detail.to)}` : typeof e.detail.to === 'string' ? `: ${String(e.detail.from)} → ${e.detail.to}` : ''}</div>
                    <div className="font-mono text-[10.5px] text-smoke">{new Date(e.created_at).toLocaleString()}</div>
                  </div>
                  <div className="shrink-0 font-mono text-[12px]">
                    {e.xp > 0 && <span className="text-ice">+{e.xp}</span>}
                    {e.kind === 'baseline' && <span className="text-smoke">{Object.entries(e.attr_xp).map(([k, v]) => `${k} ${v}`).join(' ')}</span>}
                    {e.merit !== 0 && <span className={cx('ml-2', e.merit > 0 ? 'text-gold' : 'text-ember')}>{e.merit > 0 ? '+' : ''}{e.merit} M</span>}
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
      {trial && <TrialDialog rank={trial.rank} trial={trial.t} onClose={() => setTrial(null)} />}
    </div>
  )
}
