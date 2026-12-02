import { AnimatePresence, motion } from 'motion/react'
import { Activity, Archive, BookOpen, Cpu, Crosshair, GitBranch, LayoutGrid, Map, Menu, Settings, User, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router'
import { useLoaded } from '../data/store'
import { levelProgress } from '../domain/xp'
import { Silk } from '../fx/Silk'
import { Bar, RankGlyph, cx } from './kit'
import { SpectacleLayer, Toasts } from './Spectacle'

const NAV = [
  { to: '/', label: 'System Dashboard', short: 'Today', icon: LayoutGrid, mobile: true },
  { to: '/missions', label: 'Mission Centre', short: 'Missions', icon: Crosshair, mobile: true },
  { to: '/status', label: 'Player Status', short: 'Status', icon: User, mobile: true },
  { to: '/campaigns', label: 'Campaigns', short: 'Campaigns', icon: Map },
  { to: '/academic', label: 'Academic Intelligence', short: 'Academic', icon: BookOpen },
  { to: '/skills', label: 'Skill Trees', short: 'Skills', icon: GitBranch, mobile: true },
  { to: '/archive', label: 'Achievement Archive', short: 'Archive', icon: Archive },
  { to: '/admin', label: 'System Administrator', short: 'Admin', icon: Cpu },
  { to: '/analytics', label: 'Analytics', short: 'Analytics', icon: Activity },
  { to: '/settings', label: 'Settings', short: 'Settings', icon: Settings },
]

function PlayerBlock() {
  const { state } = useLoaded()
  const g = state.profile.rules.globalCurve
  const p = levelProgress(state.totalXp, g.base, g.exp)
  return (
    <div className="flex items-center gap-3">
      <RankGlyph rank={state.profile.rank} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[14px] text-ink">{state.profile.display_name}</div>
        <div className="truncate font-mono text-[10.5px] uppercase tracking-[0.12em] text-smoke">{state.profile.title ?? 'No title equipped'}</div>
        <div className="mt-1.5 flex items-center gap-2">
          <span className="font-mono text-[11px] text-ice">Lv.{p.level}</span>
          <Bar pct={p.pct} thin className="flex-1" />
        </div>
      </div>
    </div>
  )
}

export function Shell({ children }: { children: ReactNode }) {
  const { backend } = useLoaded()
  const [open, setOpen] = useState(false)
  const loc = useLocation()
  return (
    <div className="relative min-h-dvh">
      <div className="fixed inset-0 -z-10 opacity-70"><Silk /></div>
      <div className="fixed inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,oklch(0.8_0.11_225/0.07),transparent_60%)]" />
      <div className="fixed inset-0 -z-10 bg-gradient-to-b from-transparent via-void/40 to-void" />

      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[260px] flex-col border-r border-white/[0.06] bg-obsidian/70 backdrop-blur-xl lg:flex">
        <div className="px-5 pb-5 pt-6">
          <div className="font-mono text-[11px] tracking-[0.5em] text-ice glow-ice">SYSTEM</div>
          <div className="mt-0.5 sys-label text-[9px]">Personal Ascension OS</div>
        </div>
        <div className="mx-4 mb-4 rounded-[3px] border border-white/[0.06] bg-black/20 p-3"><PlayerBlock /></div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3" aria-label="Main">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'}
              className={({ isActive }) => cx('focus-ring group relative flex items-center gap-3 rounded-[3px] px-3 py-2 text-[13.5px] transition-colors',
                isActive ? 'bg-ice-soft text-ink' : 'text-smoke hover:bg-white/[0.03] hover:text-silver')}>
              {({ isActive }) => (
                <>
                  {isActive && <motion.span layoutId="nav-mark" className="absolute inset-y-1.5 left-0 w-px bg-ice shadow-[0_0_8px_var(--color-ice)]" />}
                  <n.icon size={15} strokeWidth={1.6} className={isActive ? 'text-ice' : ''} />
                  {n.label}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        {backend.mode === 'local' && (
          <div className="m-3 rounded-[3px] border border-gold/30 bg-gold-soft px-3 py-2 text-[11.5px] leading-snug text-gold">
            Local preview: data lives in this browser only and is not synced.
          </div>
        )}
      </aside>

      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/[0.06] bg-obsidian/80 px-4 py-3 backdrop-blur-xl lg:hidden">
        <div className="font-mono text-[11px] tracking-[0.45em] text-ice glow-ice">SYSTEM</div>
        <div className="flex items-center gap-2">
          {backend.mode === 'local' && <span className="rounded-[2px] border border-gold/40 px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.12em] text-gold">Local</span>}
          <button className="focus-ring grid h-9 w-9 place-items-center text-silver" onClick={() => setOpen(true)} aria-label="Open menu"><Menu size={18} /></button>
        </div>
      </header>

      <AnimatePresence>
        {open && (
          <motion.div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)}>
            <motion.div className="panel absolute inset-y-0 right-0 w-[290px] max-w-[85vw] p-4" initial={{ x: 40 }} animate={{ x: 0 }} exit={{ x: 40 }} onClick={(e) => e.stopPropagation()}>
              <div className="mb-4 flex items-center justify-between">
                <span className="sys-label">Navigation</span>
                <button className="focus-ring grid h-9 w-9 place-items-center text-silver" onClick={() => setOpen(false)} aria-label="Close menu"><X size={18} /></button>
              </div>
              <div className="mb-4 rounded-[3px] border border-white/[0.06] p-3"><PlayerBlock /></div>
              <nav className="space-y-0.5">
                {NAV.map((n) => (
                  <NavLink key={n.to} to={n.to} end={n.to === '/'} onClick={() => setOpen(false)}
                    className={({ isActive }) => cx('flex items-center gap-3 rounded-[3px] px-3 py-2.5 text-[14px]', isActive ? 'bg-ice-soft text-ink' : 'text-smoke')}>
                    <n.icon size={16} strokeWidth={1.6} />{n.label}
                  </NavLink>
                ))}
              </nav>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <main className="px-4 pb-28 pt-6 sm:px-6 lg:ml-[260px] lg:px-10 lg:pb-16 lg:pt-10">
        <motion.div key={loc.pathname.split('/')[1]} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }} className="mx-auto max-w-[1180px]">
          {children}
        </motion.div>
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-white/[0.06] bg-obsidian/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden" aria-label="Quick">
        {NAV.filter((n) => n.mobile).map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => cx('flex flex-col items-center gap-1 py-2.5 font-mono text-[9.5px] uppercase tracking-[0.14em]', isActive ? 'text-ice' : 'text-smoke')}>
            <n.icon size={17} strokeWidth={1.6} />{n.short}
          </NavLink>
        ))}
      </nav>

      <SpectacleLayer />
      <Toasts />
    </div>
  )
}
