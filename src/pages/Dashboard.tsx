import { motion } from 'motion/react'
import { Flame, Plus, Radar, Sparkles } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useBriefing } from '../ai/briefing'
import { useLoaded } from '../data/store'
import { analyse, attributeLevels } from '../domain/analysis'
import { dayCapacity } from '../domain/planner'
import { ProposalList } from '../ui/Proposals'
import { ATTRS, ATTR_INFO } from '../domain/types'
import { wamForecast } from '../domain/wam'
import { levelProgress, previewXp } from '../domain/xp'
import { Bar, Button, Field, Input, Panel, RankGlyph, Stat, SysLabel, Textarea, cx } from '../ui/kit'
import { QuestCard, QuestForm } from '../ui/Quests'

const NOTICE_TONE: Record<string, string> = {
  'SYSTEM NOTICE': 'text-ice', 'WEAKNESS DETECTED': 'text-ember', 'OPPORTUNITY DETECTED': 'text-jade', EMERGENCY: 'text-ember', RECOVERY: 'text-gold',
}

export function Notices({ limit = 3 }: { limit?: number }) {
  const { state } = useLoaded()
  const notices = useMemo(() => analyse(state), [state])
  if (notices.length === 0) return <div className="px-4 py-5 text-[13px] text-smoke">No bottlenecks detected from your current records.</div>
  return (
    <ul className="divide-y divide-white/[0.05]">
      {notices.slice(0, limit).map((n, i) => (
        <motion.li key={n.text} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.06 }} className="px-4 py-3.5">
          <div className={cx('font-mono text-[10.5px] tracking-[0.16em]', NOTICE_TONE[n.kind])}>[{n.kind}]</div>
          <p className="mt-1 text-[13.5px] leading-relaxed text-ink">{n.text}</p>
          <p className="mt-1 text-[12.5px] text-smoke">Recommended: {n.action}</p>
        </motion.li>
      ))}
    </ul>
  )
}

function Checkin({ onDone }: { onDone?: () => void }) {
  const { state, act, busy, toast } = useLoaded()
  const existing = state.checkins.find((c) => c.day === state.today)
  const [minutes, setMinutes] = useState(existing?.minutes ?? 240)
  const [energy, setEnergy] = useState(existing?.energy ?? 3)
  const [sleep, setSleep] = useState<string>(existing?.sleep_hours?.toString() ?? '')
  const [note, setNote] = useState(existing?.note ?? '')
  const save = async () => {
    try {
      await act('save_checkin', { p_day: state.today, p_minutes: minutes, p_energy: energy, p_sleep: sleep === '' ? null : Number(sleep), p_note: note })
      toast('Check-in recorded. Capacity calibrated.')
      onDone?.()
    } catch {
      return
    }
  }
  const factor = state.profile.rules.energyFactor[String(energy) as '3']
  return (
    <div className="space-y-4 p-4">
      <p className="text-[13.5px] text-silver">Tell the System what today really looks like. Missions are sized to fit, not to impress.</p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Free minutes today" hint="After classes, work and commitments."><Input type="number" min={0} max={1440} step={15} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} /></Field>
        <Field label="Sleep last night (h)"><Input type="number" min={0} max={24} step={0.5} value={sleep} onChange={(e) => setSleep(e.target.value)} /></Field>
      </div>
      <Field label={`Energy: ${energy} / 5`}>
        <div className="grid grid-cols-5 gap-1.5">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} onClick={() => setEnergy(n)} className={cx('focus-ring h-9 rounded-[3px] border font-mono text-[13px]', energy === n ? 'border-ice bg-ice-soft text-ice' : 'border-white/10 text-smoke hover:border-white/25')} aria-pressed={energy === n}>{n}</button>
          ))}
        </div>
      </Field>
      <Field label="Note (optional)"><Textarea value={note} onChange={(e) => setNote(e.target.value)} className="min-h-14" /></Field>
      <div className="flex items-center justify-between">
        <span className="font-mono text-[12px] text-smoke">Capacity ≈ <span className="text-ice">{Math.round(minutes * factor)} min</span></span>
        <Button tone="primary" disabled={busy} onClick={save}>{existing ? 'Update check-in' : 'Check in'}</Button>
      </div>
    </div>
  )
}

