import { motion } from 'motion/react'
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'

export function cx(...xs: (string | false | null | undefined)[]) {
  return xs.filter(Boolean).join(' ')
}

export function Panel({ children, className, gold, frame = true, label, right }: { children: ReactNode; className?: string; gold?: boolean; frame?: boolean; label?: ReactNode; right?: ReactNode }) {
  return (
    <section className={cx('panel rounded-[3px]', frame && 'panel-frame', gold && 'panel-gold', className)}>
      {label !== undefined && (
        <header className="flex items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-2.5">
          <span className={cx('sys-label', gold && 'text-gold')}>{label}</span>
          {right}
        </header>
      )}
      {children}
    </section>
  )
}

export function SysLabel({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cx('sys-label', className)}>{children}</span>
}

export function Bar({ pct, gold, className, thin }: { pct: number; gold?: boolean; className?: string; thin?: boolean }) {
  const v = Math.max(0, Math.min(1, Number.isFinite(pct) ? pct : 0))
  return (
    <div className={cx('relative overflow-hidden rounded-full bg-white/[0.06]', thin ? 'h-1' : 'h-1.5', className)} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)}>
      <motion.div
        className={cx('absolute inset-y-0 left-0 rounded-full', gold ? 'bg-gold shadow-[0_0_12px_oklch(0.82_0.11_85/0.5)]' : 'bar-fill')}
        initial={{ width: 0 }}
        animate={{ width: `${v * 100}%` }}
        transition={{ type: 'spring', stiffness: 60, damping: 18 }}
      />
    </div>
  )
}

type BtnTone = 'primary' | 'ghost' | 'danger' | 'gold' | 'quiet'

export function Button({ tone = 'ghost', className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: BtnTone }) {
  const tones: Record<BtnTone, string> = {
    primary: 'border-ice/50 bg-ice-soft text-ice hover:bg-ice/20 hover:border-ice',
    ghost: 'border-white/10 bg-white/[0.03] text-silver hover:border-white/25 hover:text-ink',
    danger: 'border-ember/40 bg-ember-soft text-ember hover:border-ember',
    gold: 'border-gold/50 bg-gold-soft text-gold hover:border-gold',
    quiet: 'border-transparent bg-transparent text-smoke hover:text-ink',
  }
  return (
    <button
      {...rest}
      className={cx(
        'focus-ring inline-flex min-h-9 items-center justify-center gap-2 rounded-[3px] border px-3.5 font-mono text-[11.5px] uppercase tracking-[0.12em] transition-colors disabled:cursor-not-allowed disabled:opacity-40',
        tones[tone], className,
      )}
    >
      {children}
    </button>
  )
}

const fieldCls = 'focus-ring w-full rounded-[3px] border border-white/10 bg-black/30 px-3 py-2 text-[14px] text-ink placeholder:text-smoke/60 focus:border-ice/60'

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="sys-label block">{label}</span>
      {children}
      {hint && <span className="block text-[12px] leading-snug text-smoke">{hint}</span>}
    </label>
  )
}

export function Input(p: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cx(fieldCls, p.className)} />
}

export function Textarea(p: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...p} className={cx(fieldCls, 'min-h-20', p.className)} />
}

export function Select({ children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} className={cx(fieldCls, 'appearance-none bg-[length:10px] pr-8', p.className)}>{children}</select>
}

export function Chip({ children, tone = 'plain', className }: { children: ReactNode; tone?: 'plain' | 'ice' | 'gold' | 'ember' | 'jade'; className?: string }) {
  const tones = {
    plain: 'border-white/10 text-smoke',
    ice: 'border-ice/40 text-ice bg-ice-soft',
    gold: 'border-gold/40 text-gold bg-gold-soft',
    ember: 'border-ember/40 text-ember bg-ember-soft',
    jade: 'border-jade/40 text-jade bg-jade-soft',
  }
  return <span className={cx('inline-flex items-center gap-1 rounded-[2px] border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em]', tones[tone], className)}>{children}</span>
}

export function RankGlyph({ rank, size = 'md' }: { rank: string; size?: 'sm' | 'md' | 'lg' }) {
  const s = { sm: 'h-7 w-7 text-[12px]', md: 'h-11 w-11 text-[17px]', lg: 'h-20 w-20 text-[34px]' }[size]
  const legendary = rank.startsWith('S')
  return (
    <div className={cx('relative grid shrink-0 place-items-center font-display italic', s, legendary ? 'text-gold glow-gold' : 'text-ice glow-ice')}>
      <svg viewBox="0 0 40 40" className="absolute inset-0 h-full w-full" aria-hidden>
        <polygon points="20,1.5 38.5,20 20,38.5 1.5,20" fill="none" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1" />
        <polygon points="20,6 34,20 20,34 6,20" fill="currentColor" fillOpacity="0.06" stroke="currentColor" strokeOpacity="0.2" strokeWidth="0.75" />
      </svg>
      <span className="relative">{rank}</span>
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="px-4 py-8 text-center text-[13px] text-smoke">{children}</div>
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'ice' | 'gold' | 'ember' }) {
  return (
    <div className="min-w-0">
      <SysLabel>{label}</SysLabel>
      <div className={cx('mt-1 font-mono text-[22px] leading-none tabular-nums text-ink', tone === 'ice' && 'text-ice', tone === 'gold' && 'text-gold', tone === 'ember' && 'text-ember')}>{value}</div>
      {sub && <div className="mt-1 truncate text-[12px] text-smoke">{sub}</div>}
    </div>
  )
}

export function PageTitle({ kicker, title, children }: { kicker: string; title: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <SysLabel className="text-ice/80">{kicker}</SysLabel>
        <h1 className="mt-1 font-display text-[34px] leading-none text-ink sm:text-[42px]">{title}</h1>
      </div>
      {children}
    </div>
  )
}
