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

Choose one provider (server-side variables, never prefixed `VITE_`):

**Claude API**
```
SYSTEM_AI_PROVIDER=anthropic
ANTHROPIC_API_KEY=sk-ant-...
ANTHROPIC_MODEL=claude-opus-5-5
```
This uses structured outputs validated against a zod schema, with server-side refusal fallbacks enabled (`fallbacks: "default"`). A Claude Pro subscription does not include API credit; the API is billed separately.

**Your own machine (any PC with a capable GPU, running Ollama)**
```
SYSTEM_AI_PROVIDER=local
LOCAL_AI_BASE_URL=http://<machine-ip>:11434
LOCAL_AI_MODEL=qwen3:32b
```
On that machine: install Ollama, run `ollama pull <model>`, and start it with `OLLAMA_HOST=0.0.0.0` so other machines on your network can reach it. The output is still validated against the same schema. Your data stays on your own hardware.

A deployed Vercel function cannot reach a machine on your home network unless you expose it, for example over Tailscale. The local provider is therefore easiest with `npm run dev` on the same network.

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