function AiMissions() {
  const { state } = useLoaded()
  const b = useBriefing()
  const brief = b.todays?.brief ?? null
  const offline = !!b.status && !b.ready
  if (brief && brief.proposals.length > 0) {
    return (
      <div className="space-y-3">
        <div className="rounded-[3px] border border-ember/25 px-3.5 py-3">
          <div className="font-mono text-[10.5px] tracking-[0.16em] text-ember">[BOTTLENECK]</div>
          <p className="mt-1 text-[13.5px] text-ink">{brief.bottleneck}</p>
        </div>
        <ProposalList key={b.todays?.at} proposals={brief.proposals} onDone={b.clearProposals} />
      </div>
    )
  }
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-2 rounded-[3px] border border-ice/25 bg-ice-soft px-3.5 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-[13px] text-ink"><Sparkles size={14} className="mr-1.5 inline text-ice" />{brief ? 'Today’s briefing is used up. Request more if you have capacity left.' : 'The System Administrator writes today’s missions from your dossier and check-in.'}</div>
        <Button tone="primary" disabled={b.loading || !b.consent || offline} onClick={b.run}>{b.loading ? 'Analysing…' : brief ? 'Request more missions' : 'Request missions'}</Button>
      </div>
      {b.loading && b.cfg.provider === 'local' && <p className="text-[12px] text-smoke">Your machine is writing missions. This can take a minute or two.</p>}
      {!b.consent && <p className="text-[12px] text-gold">AI consent is off. Turn it on in <Link to="/admin" className="text-ice">System Administrator</Link>.</p>}
      {b.consent && offline && <p className="text-[12px] text-ember">{b.status?.kind === 'local' ? b.status.error ?? 'Your machine is not ready.' : 'No AI provider is set up.'} Check <Link to="/settings" className="text-ice">Settings</Link>. Missions cannot be issued until the AI is reachable.</p>}
      {b.error && <p className="text-[12px] text-ember">{b.error}</p>}
      {!(state.profile.dossier ?? '').trim() && <p className="text-[12px] text-gold">Your dossier is empty, so missions will be generic. Fill it in <Link to="/settings" className="text-ice">Settings</Link>.</p>}
    </motion.div>
  )
}

