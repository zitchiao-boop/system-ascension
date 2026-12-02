# SYSTEM: Personal Ascension OS

A personal progression system in the style of a "System" interface: real quests, evidenced XP, attributes, ranks with promotion trials, campaigns, skill trees and an optional AI administrator. Every number comes from records validated by the database.

## Quick start (local preview, no accounts needed)

```bash
npm install
npm run dev
```

Open http://localhost:5173 and choose **Start local preview**. This runs the real database logic (Postgres compiled to WebAssembly, via PGlite) inside your browser. Data stays in that browser only and is not synced or backed up, so use it for trying things out.

## Real setup: login and sync across devices (Supabase)

1. Create a free project at https://supabase.com.
2. In the project, open **SQL Editor** and run these files in order, each as a new query:
   `supabase/migrations/0001_core.sql`, `0002_seed.sql`, `0003_analytics.sql`.
3. **Project Settings → API**: copy the Project URL and the `anon` public key.
4. Copy `.env.example` to `.env.local` and fill in:
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...
   ```
5. `npm run dev`, then **Create account** on the login screen.
6. After your account exists, turn off sign-ups in Supabase (**Authentication → Providers → Email → Allow new users to sign up: off**) so nobody else can register.

The anon key is designed to be public. Row Level Security and the database functions make sure each user only ever reads and changes their own rows.

## Deploying (so your phone can use it)

Deploy to Vercel (free tier):

1. Push this folder to a private GitHub repository.
2. Import it in Vercel. The framework preset is Vite.
3. Add the environment variables from `.env.local` in Vercel's project settings, plus any AI variables below.
4. In Supabase **Authentication → URL Configuration**, add your Vercel URL as the Site URL.

`api/admin.ts` becomes a serverless function. `vercel.json` routes every other path to the app.

## AI System Administrator (optional)

The rule-based engine always works. The AI layer adds briefings, bottleneck analysis and post-battle analysis. It only ever **proposes** quests: you accept them, and the database still computes all XP.

Nothing is sent until you press **Consent** on the System Administrator page. **Preview data** shows exactly what would be sent. Evidence links and notes are never included, except the note on the failed quest you ask it to analyse.

Choose the provider in **Settings → AI provider**. The choice syncs to all your devices.

**Your own machine (recommended: free and private)**

The browser talks directly to Ollama on your machine over [Tailscale](https://tailscale.com), a private network that only your own devices can join. Requests never pass through Vercel or the public internet. This works on any of your devices signed in to Tailscale, including your phone, while the machine is on.

1. On the GPU machine, install Ollama and download a model, for example `ollama pull gemma4:26b-a4b-it-qat` (16 GB; on a 16 GB GPU it runs mostly on the GPU with a little spill to system RAM). For a faster, lighter option use `qwen3.5:9b` (6.6 GB). Avoid `gpt-oss` here: it is known to break strict JSON output in Ollama.
2. Set these environment variables on that machine, then restart Ollama:
   - `OLLAMA_ORIGINS=http://localhost:5173,https://<your-app>.vercel.app` (the addresses the app runs on)
   - `OLLAMA_HOST=0.0.0.0:11434`
3. Install Tailscale on that machine and on every device you use, all signed in to the same account. In the Tailscale admin console, turn on **MagicDNS** and **HTTPS Certificates**.
4. On the GPU machine run `tailscale serve --bg 11434`. It prints an `https://<machine>.<tailnet>.ts.net` address.
5. In SYSTEM **Settings → AI provider**, choose "My own machine", paste that address and the model name, press **Test connection**, then **Save**.

**Claude API (server)**
```
ANTHROPIC_API_KEY=sk-ant-...
ANTHROPIC_MODEL=claude-opus-5-5
```
Set these on the server (`.env.local` or Vercel), then choose "Server" in Settings. This uses structured outputs validated against a zod schema, with server-side refusal fallbacks enabled. A Claude Pro subscription does not include API credit.

Both providers return output that is checked against the same schema; invalid answers are discarded.

## Personal onboarding defaults

Onboarding prefills from `src/profile/local.ts` if it exists, and otherwise from the generic `src/profile/example.ts`. `local.ts` is git-ignored, so your own details stay on your machine. To use it, copy `example.ts` to `local.ts` and rename the export to `profile`.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server, including the AI endpoint |
| `npm test` | Unit and integration tests (database, XP parity, planner, WAM, AI endpoint) |
| `npm run e2e` | Browser end-to-end flow. Needs `npm run dev -- --port 5174` running and Google Chrome installed |
| `npm run typecheck` / `npm run lint` | TypeScript and oxlint |
| `npm run build` | Production build |

## Backup and recovery

- **Settings → Full backup (JSON)** exports everything: profile, quests, the full progression ledger, check-ins, units, skills, rewards.
- **Settings → Quests + ledger (CSV)** gives spreadsheet-friendly copies.
- Supabase also keeps daily backups on paid plans. On the free plan, export regularly.
- The progression ledger (`progression_events`) is append-only, and XP totals are always recomputed from it. Re-importing a JSON backup is not built yet (see the roadmap). A backup can be restored by inserting its rows with the SQL editor.

More detail is in [docs/DESIGN.md](docs/DESIGN.md), [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) and [docs/PROGRESS.md](docs/PROGRESS.md).
