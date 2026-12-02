import { AnimatePresence, animate, motion, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { useSystem, type Spectacle } from '../data/store'
import { ATTR_INFO } from '../domain/types'
import { RankGlyph } from './kit'

function CountUp({ to }: { to: number }) {
  const [v, setV] = useState(0)
  const reduce = useReducedMotion()
  useEffect(() => {
    if (reduce) { setV(to); return }
    const c = animate(0, to, { duration: 1.1, ease: [0.16, 1, 0.3, 1], onUpdate: (x) => setV(Math.round(x)) })
    return () => c.stop()
  }, [to, reduce])
  return <>{v}</>
}

function Particles({ gold }: { gold?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const reduce = useReducedMotion()
  useEffect(() => {
    const c = ref.current
    if (!c || reduce) return
    const ctx = c.getContext('2d')!
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    c.width = c.clientWidth * dpr
    c.height = c.clientHeight * dpr
    ctx.scale(dpr, dpr)
    const w = c.clientWidth, h = c.clientHeight
    const ps = Array.from({ length: 70 }, () => {
      const a = Math.random() * Math.PI * 2
      const s = 0.6 + Math.random() * 2.6
      return { x: w / 2, y: h / 2, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 0.6, life: 1, r: 0.6 + Math.random() * 1.6 }
    })
    let raf = 0
    const tick = () => {
      ctx.clearRect(0, 0, w, h)
      let alive = 0
      for (const p of ps) {
        p.x += p.vx; p.y += p.vy; p.vy += 0.012; p.vx *= 0.985; p.life -= 0.009
        if (p.life <= 0) continue
        alive++
        ctx.globalAlpha = p.life
        ctx.fillStyle = gold ? 'oklch(0.86 0.11 85)' : 'oklch(0.85 0.1 225)'
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill()
      }
      if (alive) raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [gold, reduce])
  return <canvas ref={ref} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden />
}

function Body({ s }: { s: Spectacle }) {
  switch (s.kind) {
    case 'complete':
      return (
        <>
          <div className="sys-label text-ice">{s.outcome === 'partial' ? '[ Partial clear ]' : '[ Quest complete ]'}</div>
          <div className="mt-3 max-w-md text-center text-[18px] text-ink">{s.title}</div>
          <div className="mt-5 font-mono text-[44px] leading-none text-ice glow-ice tabular-nums">+<CountUp to={s.xp} /> XP</div>
          <div className="mt-4 flex flex-wrap justify-center gap-3 font-mono text-[12px] text-silver">
            {Object.entries(s.attrXp).map(([k, v]) => <span key={k}>{k} +{v}</span>)}
            {s.merit > 0 && <span className="text-gold">Merit +{s.merit}</span>}
          </div>
        </>
      )
    case 'failed':
      return (
        <>
          <div className="sys-label text-ember">[ Objective failed ]</div>
          <div className="mt-3 max-w-md text-center text-[18px] text-ink">{s.title}</div>
          <p className="mt-4 max-w-sm text-center text-[13px] text-smoke">No XP lost. A smaller recovery quest has been queued for tomorrow.</p>
        </>
      )
    case 'level':
      return (
        <>
          <div className="sys-label text-ice">[ Level up ]</div>
          <div className="mt-4 font-display text-[96px] leading-none text-ink glow-ice">{s.level}</div>
          <div className="mt-2 text-[13px] text-smoke">Global level increased.</div>
        </>
      )
    case 'attr':
      return (
        <>
          <div className="sys-label text-ice">[ Attribute increased ]</div>
          <div className="mt-4 font-mono text-[40px] text-ink">{s.attr} <span className="text-ice glow-ice">Lv.{s.level}</span></div>
          <div className="mt-2 text-[13px] text-smoke">{ATTR_INFO[s.attr].name}</div>
        </>
      )
    case 'rank':
      return (
        <>
          <div className="sys-label text-gold">[ Rank promotion ]</div>
          <div className="mt-6"><RankGlyph rank={s.rank} size="lg" /></div>
          <div className="mt-5 text-[15px] text-ink">You have been promoted to {s.rank}-Rank.</div>
        </>
      )
    case 'achievement':
      return (
        <>
          <div className="sys-label text-gold">{s.hidden ? '[ Hidden achievement unlocked ]' : '[ Achievement unlocked ]'}</div>
          <div className="mt-4 font-display text-[40px] leading-tight text-gold glow-gold">{s.title}</div>
        </>
      )
    case 'acquired':
      return (
        <>
          <div className="sys-label text-ice">[ Quests acquired ]</div>
          <div className="mt-4 font-mono text-[40px] text-ink">{s.count}</div>
          <div className="mt-2 text-[13px] text-smoke">New missions are waiting for your decision.</div>
        </>
      )
  }
}

export function SpectacleLayer() {
  const { spectacles, shiftSpectacle } = useSystem()
  const current = spectacles[0]
  const gold = current && (current.kind === 'rank' || current.kind === 'achievement')
  useEffect(() => {
    if (!current) return
    const t = setTimeout(shiftSpectacle, current.kind === 'complete' ? 2600 : 2300)
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.key === 'Enter') shiftSpectacle() }
    window.addEventListener('keydown', k)
    return () => { clearTimeout(t); window.removeEventListener('keydown', k) }
  }, [current, shiftSpectacle])
  return (
    <AnimatePresence mode="wait">
      {current && (
        <motion.div
          key={JSON.stringify(current) + spectacles.length}
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-[80] grid cursor-pointer place-items-center bg-black/70 px-4 backdrop-blur-sm"
          onClick={shiftSpectacle}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}
        >
          <Particles gold={gold} />
          <motion.div
            className={`panel panel-frame scan relative flex w-full max-w-lg flex-col items-center rounded-[3px] px-6 py-10 ${gold ? 'panel-gold' : ''}`}
            initial={{ scaleY: 0.02, scaleX: 0.6, opacity: 0 }}
            animate={{ scaleY: 1, scaleX: 1, opacity: 1 }}
            exit={{ scaleY: 0.02, opacity: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          >
            <Body s={current} />
            <div className="mt-8 sys-label text-[9.5px]">Click or press Enter to continue</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function Toasts() {
  const { toasts } = useSystem()
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[90] flex flex-col items-center gap-2 px-4 lg:bottom-6" aria-live="assertive">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div key={t.id} initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }}
            className={`panel pointer-events-auto max-w-md rounded-[3px] px-4 py-2.5 text-[13px] ${t.tone === 'error' ? 'border-ember/40 text-ember' : 'text-ink'}`}>
            <span className="sys-label mr-2">{t.tone === 'error' ? '[ Denied ]' : '[ System ]'}</span>{t.msg}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