export function Dashboard() {
  const [creating, setCreating] = useState(false)
  const [recheck, setRecheck] = useState(false)
  const { state } = useLoaded()
  const rules = state.profile.rules
  const g = levelProgress(state.totalXp, rules.globalCurve.base, rules.globalCurve.exp)
  const levels = attributeLevels(state)
  const checkin = state.checkins.find((c) => c.day === state.today)
  const plan = useMemo(() => dayCapacity(state), [state])
  const today = state.quests.filter((q) => q.quest_date <= state.today && (q.status === 'offered' || q.status === 'accepted'))
    .sort((a, b) => Number(b.mandatory) - Number(a.mandatory) || Number(b.status === 'accepted') - Number(a.status === 'accepted'))
  const doneToday = state.quests.filter((q) => q.quest_date === state.today && ['completed', 'partial', 'failed'].includes(q.status))
  const gain = today.reduce((s, q) => s + previewXp(rules, { minutes: q.est_minutes, difficulty: q.difficulty, evidence: q.evidence_required, independence: q.attr === 'TEC' ? 'independent' : 'na', attr: q.attr, secondary: q.secondary_attr, fraction: 1, repeats: 0 }).total, 0)
  const load = today.filter((q) => q.status === 'accepted' || q.mandatory).reduce((s, q) => s + q.est_minutes, 0)
  const wam = wamForecast(state.profile.wam_baseline, state.units, state.assessments, state.profile.context.targetWam ?? 70)
  const hour = new Date().getHours()
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <SysLabel className="text-ice/80">[ System ] {new Date(state.today + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</SysLabel>
          <h1 className="mt-1 font-display text-[34px] leading-none text-ink sm:text-[44px]">{greet}, {state.profile.display_name}.</h1>
        </div>
        <Button tone="primary" onClick={() => setCreating(true)}><Plus size={13} />New quest</Button>
      </div>

      <Panel className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-5 sm:gap-8">
          <div className="flex items-center gap-4">
            <RankGlyph rank={state.profile.rank} size="lg" />
            <div>
              <SysLabel>Rank {state.profile.rank} · Level</SysLabel>
              <div className="font-display text-[48px] leading-none text-ink">{g.level}</div>
            </div>
          </div>
          <div className="min-w-[200px] flex-1">
            <div className="flex justify-between font-mono text-[11px] text-smoke"><span>{Math.round(g.into)} / {Math.round(g.span)} XP</span><span>Lv.{g.level + 1}</span></div>
            <Bar pct={g.pct} className="mt-2" />
            <p className="mt-2 text-[11.5px] text-smoke">Global level counts XP earned inside the System. Your onboarding baselines only set attribute levels.</p>
          </div>
          <div className="grid grid-cols-3 gap-6">
            <Stat label="Streak" value={<span className="inline-flex items-center gap-1.5">{state.streak}<Flame size={16} className={state.streak ? 'text-gold' : 'text-smoke'} /></span>} sub="days all mandatory done" />
            <Stat label="Merit" value={state.merit} tone="gold" sub="for rewards" />
            <Stat label="Today" value={doneToday.filter((q) => q.status !== 'failed').length} sub={`resolved · ${doneToday.filter((q) => q.status === 'failed').length} failed`} />
          </div>
        </div>
      </Panel>

      <div className="grid gap-5 lg:grid-cols-[1.45fr_1fr]">
        <div className="space-y-5">
          <Panel label="Primary objective" right={<Link to="/academic" className="sys-label text-ice hover:text-ink">Campaign I ›</Link>}>
            <div className="p-4">
              <div className="text-[16px] text-ink">The Final Semester: graduate with a WAM of {state.profile.context.targetWam ?? 70}+</div>
              {wam.current === null ? (
                <p className="mt-2 text-[13px] text-smoke">No WAM baseline or completed units recorded. <Link to="/academic" className="text-ice">Add them</Link> so the System can forecast.</p>
              ) : (
                <div className="mt-3 grid grid-cols-3 gap-4">
                  <Stat label="Current WAM" value={wam.current.toFixed(2)} sub={state.profile.wam_baseline?.verified ? 'baseline verified' : 'baseline unverified'} />
                  <Stat label="Needed avg" value={wam.neededAverage?.toFixed(1) ?? '–'} tone={wam.neededAverage !== null && wam.neededAverage > 80 ? 'ember' : 'ice'} sub="across remaining units" />
                  <Stat label="Max possible" value={wam.maxAchievable?.toFixed(2) ?? '–'} sub="if every remaining unit = 100" />
                </div>
              )}
            </div>
          </Panel>

          <Panel label={`Today's missions · ${today.length}`} right={checkin && <span className="font-mono text-[11px] text-smoke">{load} / {plan.capacity} min committed</span>}>
            {checkin && <div className="px-4 pt-3"><Bar pct={plan.capacity ? load / plan.capacity : 0} thin className={load > plan.capacity ? '[&>div]:!bg-ember' : ''} /></div>}
            {!checkin ? (
              <div className="p-4 text-[13.5px] text-smoke">Check in first. The System will not issue missions without knowing your real capacity.</div>
            ) : (
              <div className="space-y-3 p-3 sm:p-4">
                {plan.slotsLeft > 0 ? <AiMissions /> : <p className="text-[12.5px] text-gold">Daily mission limit reached ({rules.maxDailyQuests}). Finish what you have.</p>}
                {load > plan.capacity && <p className="text-[12.5px] text-gold">Committed work ({load} min) exceeds today’s capacity ({plan.capacity} min). Cut scope before starting.</p>}
                {today.length === 0 && doneToday.length > 0 && <p className="py-2 text-center text-[13px] text-smoke">All accepted missions resolved. Rest is part of the programme.</p>}
                {today.map((q) => <QuestCard key={q.id} q={q} compact />)}
                {today.length > 0 && <div className="pt-1 text-right font-mono text-[11.5px] text-smoke">Clearing all: <span className="text-ice">~{gain} XP</span></div>}
              </div>
            )}
          </Panel>
        </div>

        <div className="space-y-5">
          <Panel label={checkin && !recheck ? 'Check-in recorded' : 'Daily check-in'} right={checkin && !recheck && <button className="sys-label text-ice hover:text-ink" onClick={() => setRecheck(true)}>Edit</button>}>
            {checkin && !recheck ? (
              <div className="grid grid-cols-3 gap-4 p-4">
                <Stat label="Minutes" value={checkin.minutes} />
                <Stat label="Energy" value={`${checkin.energy}/5`} />
                <Stat label="Capacity" value={plan.capacity} tone="ice" sub="min" />
              </div>
            ) : <Checkin onDone={() => setRecheck(false)} />}
          </Panel>

          <Panel label={<span className="inline-flex items-center gap-2"><Radar size={12} />Administrator analysis</span>} right={<Link to="/admin" className="sys-label text-ice hover:text-ink">Open ›</Link>}>
            <Notices />
          </Panel>

          <Panel label="Attributes" right={<Link to="/status" className="sys-label text-ice hover:text-ink">Status ›</Link>}>
            <div className="grid grid-cols-1 gap-2.5 p-4">
              {ATTRS.map((a) => {
                const p = levelProgress(state.attrXp[a] ?? 0, rules.attrCurve.base, rules.attrCurve.exp)
                return (
                  <div key={a} className="grid grid-cols-[38px_1fr_42px] items-center gap-3" title={ATTR_INFO[a].scope}>
                    <span className="font-mono text-[12px] text-silver">{a}</span>
                    <Bar pct={p.pct} thin />
                    <span className="text-right font-mono text-[12px] text-ink">Lv.{levels[a]}</span>
                  </div>
                )
              })}
            </div>
          </Panel>
        </div>
      </div>

      <QuestForm open={creating} onClose={() => setCreating(false)} />
    </div>
  )
}
