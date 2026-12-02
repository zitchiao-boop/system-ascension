import { motion } from 'motion/react'

export interface Series { key: string; label: string; color: string }

export function Bars({ data, series, height = 160, format = (v: number) => String(Math.round(v)) }: {
  data: { label: string }[]
  series: Series[]
  height?: number
  format?: (v: number) => string
}) {
  const val = (d: { label: string }, k: string) => Number((d as unknown as Record<string, unknown>)[k] ?? 0)
  const totals = data.map((d) => series.reduce((s, x) => s + val(d, x.key), 0))
  const max = Math.max(1, ...totals)
  const every = Math.ceil(data.length / 12)
  return (
    <div>
      <div className="flex items-end gap-[3px]" style={{ height }} role="img" aria-label={series.map((s) => s.label).join(', ') + ' by period'}>
        {data.map((d, i) => (
          <div key={i} className="group relative flex h-full min-w-0 flex-1 flex-col justify-end">
            <div className="pointer-events-none absolute -top-1 left-1/2 z-10 hidden -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-[2px] border border-white/10 bg-obsidian px-2 py-1 font-mono text-[10.5px] text-ink group-hover:block">
              {d.label}: {series.map((s) => `${s.label} ${format(val(d, s.key))}`).join(' · ')}
            </div>
            {series.map((s) => {
              const v = val(d, s.key)
              return v > 0 ? (
                <motion.div key={s.key} className="w-full first:rounded-t-[1px]" style={{ background: s.color }}
                  initial={{ height: 0 }} animate={{ height: `${(v / max) * 100}%` }} transition={{ duration: 0.6, delay: i * 0.01, ease: [0.16, 1, 0.3, 1] }} />
              ) : null
            })}
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-[3px]">
        {data.map((d, i) => <div key={i} className="min-w-0 flex-1 truncate text-center font-mono text-[9px] text-smoke">{i % every === 0 ? d.label : ''}</div>)}
      </div>
      {series.length > 1 && (
        <div className="mt-2 flex flex-wrap gap-3">
          {series.map((s) => <span key={s.key} className="inline-flex items-center gap-1.5 font-mono text-[10.5px] text-smoke"><span className="h-2 w-2 rounded-[1px]" style={{ background: s.color }} />{s.label}</span>)}
        </div>
      )}
    </div>
  )
}
