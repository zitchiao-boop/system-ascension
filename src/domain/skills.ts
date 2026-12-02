import type { SkillNode, SkillProgress, SkillStatus } from './types'

export function skillStatuses(nodes: SkillNode[], progress: SkillProgress[]) {
  const byId = new Map(progress.map((p) => [p.node_id, p]))
  const done = (id: string) => {
    const s = byId.get(id)?.status
    return s === 'completed' || s === 'mastered'
  }
  const out = new Map<string, SkillStatus>()
  for (const n of nodes) {
    const p = byId.get(n.id)
    if (p) out.set(n.id, p.status)
    else out.set(n.id, n.prereqs.every(done) ? 'available' : 'locked')
  }
  return out
}

export function layoutTree(nodes: SkillNode[]) {
  const ids = new Set(nodes.map((n) => n.id))
  const depth = new Map<string, number>()
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const visit = (id: string, seen: Set<string>): number => {
    if (depth.has(id)) return depth.get(id)!
    if (seen.has(id)) return 0
    seen.add(id)
    const n = byId.get(id)!
    const local = n.prereqs.filter((p) => ids.has(p))
    const d = local.length === 0 ? 0 : Math.max(...local.map((p) => visit(p, seen))) + 1
    depth.set(id, d)
    return d
  }
  nodes.forEach((n) => visit(n.id, new Set()))
  const columns: SkillNode[][] = []
  for (const n of [...nodes].sort((a, b) => a.ord - b.ord)) {
    const d = depth.get(n.id)!
    ;(columns[d] ??= []).push(n)
  }
  const pos = new Map<string, { col: number; row: number }>()
  columns.forEach((col, c) => col.forEach((n, r) => pos.set(n.id, { col: c, row: r })))
  return { columns, pos }
}
