import { useEffect, useMemo, useState } from 'react'
import { useLoaded } from '../data/store'
import { CAMPAIGNS } from '../domain/campaigns'
import { attrTotals, bucketSize, buckets, growthRate, type History } from '../domain/trends'
import { ATTRS, ATTR_INFO } from '../domain/types'
import { Bars } from '../ui/Chart'
import { Empty, PageTitle, Panel, Stat, SysLabel, cx } from '../ui/kit'

const RANGES = [{ d: 7, l: 'Week' }, { d: 30, l: 'Month' }, { d: 90, l: 'Quarter' }, { d: 365, l: 'Year' }]
const ICE = 'oklch(0.8 0.11 225)', JADE = 'oklch(0.76 0.12 165)', GOLD = 'oklch(0.82 0.11 85)', EMBER = 'oklch(0.68 0.16 30)', STEEL = 'oklch(0.45 0.01 250)'

export function Analytics() {
  const { state, backend } = useLoaded()
  const [days, setDays] = useState(30)
  const [h, setH] = useState<History | null>(null)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    backend.call<History>('get_history', { p_days: days }).then((x) => { if (live) setH(x) }).catch((e) => { if (live) setErr(String(e.message ?? e)) })
    return () => { live = false }
  }, [backend, days, state.totalXp])

  const b = useMemo(() => (h ? buckets(h, state.today, days) : []), [h, state.today, days])
  const since = new Date(Date.parse(state.today + 'T00:00:00Z') - (days - 1) * 86400000).toISOString().slice(0, 10)
  const totals = useMemo(() => (h ? attrTotals(h, since) : {}), [h, since])
  const growth = useMemo(() => (h ? growthRate(h, state.today, days) : null), [h, state.today, days])
  const sum = (k: keyof (typeof b)[number]) => b.reduce((s, x) => s + Number(x[k]), 0)
  const resolved = sum('completed') + sum('partial') + sum('failed')
  const maxAttr = Math.max(1, ...ATTRS.map((a) => totals[a] ?? 0))
  const campaignMinutes = useMemo(() => {
    const m: Record<string, number> = {}
    for (const q of h?.quests ?? []) {
      if ((q.status === 'completed' || q.status === 'partial') && (q.resolved_at ?? '') >= since) m[q.campaign_id ?? 'other'] = (m[q.campaign_id ?? 'other'] ?? 0) + q.est_minutes * (q.completion?.fraction ?? 1)
    }
    return m
  }, [h, since])
  const fastest = growth ? ATTRS.map((a) => ({ a, d: (growth.second[a] ?? 0) - (growth.first[a] ?? 0) })).sort((x, y) => y.d - x.d) : []
  const manualCreated = (h?.quests ?? []).filter((q) => q.source === 'manual' && q.created_at >= since).length
  const unit = bucketSize(days) === 1 ? 'day' : bucketSize(days) === 7 ? 'week' : 'month'

  return (
    <div className="space-y-5">
      <PageTitle kicker="System Analytics" title="Am I actually improving?">
        <div className="flex gap-1 rounded-[3px] border border-white/[0.08] bg-black/20 p-1" role="tablist">
          {RANGES.map((r) => (
            <button key={r.d} role="tab" aria-selected={days === r.d} onClick={() => setDays(r.d)}
              className={cx('focus-ring rounded-[2px] px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.12em]', days === r.d ? 'bg-ice-soft text-ice' : 'text-smoke hover:text-silver')}>{r.l}</button>
          ))}
        </div>
      </PageTitle>
      {err && <Panel><Empty>{err}</Empty></Panel>}
      {!h && !err && <Panel><Empty>Loading history…</Empty></Panel>}
      {h && (
        <>
          <Panel className="grid grid-cols-2 gap-5 p-4 sm:grid-cols-5">
            <Stat label="XP earned" value={sum('xp')} tone="ice" />
            <Stat label="Hours invested" value={(sum('activityMinutes') / 60).toFixed(1)} sub="activity metric" />
            <Stat label="Evidenced outcomes" value={sum('outcomes')} tone="gold" sub="outcome metric" />
            <Stat label="Completion rate" value={resolved ? `${Math.round(((sum('completed') + sum('partial') * 0.5) / resolved) * 100)}%` : '–'} sub={`${sum('failed')} failed · ${sum('expired')} expired`} />
            <Stat label="Independent TEC" value={sum('independent') + sum('assisted') ? `${Math.round((sum('independent') / (sum('independent') + sum('assisted'))) * 100)}%` : '–'} sub={`${sum('independent')} solo · ${sum('assisted')} AI-assisted`} />
          </Panel>

          <div className="grid gap-5 lg:grid-cols-2">
            <Panel label={`XP per ${unit}`}><div className="p-4"><Bars data={b} series={[{ key: 'xp', label: 'XP', color: ICE }]} /></div></Panel>
            <Panel label={`Activity vs outcome per ${unit}`}>
              <div className="p-4">
                <Bars data={b.map((x) => ({ ...x, hours: x.activityMinutes / 60, out: x.outcomes }))} series={[{ key: 'hours', label: 'Hours (activity)', color: STEEL }, { key: 'out', label: 'Evidenced outcomes', color: GOLD }]} format={(v) => v.toFixed(1)} />
                <p className="mt-3 text-[12px] text-smoke">Hours are what you put in. Outcomes are artifacts, verified results, passed trials and mastered skills. Mastery is judged on outcomes.</p>
              </div>
            </Panel>
            <Panel label={`Quest outcomes per ${unit}`}>
              <div className="p-4"><Bars data={b} series={[{ key: 'completed', label: 'Completed', color: JADE }, { key: 'partial', label: 'Partial', color: GOLD }, { key: 'failed', label: 'Failed', color: EMBER }, { key: 'expired', label: 'Expired', color: STEEL }]} /></div>
            </Panel>
            <Panel label="Attribute investment">
              <div className="space-y-2.5 p-4">
                {ATTRS.map((a) => (
                  <div key={a} className="grid grid-cols-[38px_1fr_54px] items-center gap-3">
                    <span className="font-mono text-[12px] text-silver" title={ATTR_INFO[a].name}>{a}</span>
                    <div className="h-1.5 rounded-full bg-white/[0.05]"><div className={cx('h-full rounded-full', (totals[a] ?? 0) === 0 ? '' : 'bar-fill')} style={{ width: `${((totals[a] ?? 0) / maxAttr) * 100}%` }} /></div>
                    <span className={cx('text-right font-mono text-[12px]', (totals[a] ?? 0) === 0 ? 'text-ember' : 'text-ink')}>{totals[a] ?? 0}</span>
                  </div>
                ))}
                {fastest.length > 0 && fastest[0].d > 0 && <p className="pt-2 text-[12px] text-smoke">Fastest-rising: <span className="text-ice">{ATTR_INFO[fastest[0].a].name}</span> (second half vs first half of this period). Neglected: {ATTRS.filter((a) => !(totals[a] ?? 0)).map((a) => ATTR_INFO[a].name).join(', ') || 'none'}.</p>}
              </div>
            </Panel>
            <Panel label="Time by campaign">
              <div className="space-y-2.5 p-4">
                {Object.keys(campaignMinutes).length === 0 && <p className="text-[13px] text-smoke">No completed quests in this period.</p>}
                {Object.entries(campaignMinutes).sort((x, y) => y[1] - x[1]).map(([k, v]) => {
                  const c = CAMPAIGNS.find((x) => x.id === k)
                  return (
                    <div key={k} className="flex items-center justify-between gap-3 text-[13px]">
                      <span className="text-silver">{c ? `${c.numeral}. ${c.title}` : 'Unassigned'}</span>
                      <span className="font-mono text-ink">{(v / 60).toFixed(1)} h</span>
                    </div>
                  )
                })}
              </div>
            </Panel>
            <Panel label="Planning vs executing">
              <div className="grid grid-cols-2 gap-4 p-4">
                <Stat label="Quests you created" value={manualCreated} />
                <Stat label="Quests completed" value={sum('completed')} tone={manualCreated > 0 && sum('completed') < manualCreated / 2 ? 'ember' : 'ice'} />
                <SysLabel className="col-span-2 normal-case tracking-normal text-[12px]">{manualCreated > 0 && sum('completed') < manualCreated / 2 ? 'You are creating more than you are finishing.' : 'Execution is keeping up with planning.'}</SysLabel>
              </div>
            </Panel>
          </div>
        </>
      )}
    </div>
  )
}
