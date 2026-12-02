import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useLoaded } from '../data/store'
import type { Assessment, QuestDraft, Unit } from '../domain/types'
import { WAM_SOURCE, unitStanding, unitWeighting, wamForecast } from '../domain/wam'
import { Dialog } from '../ui/Dialog'
import { Bar, Button, Chip, Empty, Field, Input, PageTitle, Panel, Select, Stat, SysLabel } from '../ui/kit'
import { QuestForm } from '../ui/Quests'

function UnitDialog({ unit, onClose }: { unit: Partial<Unit> | null; onClose: () => void }) {
  const { act, busy } = useLoaded()
  const [u, setU] = useState<Partial<Unit>>(unit ?? {})
  if (!unit) return null
  const save = async () => {
    try {
      await act('upsert_unit', { p: { id: u.id ?? null, code: u.code, name: u.name ?? '', creditPoints: u.credit_points ?? 6, status: u.status ?? 'planned', finalMark: u.final_mark ?? null, targetMark: u.target_mark ?? null, semester: u.semester ?? '' } })
      onClose()
    } catch { return }
  }
  const valid = /^[A-Z]{3}[0-9]{4}$/.test((u.code ?? '').toUpperCase())
  return (
    <Dialog open onClose={onClose} title={u.id ? 'Edit unit' : 'Add unit'}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Unit code" hint={valid ? `Weighting ${unitWeighting((u.code ?? '').toUpperCase())}` : 'e.g. FIT3155'}><Input value={u.code ?? ''} onChange={(e) => setU({ ...u, code: e.target.value.toUpperCase() })} /></Field>
        <Field label="Name"><Input value={u.name ?? ''} onChange={(e) => setU({ ...u, name: e.target.value })} /></Field>
        <Field label="Credit points"><Input type="number" min={1} max={48} value={u.credit_points ?? 6} onChange={(e) => setU({ ...u, credit_points: Number(e.target.value) })} /></Field>
        <Field label="Status"><Select value={u.status ?? 'planned'} onChange={(e) => setU({ ...u, status: e.target.value as Unit['status'] })}>
          <option value="planned">Planned</option><option value="enrolled">Enrolled</option><option value="completed">Completed</option>
        </Select></Field>
        <Field label="Final mark" hint="Only once released."><Input type="number" min={0} max={100} value={u.final_mark ?? ''} onChange={(e) => setU({ ...u, final_mark: e.target.value === '' ? null : Number(e.target.value) })} /></Field>
        <Field label="Target mark"><Input type="number" min={0} max={100} value={u.target_mark ?? ''} onChange={(e) => setU({ ...u, target_mark: e.target.value === '' ? null : Number(e.target.value) })} /></Field>
        <Field label="Semester"><Input value={u.semester ?? ''} onChange={(e) => setU({ ...u, semester: e.target.value })} placeholder="e.g. S2 2026" /></Field>
        <div className="flex items-end justify-end"><Button tone="primary" disabled={busy || !valid} onClick={save}>Save</Button></div>
      </div>
    </Dialog>
  )
}

function AssessmentDialog({ a, onClose }: { a: Partial<Assessment> | null; onClose: () => void }) {
  const { act, busy } = useLoaded()
  const [x, setX] = useState<Partial<Assessment>>(a ?? {})
  if (!a) return null
  const save = async () => {
    try {
      await act('upsert_assessment', { p: { id: x.id ?? null, unitId: x.unit_id, name: x.name, weight: x.weight, score: x.score ?? null, maxScore: x.max_score ?? 100, due: x.due || null, hurdle: !!x.hurdle } })
      onClose()
    } catch { return }
  }
  return (
    <Dialog open onClose={onClose} title={x.id ? 'Edit assessment' : 'Add assessment'}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><Field label="Name"><Input value={x.name ?? ''} onChange={(e) => setX({ ...x, name: e.target.value })} placeholder="e.g. Assignment 2" /></Field></div>
        <Field label="Weight (%)"><Input type="number" min={0.1} max={100} value={x.weight ?? ''} onChange={(e) => setX({ ...x, weight: Number(e.target.value) })} /></Field>
        <Field label="Due"><Input type="date" value={x.due ?? ''} onChange={(e) => setX({ ...x, due: e.target.value })} /></Field>
        <Field label="Score" hint="Leave blank until marked."><Input type="number" min={0} value={x.score ?? ''} onChange={(e) => setX({ ...x, score: e.target.value === '' ? null : Number(e.target.value) })} /></Field>
        <Field label="Out of"><Input type="number" min={1} value={x.max_score ?? 100} onChange={(e) => setX({ ...x, max_score: Number(e.target.value) })} /></Field>
        <label className="flex items-center gap-2 text-[13px] text-silver"><input type="checkbox" checked={!!x.hurdle} onChange={(e) => setX({ ...x, hurdle: e.target.checked })} className="accent-[var(--color-ice)]" />Hurdle</label>
        <div className="flex justify-end"><Button tone="primary" disabled={busy || !x.name || !x.weight} onClick={save}>Save</Button></div>
      </div>
    </Dialog>
  )
}

function BaselineDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, act, busy } = useLoaded()
  const b = state.profile.wam_baseline
  const [wam, setWam] = useState(b?.wam ?? 0)
  const [wc, setWc] = useState(b?.weightedCredits ?? 0)
  const [verified, setVerified] = useState(b?.verified ?? false)
  const [target, setTarget] = useState(state.profile.context.targetWam ?? 70)
  return (
    <Dialog open={open} onClose={onClose} title="WAM baseline">
      <div className="space-y-4">
        <p className="text-[13px] text-smoke">Your WAM so far and the weighted credit points behind it (credit points x weighting, level 1 units count half). Check both against your official transcript, then mark them verified.</p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="WAM so far"><Input type="number" step={0.001} value={wam} onChange={(e) => setWam(Number(e.target.value))} /></Field>
          <Field label="Weighted credit points"><Input type="number" step={0.5} value={wc} onChange={(e) => setWc(Number(e.target.value))} /></Field>
          <Field label="Target WAM"><Input type="number" step={0.5} value={target} onChange={(e) => setTarget(Number(e.target.value))} /></Field>
        </div>
        <label className="flex items-center gap-2 text-[13px] text-silver"><input type="checkbox" checked={verified} onChange={(e) => setVerified(e.target.checked)} className="accent-[var(--color-ice)]" />I checked these against my official transcript</label>
        <div className="flex justify-end"><Button tone="primary" disabled={busy} onClick={async () => {
          try { await act('update_profile', { p: { wamBaseline: { wam, weightedCredits: wc, verified, note: '' }, context: { ...state.profile.context, targetWam: target } } }); onClose() } catch { return }
        }}>Save</Button></div>
      </div>
    </Dialog>
  )
}

