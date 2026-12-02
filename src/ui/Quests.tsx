import { AnimatePresence, motion } from 'motion/react'
import { CalendarClock, Check, ChevronDown, Pencil, Shield, Swords, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { idemKey, useLoaded } from '../data/store'
import {
  ATTRS, ATTR_INFO, CATEGORIES, CATEGORY_LABEL, DIFFICULTIES, EVIDENCE_LABEL, EVIDENCE_LEVELS,
  type Attr, type Category, type Difficulty, type EvidenceLevel, type Independence, type Outcome, type Quest, type QuestDraft,
} from '../domain/types'
import { previewXp } from '../domain/xp'
import { Dialog } from './Dialog'
import { Button, Chip, Field, Input, Select, Textarea, cx } from './kit'

const STATUS_TONE: Record<string, 'plain' | 'ice' | 'gold' | 'ember' | 'jade'> = {
  offered: 'plain', accepted: 'ice', completed: 'jade', partial: 'gold', failed: 'ember', rejected: 'plain', expired: 'plain',
}

export function DiffBadge({ d }: { d: Difficulty }) {
  return (
    <span className={cx('grid h-7 w-7 shrink-0 place-items-center border font-display text-[15px] italic',
      d === 'S' || d === 'A' ? 'border-gold/50 text-gold' : 'border-ice/40 text-ice')} title={`Difficulty ${d}`}>{d}</span>
  )
}

function estimate(q: Quest, state: ReturnType<typeof useLoaded>['state']) {
  return previewXp(state.profile.rules, {
    minutes: q.est_minutes, difficulty: q.difficulty, evidence: q.evidence_required, independence: q.attr === 'TEC' ? 'independent' : 'na',
    attr: q.attr, secondary: q.secondary_attr, fraction: 1, repeats: 0,
  }, state.todayAttrXp)
}

export function QuestCard({ q, compact }: { q: Quest; compact?: boolean }) {
  const { state, act, busy } = useLoaded()
  const [open, setOpen] = useState(false)
  const [resolving, setResolving] = useState(false)
  const [editing, setEditing] = useState(false)
  const [moving, setMoving] = useState(false)
  const est = useMemo(() => estimate(q, state), [q, state])
  const live = q.status === 'offered' || q.status === 'accepted'
  const boss = q.category === 'boss' || q.category === 'legendary'

  return (
    <motion.article layout className={cx('panel rounded-[3px]', boss && 'panel-gold', q.status === 'accepted' && 'border-ice/25', !live && 'opacity-70')}>
      <div className="flex items-start gap-3 p-3.5 sm:p-4">
        <DiffBadge d={q.difficulty} />
        <button className="focus-ring min-w-0 flex-1 text-left" onClick={() => setOpen((x) => !x)} aria-expanded={open}>
          <div className="flex flex-wrap items-center gap-1.5">
            <Chip tone={q.category === 'emergency' ? 'ember' : boss ? 'gold' : 'plain'}>{CATEGORY_LABEL[q.category]}</Chip>
            {q.mandatory && <Chip tone="ice">Mandatory</Chip>}
            {q.source === 'ai' && <Chip>AI proposal</Chip>}
            {!live && <Chip tone={STATUS_TONE[q.status]}>{q.status}</Chip>}
          </div>
          <h3 className="mt-1.5 text-[15px] leading-snug text-ink">{q.title}</h3>
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[11px] text-smoke">
            <span>{q.attr}{q.secondary_attr ? ` / ${q.secondary_attr}` : ''}</span>
            <span>{q.est_minutes} min</span>
            {live && <span className="text-ice">~{est.total} XP</span>}
            {q.completion && q.status !== 'failed' && <span className="text-jade">+{q.completion.xp} XP</span>}
            {q.deadline && <span>due {new Date(q.deadline).toLocaleDateString()}</span>}
          </div>
        </button>
        <ChevronDown size={16} className={cx('mt-1 shrink-0 text-smoke transition-transform', open && 'rotate-180')} />
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="space-y-3 border-t border-white/[0.06] px-4 pb-4 pt-3 text-[13.5px] leading-relaxed">
              {q.narrative && <p className="italic text-smoke">{q.narrative}</p>}
              {q.objective && <p className="text-silver"><span className="sys-label mr-2">Objective</span>{q.objective}</p>}
              {q.criteria.length > 0 && (
                <div>
                  <span className="sys-label">Completion criteria</span>
                  <ul className="mt-1 space-y-0.5 text-silver">{q.criteria.map((c) => <li key={c} className="flex gap-2"><span className="text-ice">›</span>{c}</li>)}</ul>
                </div>
              )}
              <div className="grid gap-2 text-[12.5px] text-smoke sm:grid-cols-2">
                <div><span className="sys-label mr-2">Evidence</span>{EVIDENCE_LABEL[q.evidence_required]}</div>
                {q.contributes_to && <div><span className="sys-label mr-2">Advances</span>{q.contributes_to}</div>}
                {q.reason && <div className="sm:col-span-2"><span className="sys-label mr-2">Why now</span>{q.reason}</div>}
                {q.prerequisites.length > 0 && <div className="sm:col-span-2"><span className="sys-label mr-2">Requires</span>{q.prerequisites.map((id) => state.quests.find((x) => x.id === id)?.title ?? 'an older quest').join(', ')}</div>}
                {q.completion?.evidence && <div className="sm:col-span-2"><span className="sys-label mr-2">Evidence given</span>{q.completion.evidence}</div>}
                {q.completion?.repeats ? <div><span className="sys-label mr-2">Repeat decay</span>{q.completion.repeats} recent repeats</div> : null}
                {q.debrief?.note && <div className="sm:col-span-2 text-ember/90"><span className="sys-label mr-2">Debrief</span>{q.debrief.note}</div>}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {live && !compact && (
        <div className="flex flex-wrap gap-2 border-t border-white/[0.06] px-3.5 py-2.5 sm:px-4">
          {q.status === 'offered' && <Button tone="primary" disabled={busy} onClick={() => act('update_quest', { p_id: q.id, p: { action: 'accept' } })}><Check size={13} />Accept</Button>}
          {q.status === 'accepted' && <Button tone="primary" disabled={busy} onClick={() => setResolving(true)}><Swords size={13} />Resolve</Button>}
          {q.status === 'offered' && <Button disabled={busy} onClick={() => act('update_quest', { p_id: q.id, p: { action: 'reject' } })}><X size={13} />Reject</Button>}
          <Button tone="quiet" disabled={busy} onClick={() => setMoving(true)}><CalendarClock size={13} />Reschedule</Button>
          <Button tone="quiet" disabled={busy} onClick={() => setEditing(true)}><Pencil size={13} />Modify</Button>
        </div>
      )}
      {live && compact && (
        <div className="flex justify-end gap-2 border-t border-white/[0.06] px-3.5 py-2.5">
          {q.status === 'offered'
            ? <Button tone="primary" className="flex-1 sm:flex-none sm:px-6" disabled={busy} onClick={() => act('update_quest', { p_id: q.id, p: { action: 'accept' } })}><Check size={13} />Accept</Button>
            : <Button tone="primary" className="flex-1 sm:flex-none sm:px-6" disabled={busy} onClick={() => setResolving(true)}><Swords size={13} />Resolve</Button>}
          {q.status === 'offered' && <Button disabled={busy} onClick={() => act('update_quest', { p_id: q.id, p: { action: 'reject' } })} aria-label="Reject"><X size={13} /></Button>}
        </div>
      )}

      <ResolveDialog q={q} open={resolving} onClose={() => setResolving(false)} />
      <EditDialog q={q} open={editing} onClose={() => setEditing(false)} />
      <RescheduleDialog q={q} open={moving} onClose={() => setMoving(false)} />
    </motion.article>
  )
}

function ResolveDialog({ q, open, onClose }: { q: Quest; open: boolean; onClose: () => void }) {
  const { state, act, busy, leadSpectacle } = useLoaded()
  const [outcome, setOutcome] = useState<Outcome>('completed')
  const [fraction, setFraction] = useState(50)
  const [level, setLevel] = useState<EvidenceLevel>(q.evidence_required)
  const [evidence, setEvidence] = useState('')
  const [independence, setIndependence] = useState<Independence>(q.attr === 'TEC' ? 'independent' : 'na')
  const [note, setNote] = useState('')
  const [key] = useState(idemKey)
  const allowed = EVIDENCE_LEVELS.slice(EVIDENCE_LEVELS.indexOf(q.evidence_required))
  const preview = previewXp(state.profile.rules, {
    minutes: q.est_minutes, difficulty: q.difficulty, evidence: level, independence, attr: q.attr, secondary: q.secondary_attr,
    fraction: outcome === 'partial' ? fraction / 100 : outcome === 'failed' ? 0 : 1, repeats: 0,
  }, state.todayAttrXp)

  const submit = async () => {
    try {
      const r = await act<{ xp: number; attrXp: Partial<Record<Attr, number>>; merit: number; duplicate: boolean }>('complete_quest', {
        p_id: q.id, p_outcome: outcome, p_fraction: outcome === 'partial' ? fraction / 100 : null,
        p_evidence_level: outcome === 'failed' ? null : level, p_evidence: evidence, p_independence: independence, p_note: note, p_idem: key,
      })
      onClose()
      if (!r || r.duplicate) return
      if (outcome === 'failed') leadSpectacle({ kind: 'failed', title: q.title })
      else leadSpectacle({ kind: 'complete', title: q.title, xp: r.xp, attrXp: r.attrXp, merit: r.merit, outcome })
    } catch {
      return
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title="Resolve quest">
      <div className="space-y-4">
        <div className="text-[15px] text-ink">{q.title}</div>
        <div className="grid grid-cols-3 gap-2">
          {(['completed', 'partial', 'failed'] as Outcome[]).map((o) => (
            <Button key={o} tone={outcome === o ? (o === 'failed' ? 'danger' : 'primary') : 'ghost'} onClick={() => setOutcome(o)}>{o}</Button>
          ))}
        </div>
        {outcome === 'partial' && (
          <Field label={`How much was done: ${fraction}%`}>
            <input type="range" min={10} max={90} step={10} value={fraction} onChange={(e) => setFraction(Number(e.target.value))} className="w-full accent-[var(--color-ice)]" />
          </Field>
        )}
        {outcome !== 'failed' && (
          <>
            <Field label="Evidence level" hint={q.evidence_required !== 'self' ? `This quest requires at least: ${EVIDENCE_LABEL[q.evidence_required]}` : 'Stronger evidence earns more XP.'}>
              <Select value={level} onChange={(e) => setLevel(e.target.value as EvidenceLevel)}>
                {allowed.map((l) => <option key={l} value={l}>{EVIDENCE_LABEL[l]}</option>)}
              </Select>
            </Field>
            <Field label="Evidence" hint={level === 'self' ? 'Optional for self-reported.' : 'Required: a link, file name, mark, or who verified it.'}>
              <Input value={evidence} onChange={(e) => setEvidence(e.target.value)} placeholder="e.g. github.com/you/repo/commit/…" />
            </Field>
            {q.attr === 'TEC' && (
              <Field label="How was it done?" hint="Be honest. The System tracks independent ability separately from AI-assisted output.">
                <Select value={independence} onChange={(e) => setIndependence(e.target.value as Independence)}>
                  <option value="independent">Independently, no AI writing code</option>
                  <option value="ai-assisted">AI-assisted</option>
                </Select>
              </Field>
            )}
          </>
        )}
        <Field label={outcome === 'failed' ? 'What got in the way?' : 'Note (optional)'} hint={outcome === 'failed' ? 'Failure costs no XP. An honest reason makes the recovery quest useful.' : undefined}>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <div className="flex items-center justify-between border-t border-white/[0.06] pt-4">
          <div className="font-mono text-[12px] text-smoke">
            {outcome === 'failed' ? 'No XP. Recovery quest queued.' : <>Estimate <span className="text-ice">+{preview.total} XP</span> <span className="text-[10.5px]">(final value set by the server)</span></>}
          </div>
          <Button tone={outcome === 'failed' ? 'danger' : 'primary'} disabled={busy} onClick={submit}>Confirm</Button>
        </div>
      </div>
    </Dialog>
  )
}

function RescheduleDialog({ q, open, onClose }: { q: Quest; open: boolean; onClose: () => void }) {
  const { act, busy } = useLoaded()
  const [day, setDay] = useState(q.quest_date)
  return (
    <Dialog open={open} onClose={onClose} title="Reschedule">
      <div className="space-y-4">
        <Field label="Move to day"><Input type="date" value={day} onChange={(e) => setDay(e.target.value)} /></Field>
        <div className="flex justify-end"><Button tone="primary" disabled={busy || !day} onClick={async () => { await act('update_quest', { p_id: q.id, p: { action: 'reschedule', questDate: day } }).catch(() => undefined); onClose() }}>Save</Button></div>
      </div>
    </Dialog>
  )
}

function EditDialog({ q, open, onClose }: { q: Quest; open: boolean; onClose: () => void }) {
  const { act, busy } = useLoaded()
  const [title, setTitle] = useState(q.title)
  const [objective, setObjective] = useState(q.objective)
  const [criteria, setCriteria] = useState(q.criteria.join('\n'))
  const [difficulty, setDifficulty] = useState(q.difficulty)
  const [minutes, setMinutes] = useState(q.est_minutes)
  const [mandatory, setMandatory] = useState(q.mandatory)
  const locked = q.status !== 'offered'
  const save = async () => {
    await act('update_quest', { p_id: q.id, p: { action: 'edit', title, objective, criteria: criteria.split('\n').map((s) => s.trim()).filter(Boolean), difficulty, estMinutes: minutes, mandatory } }).catch(() => undefined)
    onClose()
  }
  return (
    <Dialog open={open} onClose={onClose} title="Modify quest">
      <div className="space-y-4">
        <Field label="Title"><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Objective"><Textarea value={objective} onChange={(e) => setObjective(e.target.value)} /></Field>
        <Field label="Criteria (one per line)"><Textarea value={criteria} onChange={(e) => setCriteria(e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Difficulty" hint={locked ? 'Locked after acceptance.' : undefined}>
            <Select value={difficulty} disabled={locked} onChange={(e) => setDifficulty(e.target.value as Difficulty)}>{DIFFICULTIES.map((d) => <option key={d}>{d}</option>)}</Select>
          </Field>
          <Field label="Minutes" hint={locked ? 'Locked after acceptance.' : undefined}>
            <Input type="number" min={1} max={1440} value={minutes} disabled={locked} onChange={(e) => setMinutes(Number(e.target.value))} />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-[13px] text-silver"><input type="checkbox" checked={mandatory} onChange={(e) => setMandatory(e.target.checked)} className="accent-[var(--color-ice)]" />Mandatory</label>
        <div className="flex justify-end"><Button tone="primary" disabled={busy || !title.trim()} onClick={save}>Save</Button></div>
      </div>
    </Dialog>
  )
}

export function QuestForm({ open, onClose, preset }: { open: boolean; onClose: () => void; preset?: Partial<QuestDraft> }) {
  const { state, act, busy, pushSpectacle } = useLoaded()
  const [d, setD] = useState<QuestDraft>({
    category: 'side', title: '', objective: '', attr: 'TEC', difficulty: 'C', estMinutes: 45, questDate: state.today,
    evidenceRequired: 'self', mandatory: false, criteria: [], ...preset,
  })
  const [criteria, setCriteria] = useState((preset?.criteria ?? []).join('\n'))
  const set = <K extends keyof QuestDraft>(k: K, v: QuestDraft[K]) => setD((x) => ({ ...x, [k]: v }))
  const est = previewXp(state.profile.rules, {
    minutes: d.estMinutes, difficulty: d.difficulty, evidence: d.evidenceRequired ?? 'self', independence: d.attr === 'TEC' ? 'independent' : 'na',
    attr: d.attr, secondary: d.secondaryAttr ?? null, fraction: 1, repeats: 0,
  })
  const save = async () => {
    try {
      await act('create_quests', { p_quests: [{ ...d, source: 'manual', criteria: criteria.split('\n').map((s) => s.trim()).filter(Boolean) }] })
      pushSpectacle({ kind: 'acquired', count: 1 })
      onClose()
    } catch {
      return
    }
  }
  return (
    <Dialog open={open} onClose={onClose} title="New quest" wide>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><Field label="Title"><Input value={d.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Implement a heap from scratch, no AI" /></Field></div>
        <div className="sm:col-span-2"><Field label="Objective"><Textarea value={d.objective} onChange={(e) => set('objective', e.target.value)} /></Field></div>
        <Field label="Category"><Select value={d.category} onChange={(e) => set('category', e.target.value as Category)}>{CATEGORIES.filter((c) => c !== 'recovery').map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}</Select></Field>
        <Field label="Difficulty"><Select value={d.difficulty} onChange={(e) => set('difficulty', e.target.value as Difficulty)}>{DIFFICULTIES.map((x) => <option key={x}>{x}</option>)}</Select></Field>
        <Field label="Primary attribute"><Select value={d.attr} onChange={(e) => set('attr', e.target.value as Attr)}>{ATTRS.map((a) => <option key={a} value={a}>{a} · {ATTR_INFO[a].name}</option>)}</Select></Field>
        <Field label="Secondary attribute"><Select value={d.secondaryAttr ?? ''} onChange={(e) => set('secondaryAttr', (e.target.value || null) as Attr | null)}><option value="">None</option>{ATTRS.map((a) => <option key={a} value={a}>{a}</option>)}</Select></Field>
        <Field label="Estimated minutes"><Input type="number" min={1} max={1440} value={d.estMinutes} onChange={(e) => set('estMinutes', Number(e.target.value))} /></Field>
        <Field label="Day"><Input type="date" value={d.questDate} onChange={(e) => set('questDate', e.target.value)} /></Field>
        <Field label="Evidence required"><Select value={d.evidenceRequired} onChange={(e) => set('evidenceRequired', e.target.value as EvidenceLevel)}>{EVIDENCE_LEVELS.map((l) => <option key={l} value={l}>{EVIDENCE_LABEL[l]}</option>)}</Select></Field>
        <Field label="Deadline (optional)"><Input type="date" value={d.deadline?.slice(0, 10) ?? ''} onChange={(e) => set('deadline', e.target.value ? new Date(e.target.value + 'T23:59:00').toISOString() : null)} /></Field>
        <div className="sm:col-span-2"><Field label="Completion criteria (one per line)"><Textarea value={criteria} onChange={(e) => setCriteria(e.target.value)} /></Field></div>
        <div className="sm:col-span-2"><Field label="What larger objective does this advance?"><Input value={d.contributesTo ?? ''} onChange={(e) => set('contributesTo', e.target.value)} /></Field></div>
        <label className="flex items-center gap-2 text-[13px] text-silver"><input type="checkbox" checked={!!d.mandatory} onChange={(e) => set('mandatory', e.target.checked)} className="accent-[var(--color-ice)]" />Mandatory</label>
        <div className="flex items-center justify-end gap-3 sm:col-span-1">
          <span className="font-mono text-[12px] text-smoke">~{est.total} XP</span>
          <Button tone="primary" disabled={busy || !d.title.trim() || d.estMinutes < 1} onClick={save}><Shield size={13} />Create</Button>
        </div>
      </div>
    </Dialog>
  )
}
