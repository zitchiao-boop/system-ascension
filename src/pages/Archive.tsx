import { Gift, Lock, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { idemKey, useLoaded } from '../data/store'
import type { Reward } from '../domain/types'
import { Dialog } from '../ui/Dialog'
import { Bar, Button, Chip, Empty, Field, Input, PageTitle, Panel, Select, Stat, Textarea, cx } from '../ui/kit'

function RewardDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { act, busy } = useLoaded()
  const [r, setR] = useState({ name: '', kind: 'leisure', meritCost: 20, costMyr: 0, note: '' })
  return (
    <Dialog open={open} onClose={onClose} title="Define a reward">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><Field label="Reward"><Input value={r.name} onChange={(e) => setR({ ...r, name: e.target.value })} placeholder="e.g. Skate session at the park, new DJ controller" /></Field></div>
        <Field label="Kind"><Select value={r.kind} onChange={(e) => setR({ ...r, kind: e.target.value })}><option value="leisure">Leisure</option><option value="purchase">Purchase</option><option value="experience">Experience</option></Select></Field>
        <Field label="Merit cost"><Input type="number" min={0} value={r.meritCost} onChange={(e) => setR({ ...r, meritCost: Number(e.target.value) })} /></Field>
        <Field label="Real cost (RM)" hint="Checked against your monthly reward budget."><Input type="number" min={0} value={r.costMyr} onChange={(e) => setR({ ...r, costMyr: Number(e.target.value) })} /></Field>
        <div className="sm:col-span-2"><Field label="Note"><Textarea value={r.note} onChange={(e) => setR({ ...r, note: e.target.value })} className="min-h-14" /></Field></div>
        <div className="flex justify-end sm:col-span-2"><Button tone="gold" disabled={busy || !r.name.trim()} onClick={async () => { try { await act('upsert_reward', { p: r }); onClose() } catch { return } }}>Add to inventory</Button></div>
      </div>
    </Dialog>
  )
}

function BudgetDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, act, busy } = useLoaded()
  const [v, setV] = useState(state.profile.reward_budget_myr)
  return (
    <Dialog open={open} onClose={onClose} title="Monthly reward budget">
      <div className="space-y-4">
        <p className="text-[13px] text-smoke">The most you are willing to spend on rewards each month, after essentials and savings. Set it from your real budget, not from what you hope to earn.</p>
        <Field label="RM per month"><Input type="number" min={0} value={v} onChange={(e) => setV(Number(e.target.value))} /></Field>
        <div className="flex justify-end"><Button tone="primary" disabled={busy} onClick={async () => { try { await act('update_profile', { p: { rewardBudgetMyr: v } }); onClose() } catch { return } }}>Save</Button></div>
      </div>
    </Dialog>
  )
}

export function Archive() {
  const { state, act, busy, toast } = useLoaded()
  const unlocked = new Map(state.achievements.map((a) => [a.key, a]))
  const [adding, setAdding] = useState(false)
  const [budget, setBudget] = useState(false)
  const left = Math.max(0, state.profile.reward_budget_myr - state.monthSpentMyr)
  const redeem = async (r: Reward) => {
    if (!window.confirm(`Redeem "${r.name}" for ${r.merit_cost} Merit${r.cost_myr ? ` and RM${r.cost_myr}` : ''}?`)) return
    try { await act('redeem_reward', { p_id: r.id, p_idem: idemKey() }); toast(`Reward granted: ${r.name}. Enjoy it fully.`) } catch { return }
  }
  return (
    <div className="space-y-5">
      <PageTitle kicker="Achievement Archive" title="Honours" />

      <Panel label={`Achievements · ${unlocked.size} / ${state.achievementDefs.length}`}>
        <div className="grid gap-px bg-white/[0.04] sm:grid-cols-2 lg:grid-cols-3">
          {state.achievementDefs.map((d) => {
            const a = unlocked.get(d.key)
            const secret = d.hidden && !a
            return (
              <div key={d.key} className={cx('bg-obsidian/90 p-4', !a && 'opacity-60')}>
                <div className="flex items-start justify-between gap-3">
                  <div className={cx('font-display text-[22px] leading-tight', a ? 'text-gold glow-gold' : 'text-silver')}>{secret ? '???' : d.title}</div>
                  {a ? <Chip tone="gold">{new Date(a.unlocked_at).toLocaleDateString()}</Chip> : <Lock size={13} className="mt-1 text-smoke" />}
                </div>
                <p className="mt-1.5 text-[12.5px] text-smoke">{secret ? 'Hidden achievement. Its condition reveals itself when earned.' : d.description}</p>
                {d.grants_title && !secret && (
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-smoke">Title: {d.grants_title}</span>
                    {a && (state.profile.title === d.grants_title
                      ? <Button tone="quiet" className="!min-h-7" disabled={busy} onClick={() => act('set_title', { p_key: null }).catch(() => undefined)}>Unequip</Button>
                      : <Button tone="gold" className="!min-h-7" disabled={busy} onClick={() => act('set_title', { p_key: d.key }).catch(() => undefined)}>Equip</Button>)}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </Panel>

      <Panel gold label="Reward inventory" right={<Button tone="gold" className="!min-h-7" onClick={() => setAdding(true)}><Plus size={12} />Reward</Button>}>
        <div className="grid grid-cols-3 gap-4 border-b border-white/[0.05] p-4">
          <Stat label="Merit" value={state.merit} tone="gold" sub="10% of XP earned" />
          <Stat label="Budget left" value={`RM${left.toFixed(0)}`} sub={<button className="text-ice hover:text-ink" onClick={() => setBudget(true)}>of RM{state.profile.reward_budget_myr}/month · edit</button>} />
          <Stat label="Spent" value={`RM${state.monthSpentMyr.toFixed(0)}`} sub="this month" />
        </div>
        {state.profile.reward_budget_myr > 0 && <div className="px-4 pt-3"><Bar pct={state.monthSpentMyr / state.profile.reward_budget_myr} thin gold /></div>}
        {state.rewards.length === 0 ? <Empty>No rewards defined. Add things you genuinely want: leisure, purchases, experiences.</Empty> : (
          <ul className="divide-y divide-white/[0.05] p-1">
            {state.rewards.map((r) => {
              const affordable = state.merit >= r.merit_cost && (r.cost_myr === 0 || r.cost_myr <= left)
              return (
                <li key={r.id} className="flex items-center gap-3 px-3 py-3">
                  <Gift size={16} className="shrink-0 text-gold" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px] text-ink">{r.name}</div>
                    <div className="font-mono text-[11px] text-smoke">{r.kind} · {r.merit_cost} Merit{r.cost_myr ? ` · RM${r.cost_myr}` : ''}{r.cost_myr > left ? ' · over budget' : ''}</div>
                  </div>
                  <Button tone="gold" disabled={busy || !affordable} onClick={() => redeem(r)}>Redeem</Button>
                  <button className="focus-ring grid h-8 w-8 place-items-center text-smoke hover:text-ember" aria-label={`Remove ${r.name}`} onClick={() => act('upsert_reward', { p: { id: r.id, archived: true } }).catch(() => undefined)}><Trash2 size={14} /></button>
                </li>
              )
            })}
          </ul>
        )}
        <p className="border-t border-white/[0.05] px-4 py-3 text-[11.5px] text-smoke">Rewards are never withheld as punishment, and the System will not let a reward push you past your budget.</p>
      </Panel>
      <RewardDialog open={adding} onClose={() => setAdding(false)} />
      <BudgetDialog open={budget} onClose={() => setBudget(false)} />
    </div>
  )
}