export function Academic() {
  const { state, act } = useLoaded()
  const target = state.profile.context.targetWam ?? 70
  const f = wamForecast(state.profile.wam_baseline, state.units, state.assessments, target)
  const [unit, setUnit] = useState<Partial<Unit> | null>(null)
  const [asm, setAsm] = useState<Partial<Assessment> | null>(null)
  const [baseline, setBaseline] = useState(false)
  const [prep, setPrep] = useState<Partial<QuestDraft> | null>(null)
  const order = { enrolled: 0, planned: 1, completed: 2 }
  const units = [...state.units].sort((a, b) => order[a.status] - order[b.status] || a.code.localeCompare(b.code))

  return (
    <div className="space-y-5">
      <PageTitle kicker="Campaign I · The Final Semester" title="Academic Intelligence">
        <div className="flex gap-2">
          <Button onClick={() => setBaseline(true)}>WAM baseline</Button>
          <Button tone="primary" onClick={() => setUnit({})}><Plus size={13} />Unit</Button>
        </div>
      </PageTitle>

      <Panel label="Weighted forecast" right={state.profile.wam_baseline ? <Chip tone={state.profile.wam_baseline.verified ? 'jade' : 'gold'}>{state.profile.wam_baseline.verified ? 'Baseline verified' : 'Baseline unverified'}</Chip> : <Chip tone="ember">No baseline</Chip>}>
        <div className="grid grid-cols-2 gap-5 p-4 sm:grid-cols-5">
          <Stat label="Current WAM" value={f.current?.toFixed(3) ?? '–'} />
          <Stat label="Projected" value={f.projected?.toFixed(3) ?? '–'} sub="from marks so far" />
          <Stat label={`Needed avg for ${target}`} value={f.neededAverage?.toFixed(2) ?? '–'} tone={f.neededAverage !== null && f.neededAverage > 85 ? 'ember' : 'ice'} sub="across remaining units" />
          <Stat label="Best case" value={f.maxAchievable?.toFixed(3) ?? '–'} sub="all remaining at 100" />
          <Stat label="Remaining weight" value={f.remainingWeighted} sub="weighted credit points" />
        </div>
        <details className="border-t border-white/[0.05] px-4 py-3 text-[12px] text-smoke">
          <summary className="cursor-pointer sys-label">Calculation source · verified {WAM_SOURCE.verifiedOn}</summary>
          <p className="mt-2 leading-relaxed">{WAM_SOURCE.rule}</p>
          <ul className="mt-1 list-disc pl-5">{WAM_SOURCE.urls.map((u) => <li key={u}>{u}</li>)}</ul>
          <p className="mt-1">CGPA is not calculated yet: its grade-point rules have not been verified in the System.</p>
        </details>
      </Panel>

      {units.length === 0 && <Panel><Empty>No units yet. Add your remaining units to start forecasting.</Empty></Panel>}
      <div className="grid gap-4 lg:grid-cols-2">
        {units.map((u) => {
          const st = unitStanding(u, state.assessments, u.target_mark ?? target)
          const list = state.assessments.filter((a) => a.unit_id === u.id)
          return (
            <Panel key={u.id}>
              <div className="flex items-start justify-between gap-3 p-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2"><span className="font-mono text-[15px] text-ink">{u.code}</span><Chip tone={u.status === 'enrolled' ? 'ice' : u.status === 'completed' ? 'jade' : 'plain'}>{u.status}</Chip></div>
                  <div className="mt-0.5 truncate text-[13px] text-smoke">{u.name ? `${u.name} · ` : ''}{u.credit_points} cp · weight {unitWeighting(u.code)}{u.semester ? ` · ${u.semester}` : ''}</div>
                </div>
                <div className="flex shrink-0 gap-1">
                  <button className="focus-ring grid h-8 w-8 place-items-center text-smoke hover:text-ink" onClick={() => setUnit(u)} aria-label={`Edit ${u.code}`}><Pencil size={14} /></button>
                  <button className="focus-ring grid h-8 w-8 place-items-center text-smoke hover:text-ember" onClick={() => { if (window.confirm(`Delete ${u.code} and its assessments?`)) act('delete_unit', { p_id: u.id }).catch(() => undefined) }} aria-label={`Delete ${u.code}`}><Trash2 size={14} /></button>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3 border-t border-white/[0.05] px-4 py-3">
                <Stat label={u.final_mark !== null ? 'Final' : 'So far'} value={u.final_mark ?? (st.soFar !== null ? st.soFar.toFixed(1) : '–')} />
                <Stat label={`Need for ${u.target_mark ?? target}`} value={u.final_mark !== null ? '–' : st.neededForTarget !== null ? `${st.neededForTarget.toFixed(0)}%` : '–'} tone={st.neededForTarget !== null && st.neededForTarget > 85 && u.final_mark === null ? 'ember' : undefined} sub={`on remaining ${st.remainingWeight}%`} />
                <Stat label="Entered weight" value={`${st.enteredWeight}%`} />
              </div>
              <div className="px-4"><Bar pct={st.graded / 100} thin /></div>
              <ul className="divide-y divide-white/[0.04] px-1 py-2">
                {list.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 px-3 py-2 text-[13px]">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-silver">{a.name}{a.hurdle && <span className="ml-2 text-[11px] text-gold">hurdle</span>}</div>
                      <div className="font-mono text-[10.5px] text-smoke">{a.weight}%{a.due ? ` · due ${a.due}` : ''}</div>
                    </div>
                    <span className="font-mono text-[12.5px] text-ink">{a.score !== null ? `${a.score}/${a.max_score}` : '—'}</span>
                    {a.score === null && u.status !== 'completed' && (
                      <Button tone="quiet" className="!px-2" onClick={() => setPrep({
                        category: 'main', title: `Prepare ${u.code}: ${a.name}`, attr: 'INT', secondaryAttr: 'DIS', difficulty: a.weight >= 30 ? 'B' : 'C', estMinutes: 60,
                        campaignId: 'final-semester', contributesTo: `Campaign I: ${u.code}`, deadline: a.due ? new Date(a.due + 'T23:59:00').toISOString() : null,
                        criteria: ['Worked the weakest topic first', 'Wrote down what is still unclear'],
                      })}>Quest</Button>
                    )}
                    <button className="focus-ring grid h-7 w-7 place-items-center text-smoke hover:text-ink" onClick={() => setAsm(a)} aria-label={`Edit ${a.name}`}><Pencil size={13} /></button>
                    <button className="focus-ring grid h-7 w-7 place-items-center text-smoke hover:text-ember" onClick={() => { if (window.confirm(`Delete ${a.name}?`)) act('delete_assessment', { p_id: a.id }).catch(() => undefined) }} aria-label={`Delete ${a.name}`}><Trash2 size={13} /></button>
                  </li>
                ))}
              </ul>
              <div className="border-t border-white/[0.05] px-4 py-2.5">
                <Button tone="quiet" onClick={() => setAsm({ unit_id: u.id, max_score: 100 })}><Plus size={13} />Assessment</Button>
              </div>
            </Panel>
          )
        })}
      </div>
      <SysLabel className="block text-[10px]">Unit forecasts use your entered weights. A unit with less than 100% entered projects only from what is known.</SysLabel>

      {unit && <UnitDialog unit={unit} onClose={() => setUnit(null)} />}
      {asm && <AssessmentDialog a={asm} onClose={() => setAsm(null)} />}
      <BaselineDialog open={baseline} onClose={() => setBaseline(false)} />
      {prep && <QuestForm open preset={prep} onClose={() => setPrep(null)} />}
    </div>
  )
}
