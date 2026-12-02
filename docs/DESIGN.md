# System design

## Architecture

```
Browser (React 19 + Vite + Tailwind 4 + Motion)
  │  every read/write = one Postgres function call (RPC)
  ├── cloud mode ─► Supabase Postgres (Auth + RLS)        ◄── source of truth
  └── local mode ─► PGlite (same SQL, IndexedDB)          ◄── preview only
  │
  └── /api/admin ─► server/admin.ts (Vercel function / Vite middleware)
                     ├── verifies Supabase JWT + ai_consent
                     └── Claude API (structured outputs) or Ollama on own hardware
```

**Why all logic lives in Postgres functions.** XP, rank promotion, rewards, evidence rules and idempotency are enforced in the database, inside one transaction per action. No client, AI model or second device can bypass them, and the same SQL powers both cloud and local mode. The TypeScript engine (`src/domain/xp.ts`) mirrors the XP formula only to show previews. A parity test checks both against 300 random cases.

**Why Supabase.** Hosted Postgres with built-in auth and Row Level Security: a free tier, no server to maintain, and it syncs any device that signs in.

**Why not Next.js.** No server-side rendering is needed for a single private user. Vite with one serverless function is simpler. The study-site stack was reused where it fitted.

## Data model (supabase/migrations)

| Table | Purpose |
|---|---|
| `profiles` | One per user: rank, title, editable context, WAM baseline, reward budget, AI consent, **rules JSON** |
| `quests` | Every quest with all spec fields; status lifecycle; completion and debrief JSON |
| `progression_events` | **Append-only ledger.** XP, attribute XP and Merit only ever come from here. Unique `(user, idempotency_key)`; unique resolution per quest |
| `checkins` | Daily minutes, energy, sleep |
| `trials` | Passed promotion trials, with evidence |
| `achievement_defs` / `achievements` | Definitions (seeded) and unlocks |
| `units` / `assessments` | Campaign I: weights, scores, dues |
| `skill_nodes` / `skill_progress` | Seeded skill trees and per-user status, with evidence |
| `rewards` | Player-defined reward inventory |

All tables have RLS enabled. Users get `select` on their own rows only, and no direct insert, update or delete. Writes go through `security definer` functions that scope everything to `auth.uid()`.

## Quest lifecycle

`offered → accepted → completed | partial | failed`, `offered → rejected`, and open quests from past days become `expired` at the next `start_day()`. Difficulty, minutes and evidence requirement lock once a quest is accepted, so XP cannot be inflated after the fact. A failure creates a **recovery quest** for tomorrow (one difficulty lower, half the minutes) in the same transaction.

## XP model (all values editable in Settings → Rules)

```
raw = min(minutes, 180) × difficulty[E .5, D .8, C 1, B 1.4, A 1.9, S 2.5]
    × evidence[self .7, artifact 1, verified 1.25]
    × (TEC only) independence[independent 1.25, ai-assisted .6]
    × completed fraction × 0.8
    ÷ (1 + repeats_in_7_days × rate)      rate = .35 for E/D, .1 for C+
split: 70% primary / 30% secondary attribute
cap:   first 300 XP per attribute per day at full value, the rest at 50%
Merit: 10% of XP, spent on player-defined rewards within a monthly RM budget
```

Attribute level L needs `100 × (L−1)^1.5` XP; global level uses `250 × (L−1)^1.55`. Onboarding baselines (1 to 5) set the starting attribute XP only. Global level and rank start from zero.

**Ranks** need both a minimum global level and every promotion trial passed with artifact or verified evidence (D: Lv5, C: Lv12, B: Lv22, A: Lv35, S: Lv50, SS: Lv70, SSS: Lv90).

## Duplicate-reward prevention

1. The client creates one idempotency key per resolve dialog, so retries reuse it.
2. `complete_quest` returns the original result for a repeated key.
3. It locks the quest row (`for update`) and returns the existing result if the quest is already resolved.
4. A unique index allows one resolution event per quest, so even concurrent transactions cannot both insert.

## AI integration

- Provider-agnostic: `anthropic` (Claude, `client.beta.messages.parse` + `betaZodOutputFormat`, refusal fallbacks) or `local` (Ollama `/api/chat` with a JSON-schema `format`).
- The same zod schemas validate both providers. Invalid output is rejected (502).
- Proposals go through `create_quests` like manual quests: validated, created as `offered`, and accepted by the player.
- The prompt forbids claiming unverified external facts; the model must list them under `unverified`.

## Security and privacy threat model

| Threat | Mitigation |
|---|---|
| Another person reads or changes my data | Supabase Auth; RLS on every table; definer functions scoped to `auth.uid()`; sign-ups disabled after creating the owner account |
| Inflating XP from the browser console | No table write grants; XP computed only inside `complete_quest` from locked quest fields |
| Double rewards from retries, double-clicks, two devices | Idempotency keys, row lock, unique indexes (tested) |
| AI writes fake progress | AI output is only proposals; schema-validated; the database applies the same validation |
| Private data sent to third parties | Explicit stored consent, checked server-side; data minimisation; preview of the exact payload; local-model option |
| API key leak | Key only in server environment variables; the `/api/admin` GET returns provider and model name only (tested) |
| Prompt injection via my own notes | Snapshot is wrapped as data; model output can only create offered quests |
| Employer code stored | Not supported by design: evidence fields are short text (links or descriptions), not file uploads |
| Abuse of the AI endpoint | Requires a valid Supabase session plus consent; snapshot size cap; local dev mode only from localhost |

## Components

`src/domain/*` holds pure logic (types, XP, WAM, planner, analysis, trends, skills, snapshot). `src/data/*` holds the backend adapters and the store, which handles refresh on focus, a 60-second poll and the queue of level-up animations. `src/pages/*` holds one file per section. `src/ui/*` holds the shell, kit, dialogs, quest components, charts and animation overlays. `server/*` holds the AI endpoint.
