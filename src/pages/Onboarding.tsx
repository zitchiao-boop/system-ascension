import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useState } from 'react'
import { friendly } from '../data/backend'
import { useSystem } from '../data/store'
import { ATTRS, ATTR_INFO, type Attr, type PlayerContext } from '../domain/types'
import { Silk } from '../fx/Silk'
import { hasLocalProfile, onboardingProfile } from '../profile'
import { Button, Field, Input, Panel, SysLabel, Textarea, cx } from '../ui/kit'

const LINES = [
  'Scanning host…',
  'Neural interface: stable.',
  'Player candidate identified.',
  'Evaluating eligibility…',
  'Eligibility confirmed.',
  'You have been granted the System.',
]

const SUGGESTED = onboardingProfile.suggested
const UNITS = onboardingProfile.units

function Boot({ onDone }: { onDone: () => void }) {
  const [n, setN] = useState(0)
  const reduce = useReducedMotion()
  useEffect(() => {
    if (reduce) { setN(LINES.length); return }
    if (n >= LINES.length) return
    const t = setTimeout(() => setN((x) => x + 1), n === LINES.length - 1 ? 900 : 520)
    return () => clearTimeout(t)
  }, [n, reduce])
  return (
    <div className="mx-auto flex min-h-[70dvh] max-w-xl flex-col justify-center">
      <motion.div className="font-mono text-[12px] tracking-[0.5em] text-ice glow-ice" initial={{ opacity: 0, letterSpacing: '1em' }} animate={{ opacity: 1, letterSpacing: '0.5em' }} transition={{ duration: 1.2 }}>SYSTEM</motion.div>
      <div className="mt-8 space-y-2 font-mono text-[13px]">
        {LINES.slice(0, n).map((l, i) => (
          <motion.div key={l} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} className={i === LINES.length - 1 ? 'text-[16px] text-ink glow-ice' : 'text-smoke'}>
            <span className="text-ice">›</span> {l}
          </motion.div>
        ))}
      </div>
      <AnimatePresence>
        {n >= LINES.length && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="mt-10">
            <p className="mb-5 max-w-md text-[14px] leading-relaxed text-silver">The System measures real effort and real results. It will be honest with you. It will not flatter you. Do you accept?</p>
            <Button tone="primary" onClick={onDone}>Accept</Button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function Onboarding() {
  const { act, busy, pushSpectacle, backend, toast } = useSystem()
  const [step, setStep] = useState(0)
  const [name, setName] = useState('')
  const [ctx, setCtx] = useState<PlayerContext>(onboardingProfile.context)
  const [scores, setScores] = useState<Record<Attr, number>>(() => Object.fromEntries(ATTRS.map((a) => [a, SUGGESTED[a].score])) as Record<Attr, number>)
  const [wam, setWam] = useState(onboardingProfile.wam ?? 0)
  const [wc, setWc] = useState<number | ''>(onboardingProfile.weightedCredits ?? '')
  const [units, setUnits] = useState(() => new Set(UNITS.map((u) => u.code)))
  const set = <K extends keyof PlayerContext>(k: K, v: PlayerContext[K]) => setCtx((c) => ({ ...c, [k]: v }))

  const finish = async () => {
    try {
      for (const u of UNITS.filter((x) => units.has(x.code))) {
        await backend.call('upsert_unit', { p: { code: u.code, status: u.status, semester: u.semester, creditPoints: 6 } })
      }
      await act('complete_onboarding', {
        p: {
          displayName: name || 'Player', context: ctx, baselines: scores,
          baselineReasons: Object.fromEntries(ATTRS.map((a) => [a, scores[a] === SUGGESTED[a].score ? SUGGESTED[a].why : 'Self-assessed at onboarding'])),
          wamBaseline: wc === '' ? null : { wam, weightedCredits: wc, verified: false, note: 'Entered at onboarding' },
        },
      })
      pushSpectacle({ kind: 'achievement', key: 'awakened', title: 'The Awakened', hidden: false })
    } catch (e) {
      toast(friendly(e), 'error')
    }
  }

  return (
    <div className="relative min-h-dvh px-4 py-10">
      <div className="fixed inset-0 -z-10 opacity-60"><Silk /></div>
      <div className="fixed inset-0 -z-10 bg-gradient-to-b from-void/30 via-void/60 to-void" />
      {step === 0 && <Boot onDone={() => setStep(1)} />}
      {step > 0 && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mx-auto max-w-2xl space-y-5">
          <div>
            <SysLabel className="text-ice">Initialisation · {step} / 3</SysLabel>
            <h1 className="mt-1 font-display text-[36px] leading-none text-ink">{['', 'Player registration', 'Baseline assessment', 'Campaign I: The Final Semester'][step]}</h1>
          </div>

          {step === 1 && (
            <Panel className="grid gap-4 p-5 sm:grid-cols-2">
              <p className="text-[12.5px] text-smoke sm:col-span-2">{hasLocalProfile ? 'Prefilled from your local profile file. Correct anything that is wrong.' : 'Tell the System who you are.'} All of it stays editable in Settings.</p>
              <Field label="Name the System will use"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Player" autoFocus /></Field>
              <Field label="Age"><Input type="number" value={ctx.age ?? ''} onChange={(e) => set('age', Number(e.target.value))} /></Field>
              <Field label="Location"><Input value={ctx.location ?? ''} onChange={(e) => set('location', e.target.value)} /></Field>
              <Field label="Citizenship"><Input value={ctx.citizenship ?? ''} onChange={(e) => set('citizenship', e.target.value)} /></Field>
              <div className="sm:col-span-2"><Field label="Degree"><Input value={ctx.degree ?? ''} onChange={(e) => set('degree', e.target.value)} /></Field></div>
              <Field label="Expected completion"><Input value={ctx.expectedCompletion ?? ''} onChange={(e) => set('expectedCompletion', e.target.value)} /></Field>
              <Field label="Target WAM"><Input type="number" value={ctx.targetWam ?? 70} onChange={(e) => set('targetWam', Number(e.target.value))} /></Field>
              <div className="sm:col-span-2"><Field label="Aspirations"><Textarea value={ctx.aspirations ?? ''} onChange={(e) => set('aspirations', e.target.value)} /></Field></div>
              <div className="sm:col-span-2"><Field label="Current commitments"><Textarea value={ctx.constraints ?? ''} onChange={(e) => set('constraints', e.target.value)} /></Field></div>
            </Panel>
          )}

          {step === 2 && (
            <Panel className="divide-y divide-white/[0.05]">
              <p className="p-4 text-[12.5px] text-smoke">Rate each attribute 1 to 5 as it is today. This only sets your starting attribute levels; your rank still starts at E. Suggested values are marked with a dot and are deliberately conservative.</p>
              {ATTRS.map((a) => (
                <div key={a} className="grid gap-3 p-4 sm:grid-cols-[1fr_220px] sm:items-center">
                  <div>
                    <div className="text-[14px] text-ink"><span className="font-mono text-ice">{a}</span> · {ATTR_INFO[a].name}</div>
                    <div className="mt-0.5 text-[12px] text-smoke">{SUGGESTED[a].why}</div>
                  </div>
                  <div className="grid grid-cols-5 gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button key={n} onClick={() => setScores((s) => ({ ...s, [a]: n }))} aria-pressed={scores[a] === n} aria-label={`${a} ${n}`}
                        className={cx('focus-ring relative h-9 rounded-[3px] border font-mono text-[13px]', scores[a] === n ? 'border-ice bg-ice-soft text-ice' : 'border-white/10 text-smoke hover:border-white/25')}>
                        {n}{SUGGESTED[a].score === n && <span className="absolute -top-1 right-0.5 text-[8px] text-gold">●</span>}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </Panel>
          )}

          {step === 3 && (
            <Panel className="space-y-5 p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="WAM so far" hint="Check it against your official transcript."><Input type="number" step={0.001} value={wam} onChange={(e) => setWam(Number(e.target.value))} /></Field>
                <Field label="Weighted credit points so far" hint="Credit points x weighting (level 1 units count half). Leave blank if unsure: the forecast waits until you add it."><Input type="number" step={0.5} value={wc} onChange={(e) => setWc(e.target.value === '' ? '' : Number(e.target.value))} /></Field>
              </div>
              <div>
                <SysLabel>Remaining units to track</SysLabel>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {UNITS.map((u) => (
                    <label key={u.code} className={cx('flex cursor-pointer items-center gap-3 rounded-[3px] border px-3 py-2.5', units.has(u.code) ? 'border-ice/40 bg-ice-soft' : 'border-white/10')}>
                      <input type="checkbox" className="accent-[var(--color-ice)]" checked={units.has(u.code)} onChange={() => setUnits((s) => { const n = new Set(s); if (n.has(u.code)) n.delete(u.code); else n.add(u.code); return n })} />
                      <span className="font-mono text-[13px] text-ink">{u.code}</span>
                      <span className="text-[12px] text-smoke">{u.semester}</span>
                    </label>
                  ))}
                </div>
                {UNITS.length === 0 && <p className="mt-2 text-[12.5px] text-smoke">No units prefilled. Add them later in Academic Intelligence.</p>}
                <p className="mt-2 text-[12px] text-smoke">All set to 6 credit points. Add assessments and weights in Academic Intelligence.</p>
              </div>
            </Panel>
          )}

          <div className="flex justify-between">
            <Button tone="quiet" onClick={() => setStep((s) => Math.max(1, s - 1))} disabled={step === 1}>Back</Button>
            {step < 3
              ? <Button tone="primary" onClick={() => setStep((s) => s + 1)}>Continue</Button>
              : <Button tone="primary" disabled={busy} onClick={finish}>Initialise the System</Button>}
          </div>
        </motion.div>
      )}
    </div>
  )
}
