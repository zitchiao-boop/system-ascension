import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useLoaded } from '../data/store'
import { CATEGORY_LABEL, type Category, type Quest } from '../domain/types'
import { Button, Empty, PageTitle, Select, cx } from '../ui/kit'
import { QuestCard, QuestForm } from '../ui/Quests'

const TABS = [
  { id: 'active', label: 'Active' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'history', label: 'History' },
] as const

export function Missions() {
  const { state } = useLoaded()
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('active')
  const [cat, setCat] = useState<'all' | Category>('all')
  const [creating, setCreating] = useState(false)
  const live = (q: Quest) => q.status === 'offered' || q.status === 'accepted'
  const lists: Record<typeof tab, Quest[]> = {
    active: state.quests.filter((q) => live(q) && q.quest_date <= state.today),
    upcoming: state.quests.filter((q) => live(q) && q.quest_date > state.today).sort((a, b) => a.quest_date.localeCompare(b.quest_date)),
    history: state.quests.filter((q) => !live(q)).sort((a, b) => (b.resolved_at ?? '').localeCompare(a.resolved_at ?? '')),
  }
  const shown = lists[tab].filter((q) => cat === 'all' || q.category === cat)
  return (
    <div>
      <PageTitle kicker="Mission Centre" title="Quests">
        <Button tone="primary" onClick={() => setCreating(true)}><Plus size={13} />New quest</Button>
      </PageTitle>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-[3px] border border-white/[0.08] bg-black/20 p-1" role="tablist">
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
              className={cx('focus-ring rounded-[2px] px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.12em]', tab === t.id ? 'bg-ice-soft text-ice' : 'text-smoke hover:text-silver')}>
              {t.label} <span className="opacity-60">{lists[t.id].length}</span>
            </button>
          ))}
        </div>
        <Select value={cat} onChange={(e) => setCat(e.target.value as 'all' | Category)} className="!w-auto" aria-label="Filter by category">
          <option value="all">All categories</option>
          {Object.entries(CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
      </div>
      <div className="space-y-3">
        {shown.length === 0 && <Empty>{tab === 'history' ? 'No resolved quests in the last 30 days.' : 'Nothing here.'}</Empty>}
        {shown.map((q) => <QuestCard key={q.id} q={q} />)}
      </div>
      <QuestForm open={creating} onClose={() => setCreating(false)} />
    </div>
  )
}
