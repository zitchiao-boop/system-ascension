# Requirements specification

Source: the player's SYSTEM spec (16 sections). Priorities use MoSCoW. "v1" marks what this release delivers.

## Functional requirements

| ID | Requirement | Priority | v1 | Acceptance criteria |
|---|---|---|---|---|
| F1 | Private authenticated access | Must | ✓ | Only the signed-in owner can read or write their rows (RLS test) |
| F2 | Onboarding with editable profile and attribute baselines | Must | ✓ | Baseline XP set once; rank starts at E; all fields editable later |
| F3 | Global level, 7 attributes, ranks E→SSS | Must | ✓ | Levels derived from the ledger; promotion needs level + evidenced trials |
| F4 | Quest engine: 11 categories, all spec fields, full lifecycle | Must | ✓ | Accept, reject, reschedule, modify, complete, partial, fail; prerequisites enforced |
| F5 | Daily check-in and capacity-sized rule-based missions | Must | ✓ | Proposals fit capacity; at most 6; mandatory first; low energy lowers intensity |
| F6 | XP with difficulty, evidence, independence, repeat decay and daily caps | Must | ✓ | SQL and TS parity; decay and cap tests |
| F7 | Failure → recovery quest, no XP loss | Must | ✓ | Recovery quest created in the same transaction |
| F8 | Campaign I with a verified Monash WAM calculator and forecasting | Must | ✓ | Level-1 half weighting; needed average; best and worst case |
| F9 | Campaigns II–VIII overview | Must | ✓ partial | Status labelled honestly as Live, Partly live or Roadmap |
| F10 | Skill trees with 6 statuses, prerequisites, evidence-gated mastery | Must | ✓ | Mastery rejected without artifact or verified evidence |
| F11 | Achievements, hidden achievements, equippable titles | Should | ✓ | 12 achievements (4 hidden), titles gated by unlocks |
| F12 | Reward inventory within budget | Should | ✓ | Redemption blocked over budget or without enough Merit |
| F13 | Analytics: week, month, quarter, year; activity vs outcome | Should | ✓ | Charts from validated history |
| F14 | Weekly report | Should | ✓ | Completed, missed, XP, evidenced outcomes, TEC independence |
| F15 | AI administrator: briefing, proposals, post-battle analysis | Should | ✓ | Consent-gated; schema-validated; proposals only |
| F16 | JSON and CSV export | Must | ✓ | Full backup and CSV downloads |
| F17 | Auditable progression history | Must | ✓ | Append-only ledger visible on Player Status |
| F18 | Boss battles with attempts and post-battle analysis | Should | partial | Boss category and AI post-battle analysis exist; multi-attempt tracking is on the roadmap |
| F19 | Financial Vault (income, expenses, net worth, scenarios) | Could | – | Roadmap |
| F20 | Career Operations (applications, employers, pipeline) | Could | – | Roadmap |
| F21 | Scholar's Path database (sourced, dated requirements) | Could | – | Roadmap |
| F22 | Physical Development logs (workouts, nutrition) | Could | – | Roadmap |
| F23 | JSON backup re-import | Could | – | Roadmap |

## Non-functional requirements

| ID | Requirement | v1 |
|---|---|---|
| N1 | Data persists across refreshes, navigation, restarts and devices | ✓ (Supabase; reload test) |
| N2 | No duplicate rewards under retries or concurrency | ✓ |
| N3 | Secrets never reach the client | ✓ |
| N4 | Mobile-first daily loop; no horizontal overflow at 390px | ✓ (e2e) |
| N5 | Reduced-motion support | ✓ (MotionConfig `user` + CSS) |
| N6 | Every external fact sourced or marked unverified | ✓ (WAM source and date; AI `unverified` list) |
| N7 | Demo data never mixed with real data | ✓ (no seeded demo data; local preview is clearly labelled) |

## Assumptions

- One player per deployment. Multi-user works technically (RLS), but sign-ups should be turned off after creating the owner account.
- Units default to 6 credit points; the player edits this per unit.
- The WAM baseline and weighted credit points come from the player's transcript and stay marked unverified until confirmed.
- CGPA is not calculated: Monash's grade-point rules were not verified this session.
- Malaysia time (`Asia/Kuala_Lumpur`) decides day boundaries. This is configurable.
