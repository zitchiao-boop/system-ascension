import { Link } from 'react-router'
import { useLoaded } from '../data/store'
import { CAMPAIGNS } from '../domain/campaigns'
import { skillStatuses } from '../domain/skills'
import { wamForecast } from '../domain/wam'
import { Bar, Chip, PageTitle, Panel, SysLabel } from '../ui/kit'

export function Campaigns() {
  const { state } = useLoaded()
  const status = skillStatuses(state.skillNodes, state.skillProgress)
  const wam = wamForecast(state.profile.wam_baseline, state.units, state.assessments, state.profile.context.targetWam ?? 70)
  const minutes = (id: string) => state.quests.filter((q) => q.campaign_id === id && (q.status === 'completed' || q.status === 'partial'))
    .reduce((s, q) => s + q.est_minutes * (q.completion?.fraction ?? 1), 0)

  return (
    <div>
      <PageTitle kicker="Main Story" title="Campaigns" />
      <div className="grid gap-4 md:grid-cols-2">
        {CAMPAIGNS.map((c) => {
          const nodes = c.tree ? state.skillNodes.filter((n) => n.tree === c.tree) : []
          const done = nodes.filter((n) => ['completed', 'mastered'].includes(status.get(n.id)!)).length
          const pct = c.id === 'final-semester'
            ? (state.units.length ? state.units.filter((u) => u.status === 'completed').length / state.units.length : 0)
            : nodes.length ? done / nodes.length : 0
          const legendary = c.id === 'wealth'
          return (
            <Panel key={c.id} gold={legendary} className="flex flex-col">
              <div className="flex-1 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <SysLabel className={legendary ? 'text-gold' : 'text-ice/80'}>Campaign {c.numeral}</SysLabel>
                    <h2 className="mt-1 font-display text-[28px] leading-tight text-ink">{c.title}</h2>
                  </div>
                  <Chip tone={c.module === 'built' ? 'jade' : c.module === 'partial' ? 'ice' : 'plain'}>{c.module === 'built' ? 'Live' : c.module === 'partial' ? 'Partly live' : 'Roadmap'}</Chip>
                </div>
                <p className="mt-2 text-[13.5px] leading-relaxed text-silver">{c.objective}</p>
                <div className="mt-4 rounded-[3px] border border-white/[0.06] bg-black/20 p-3">
                  <SysLabel className={legendary ? 'text-gold' : 'text-ember/90'}>{legendary ? 'Legendary boss' : 'Final boss'}</SysLabel>
                  <div className="mt-1 text-[13px] text-ink">{c.boss}</div>
                </div>
                <p className="mt-3 text-[12px] text-smoke">{c.moduleNote}</p>
              </div>
              <div className="space-y-2 border-t border-white/[0.06] px-5 py-3.5">
                <div className="flex justify-between font-mono text-[11px] text-smoke">
                  <span>{c.id === 'final-semester' ? (wam.current !== null ? `WAM ${wam.current.toFixed(2)} → target ${state.profile.context.targetWam ?? 70}` : 'No WAM data yet') : nodes.length ? `${done} / ${nodes.length} skills completed` : 'No tracked progress yet'}</span>
                  <span>{Math.round(minutes(c.id) / 60 * 10) / 10} h invested</span>
                </div>
                <Bar pct={pct} thin gold={legendary} />
                <div className="flex gap-4 pt-1">
                  {c.id === 'final-semester' && <Link to="/academic" className="sys-label text-ice hover:text-ink">Academic Intelligence ›</Link>}
                  {c.tree && <Link to={`/skills/${c.tree}`} className="sys-label text-ice hover:text-ink">Skill tree ›</Link>}
                </div>
              </div>
            </Panel>
          )
        })}
      </div>
    </div>
  )
}
