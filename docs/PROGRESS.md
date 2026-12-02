# Development progress log

## 2026-12-01: v0.1 core experience

**Completed**
- Database: 3 migrations, 12 tables, RLS, 39 functions, append-only ledger, idempotent quest resolution, recovery quests, trials and promotion, rewards with budget, skills with evidence gates, history for analytics.
- Domain logic: XP preview (parity with SQL), levels, Monash WAM and unit forecasting, capacity-aware daily planner, rule-based analysis, weekly report, trends, AI snapshot.
- UI: onboarding with boot sequence, Dashboard, Mission Centre, Player Status (rank ladder, trials, ledger), Campaigns, Academic Intelligence, Skill Trees (6 trees, 49 nodes), Achievement Archive (titles, rewards), System Administrator, Analytics, Settings (profile, rules editor, export).
- Animations: system boot, quest acquisition, quest complete with XP count-up, failure, level up, attribute increase, rank promotion, achievement unlock, page transitions, skill-node reveal. Reduced motion is respected.
- AI administrator: Claude API or local Ollama, consent-gated, schema-validated, proposal-only.

**Verified (tests actually run)**
- `npm test`: 43 tests passing: migrations, XP SQL/TS parity (300 random cases), idempotent and concurrent completion, evidence rules, partial completion, failure and recovery, TEC independence, repeat decay, daily cap, prerequisites, stat locking after accept, once-per-day rule quests, expiry, cross-user isolation, onboarding, promotion gating, reward budget and Merit, skills, assessment weights, WAM maths, planner behaviour, and the AI endpoint (status without secrets, validation, auth, size limits).
- `npm run e2e`: 14 of 14 browser checks: onboarding, check-in, missions, accept, resolve, reload persistence, ledger, skills, no overflow at 390px on 5 pages, no console errors.
- `tsc -b`, `oxlint`, `vite build`: clean.

**Not yet verified**
- Against a real Supabase project (needs the owner's project URL and key). The same SQL is tested in PGlite, which is real Postgres compiled to WebAssembly, but Supabase-specific grants and auth were not exercised.
- Live Claude API and live Ollama calls (tested with a mock local model only).
- Real cross-device sync (follows from the database being the source of truth, but not run).

## Known limitations

- Campaigns IV (career), V (postgraduate), VI (finance vault) and VII (workout and nutrition logs) are labelled Roadmap or Partly live. There are no pretend screens for them.
- Boss battles have no multi-attempt tracker yet.
- Sync is refresh-based (on focus and every 60 seconds), not realtime push.
- No JSON re-import yet.
- The skill tree layout is a column layout, not free-form pan and zoom.
- The local preview's PGlite engine is about 16 MB and loads only in local mode.

## Roadmap (next, in order)

1. Connect Supabase and deploy to Vercel; run the e2e flow against the cloud.
2. Boss Battles: attempts, preparation chains, evaluation criteria.
3. Career Operations and Scholar's Path, with sourced, dated, verification-status fields.
4. Financial Vault: income, expenses, net worth, liquid vs illiquid, scenario modelling with stated assumptions.
5. Physical Development logs: workouts, progressive overload, nutrition targets.
6. JSON re-import and a restore drill.
