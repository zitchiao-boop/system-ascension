import { Download, LogOut } from 'lucide-react'
import { useState } from 'react'
import { aiConfig, aiStatus, DEFAULT_LOCAL_MODEL } from '../ai/client'
import { supabase, wipeLocal } from '../data/connect'
import { download, toCsv } from '../data/export'
import { useLoaded } from '../data/store'
import { rulesSchema, type PlayerContext } from '../domain/types'
import { Button, Field, Input, PageTitle, Panel, Select, Textarea } from '../ui/kit'

export function Settings() {
  const { state, backend, act, busy, toast } = useLoaded()
  const p = state.profile
  const [name, setName] = useState(p.display_name)
  const [tz, setTz] = useState(p.timezone)
  const [ctx, setCtx] = useState<PlayerContext>(p.context)
  const [rules, setRules] = useState(JSON.stringify(p.rules, null, 2))
  const [rulesErr, setRulesErr] = useState<string | null>(null)
  const set = <K extends keyof PlayerContext>(k: K, v: PlayerContext[K]) => setCtx((c) => ({ ...c, [k]: v }))
  const initialAi = aiConfig(p)
  const [aiProvider, setAiProvider] = useState(initialAi.provider)
  const [aiUrl, setAiUrl] = useState(initialAi.url)
  const [aiModel, setAiModel] = useState(initialAi.model)
  const [aiTest, setAiTest] = useState<string | null>(null)
  const [dossier, setDossier] = useState(p.dossier ?? '')
  const dossierMax = 16000
  const saveDossier = async () => {
    try { await act('update_profile', { p: { dossier: dossier.trim() } }); toast('Dossier saved. The System reads it before every briefing.') } catch { return }
  }
  const saveAi = async () => {
    try { await act('update_profile', { p: { context: { ...state.profile.context, ai: { provider: aiProvider, url: aiUrl.trim().replace(/\/+$/, ''), model: aiModel.trim() || DEFAULT_LOCAL_MODEL } } } }); toast('AI provider saved. It applies on all your devices.') } catch { return }
  }
  const testAi = async () => {
    setAiTest('Testing…')
    const s = await aiStatus({ provider: aiProvider, url: aiUrl.trim().replace(/\/+$/, ''), model: aiModel.trim() || DEFAULT_LOCAL_MODEL })
    if (!s) setAiTest('No response.')
    else if (s.kind === 'local') setAiTest(s.reachable && s.hasModel ? `Connected. ${s.model} is ready.` : s.error ?? 'Not ready.')
    else setAiTest(s.provider === 'none' ? 'No AI key is set on the server.' : `Server provider: ${s.provider} (${s.model}).`)
  }

  const saveProfile = async () => {
    try { await act('update_profile', { p: { displayName: name, timezone: tz, context: { ...ctx, ai: state.profile.context.ai } } }); toast('Profile saved.') } catch { return }
  }
  const saveRules = async () => {
    let parsed: unknown
    try { parsed = JSON.parse(rules) } catch { setRulesErr('Not valid JSON.'); return }
    const r = rulesSchema.safeParse(parsed)
    if (!r.success) { setRulesErr(r.error.issues.slice(0, 3).map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')); return }
    setRulesErr(null)
    try { await act('set_rules', { p_rules: r.data }); toast('Rules updated. The change is logged in your progression ledger.') } catch { return }
  }
  const resetRules = async () => {
    const d = await backend.call('default_rules')
    setRules(JSON.stringify(d, null, 2))
  }
  const exportJson = async () => {
    const data = await backend.call('export_all')
    download(`system-export-${state.today}.json`, JSON.stringify(data, null, 2), 'application/json')
  }
  const exportCsv = async () => {
    const data = await backend.call<{ quests: Record<string, unknown>[]; events: Record<string, unknown>[] }>('export_all')
    download(`system-quests-${state.today}.csv`, toCsv(data.quests), 'text/csv')
    download(`system-events-${state.today}.csv`, toCsv(data.events), 'text/csv')
  }

  return (
    <div className="space-y-5">
      <PageTitle kicker="Settings" title="Configuration" />
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel label="Player profile">
          <div className="grid gap-4 p-4 sm:grid-cols-2">
            <Field label="Display name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
            <Field label="Timezone" hint="Decides when your day starts."><Input value={tz} onChange={(e) => setTz(e.target.value)} /></Field>
            <Field label="Age"><Input type="number" value={ctx.age ?? ''} onChange={(e) => set('age', e.target.value ? Number(e.target.value) : undefined)} /></Field>
            <Field label="Location"><Input value={ctx.location ?? ''} onChange={(e) => set('location', e.target.value)} /></Field>
            <Field label="Citizenship"><Input value={ctx.citizenship ?? ''} onChange={(e) => set('citizenship', e.target.value)} /></Field>
            <Field label="Degree"><Input value={ctx.degree ?? ''} onChange={(e) => set('degree', e.target.value)} /></Field>
            <Field label="Expected completion"><Input value={ctx.expectedCompletion ?? ''} onChange={(e) => set('expectedCompletion', e.target.value)} /></Field>
            <Field label="Target WAM"><Input type="number" value={ctx.targetWam ?? 70} onChange={(e) => set('targetWam', Number(e.target.value))} /></Field>
            <div className="sm:col-span-2"><Field label="Aspirations"><Textarea value={ctx.aspirations ?? ''} onChange={(e) => set('aspirations', e.target.value)} /></Field></div>
            <div className="sm:col-span-2"><Field label="Constraints and fixed commitments"><Textarea value={ctx.constraints ?? ''} onChange={(e) => set('constraints', e.target.value)} /></Field></div>
            <div className="flex justify-end sm:col-span-2"><Button tone="primary" disabled={busy} onClick={saveProfile}>Save profile</Button></div>
          </div>
        </Panel>

        <div className="space-y-5">
          <Panel label="Data">
            <div className="space-y-3 p-4">
              <p className="text-[13px] text-smoke">{backend.mode === 'cloud' ? 'Your data lives in your Supabase database, synced across devices. Export regularly as an extra backup.' : 'Local preview: data lives only in this browser. Export before clearing site data.'}</p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={exportJson}><Download size={13} />Full backup (JSON)</Button>
                <Button onClick={exportCsv}><Download size={13} />Quests + ledger (CSV)</Button>
              </div>
            </div>
          </Panel>
          <Panel label="Session">
            <div className="flex flex-wrap gap-2 p-4">
              {backend.mode === 'cloud'
                ? <Button onClick={async () => { await supabase().auth.signOut(); location.reload() }}><LogOut size={13} />Sign out</Button>
                : <Button tone="danger" onClick={async () => { if (window.confirm('Erase all local preview data in this browser? This cannot be undone.')) { await wipeLocal(); location.reload() } }}>Erase local preview data</Button>}
            </div>
          </Panel>
        </div>

        <Panel label="Dossier" className="lg:col-span-2">
          <div className="space-y-3 p-4">
            <p className="text-[13px] text-smoke">Everything the System should know about you: weekly schedule, deadlines, goals, health, money, and what has or has not worked. It is sent with every AI briefing and debrief, so keep it current.</p>
            <Textarea value={dossier} onChange={(e) => setDossier(e.target.value)} maxLength={dossierMax} spellCheck className="min-h-[360px] font-mono !text-[12.5px] leading-relaxed" placeholder={'## Weekly schedule\n## Deadlines\n## Goals\n## Weaknesses and what works'} />
            <div className="flex flex-wrap items-center justify-end gap-3">
              <span className={dossier.length > dossierMax * 0.9 ? 'text-[12px] text-ember' : 'text-[12px] text-smoke'}>{dossier.length.toLocaleString()} / {dossierMax.toLocaleString()}</span>
              <Button tone="primary" disabled={busy || dossier.trim() === (p.dossier ?? '').trim()} onClick={saveDossier}>Save dossier</Button>
            </div>
          </div>
        </Panel>

        <Panel label="AI provider" className="lg:col-span-2">
          <div className="grid gap-4 p-4 sm:grid-cols-[200px_1fr_200px]">
            <Field label="Provider"><Select value={aiProvider} onChange={(e) => setAiProvider(e.target.value as 'server' | 'local')}>
              <option value="local">My own machine (Ollama)</option>
              <option value="server">Server (Claude API key)</option>
            </Select></Field>
            {aiProvider === 'local' ? (
              <>
                <Field label="Machine address" hint="Your Tailscale HTTPS address, e.g. https://legion.your-tailnet.ts.net"><Input value={aiUrl} onChange={(e) => setAiUrl(e.target.value)} placeholder="https://legion.example.ts.net" /></Field>
                <Field label="Model"><Input value={aiModel} onChange={(e) => setAiModel(e.target.value)} /></Field>
              </>
            ) : <p className="self-end text-[12.5px] text-smoke sm:col-span-2">Uses ANTHROPIC_API_KEY set on the server (Vercel or .env.local).</p>}
            <div className="flex flex-wrap items-center justify-end gap-3 sm:col-span-3">
              {aiTest && <span className="text-[12.5px] text-silver">{aiTest}</span>}
              <Button onClick={testAi}>Test connection</Button>
              <Button tone="primary" disabled={busy} onClick={saveAi}>Save</Button>
            </div>
          </div>
        </Panel>

        <Panel label="Rules engine (advanced)" className="lg:col-span-2">
          <div className="space-y-3 p-4">
            <p className="text-[13px] text-smoke">XP multipliers, caps, level curves, energy factors and rank requirements. Validated on save, by the app and again by the database. Every change is logged.</p>
            <Textarea value={rules} onChange={(e) => setRules(e.target.value)} spellCheck={false} className="min-h-[320px] font-mono !text-[12px]" />
            {rulesErr && <p className="text-[12.5px] text-ember">{rulesErr}</p>}
            <div className="flex justify-end gap-2">
              <Button tone="quiet" onClick={resetRules}>Load defaults</Button>
              <Button tone="primary" disabled={busy} onClick={saveRules}>Save rules</Button>
            </div>
          </div>
        </Panel>
      </div>
    </div>
  )
}
