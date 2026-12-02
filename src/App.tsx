import type { Session } from '@supabase/supabase-js'
import { motion } from 'motion/react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import type { Backend } from './data/backend'
import { cloudBackend, cloudConfigured, localBackend, supabase } from './data/connect'
import { SystemProvider, useSystem } from './data/store'
import { Silk } from './fx/Silk'
import { Academic } from './pages/Academic'
import { Admin } from './pages/Admin'
import { Analytics } from './pages/Analytics'
import { Archive } from './pages/Archive'
import { Campaigns } from './pages/Campaigns'
import { Dashboard } from './pages/Dashboard'
import { Missions } from './pages/Missions'
import { Onboarding } from './pages/Onboarding'
import { Settings } from './pages/Settings'
import { Skills } from './pages/Skills'
import { Status } from './pages/Status'
import { Button, Field, Input, Panel, SysLabel } from './ui/kit'
import { Shell } from './ui/Shell'
import { SpectacleLayer, Toasts } from './ui/Spectacle'

function Backdrop({ children }: { children: ReactNode }) {
  return (
    <div className="relative grid min-h-dvh place-items-center px-4 py-10">
      <div className="fixed inset-0 -z-10 opacity-60"><Silk /></div>
      <div className="fixed inset-0 -z-10 bg-gradient-to-b from-void/20 via-void/60 to-void" />
      {children}
    </div>
  )
}

function Splash({ text, error }: { text: string; error?: string | null }) {
  return (
    <Backdrop>
      <div className="text-center">
        <motion.div className="font-mono text-[12px] tracking-[0.5em] text-ice glow-ice" animate={{ opacity: [0.4, 1, 0.4] }} transition={{ duration: 2, repeat: Infinity }}>SYSTEM</motion.div>
        <div className="mt-4 sys-label">{text}</div>
        {error && <p className="mx-auto mt-4 max-w-sm text-[13px] text-ember">{error}</p>}
      </div>
    </Backdrop>
  )
}

function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    setBusy(true); setMsg(null)
    const auth = supabase().auth
    const { error, data } = mode === 'in'
      ? await auth.signInWithPassword({ email, password })
      : await auth.signUp({ email, password })
    setBusy(false)
    if (error) setMsg(error.message)
    else if (mode === 'up' && !data.session) setMsg('Check your email to confirm the account, then sign in.')
  }
  const magic = async () => {
    setBusy(true); setMsg(null)
    const { error } = await supabase().auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin, shouldCreateUser: false } })
    setBusy(false)
    setMsg(error ? error.message : 'Sign-in link sent. Open it on this device.')
  }
  return (
    <Backdrop>
      <Panel className="w-full max-w-sm p-6">
        <div className="font-mono text-[11px] tracking-[0.5em] text-ice glow-ice">SYSTEM</div>
        <h1 className="mt-3 font-display text-[32px] leading-none text-ink">{mode === 'in' ? 'Authenticate' : 'Register player'}</h1>
        <form className="mt-6 space-y-4" onSubmit={(e) => { e.preventDefault(); submit() }}>
          <Field label="Email"><Input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
          <Field label="Password"><Input type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required /></Field>
          <Button tone="primary" className="w-full" disabled={busy}>{mode === 'in' ? 'Sign in' : 'Create account'}</Button>
        </form>
        <div className="mt-4 flex justify-between">
          <Button tone="quiet" className="!px-0" disabled={busy || !email} onClick={magic}>Email me a link</Button>
          <Button tone="quiet" className="!px-0" onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>{mode === 'in' ? 'Create account' : 'Have an account'}</Button>
        </div>
        {msg && <p className="mt-4 text-[13px] text-silver">{msg}</p>}
      </Panel>
    </Backdrop>
  )
}

function Inside() {
  const { state, error } = useSystem()
  if (!state) return <Splash text="Synchronising" error={error} />
  if (!state.profile.onboarded_at) return <><Onboarding /><SpectacleLayer /><Toasts /></>
  return (
    <Shell>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/missions" element={<Missions />} />
        <Route path="/status" element={<Status />} />
        <Route path="/campaigns" element={<Campaigns />} />
        <Route path="/academic" element={<Academic />} />
        <Route path="/skills/:tree?" element={<Skills />} />
        <Route path="/archive" element={<Archive />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/analytics" element={<Analytics />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Shell>
  )
}

function Cloud() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  useEffect(() => {
    const auth = supabase().auth
    auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])
  const userId = session?.user.id
  const backend = useMemo(() => (userId ? cloudBackend() : null), [userId])
  if (session === undefined) return <Splash text="Connecting" />
  if (!session || !backend) return <Login />
  return <SystemProvider key={userId} backend={backend}><Inside /></SystemProvider>
}

const LOCAL_FLAG = 'system-local-preview'

function readFlag() {
  try { return localStorage.getItem(LOCAL_FLAG) === '1' } catch { return false }
}

function Local() {
  const [chosen, setChosen] = useState(readFlag)
  const [backend, setBackend] = useState<Backend | null>(null)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    if (!chosen) return
    localBackend().then(setBackend).catch((e) => setErr(String(e?.message ?? e)))
  }, [chosen])
  if (!chosen) {
    return (
      <Backdrop>
        <Panel className="w-full max-w-md p-6">
          <SysLabel className="text-gold">Cloud sync not configured</SysLabel>
          <h1 className="mt-2 font-display text-[30px] leading-tight text-ink">No database connected yet</h1>
          <p className="mt-3 text-[13.5px] leading-relaxed text-silver">Add your Supabase URL and anon key to <code className="text-ink">.env.local</code> to get login and cross-device sync. Until then you can run a local preview: the same database logic, but data stays in this browser and is not synced or backed up.</p>
          <Button tone="gold" className="mt-6" onClick={() => { try { localStorage.setItem(LOCAL_FLAG, '1') } catch { /* private mode */ } setChosen(true) }}>Start local preview</Button>
        </Panel>
      </Backdrop>
    )
  }
  if (!backend) return <Splash text="Booting local database" error={err} />
  return <SystemProvider backend={backend}><Inside /></SystemProvider>
}

export default function App() {
  return cloudConfigured ? <Cloud /> : <Local />
}
