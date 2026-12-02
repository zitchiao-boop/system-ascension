create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Player',
  timezone text not null default 'Asia/Kuala_Lumpur',
  rank text not null default 'E' check (rank in ('E','D','C','B','A','S','SS','SSS')),
  title text,
  context jsonb not null default '{}'::jsonb,
  wam_baseline jsonb,
  reward_budget_myr numeric not null default 0 check (reward_budget_myr >= 0),
  ai_consent boolean not null default false,
  ai_consent_at timestamptz,
  onboarded_at timestamptz,
  rules jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.quests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (category in ('main','daily','weekly','monthly','side','hidden','emergency','boss','promotion','legendary','recovery')),
  title text not null check (length(title) between 1 and 200),
  narrative text not null default '',
  objective text not null default '',
  attr text not null check (attr in ('INT','TEC','FIN','DIS','VIT','CHA','INF')),
  secondary_attr text check (secondary_attr in ('INT','TEC','FIN','DIS','VIT','CHA','INF')),
  skill_id text,
  campaign_id text,
  difficulty text not null check (difficulty in ('E','D','C','B','A','S')),
  est_minutes integer not null check (est_minutes between 1 and 1440),
  quest_date date not null,
  deadline timestamptz,
  mandatory boolean not null default false,
  criteria jsonb not null default '[]'::jsonb check (jsonb_typeof(criteria) = 'array'),
  evidence_required text not null default 'self' check (evidence_required in ('self','artifact','verified')),
  contributes_to text not null default '',
  reason text not null default '',
  repeat_key text,
  prerequisites uuid[] not null default '{}',
  parent_quest_id uuid references public.quests(id) on delete set null,
  source text not null default 'manual' check (source in ('rules','ai','manual','system')),
  status text not null default 'offered' check (status in ('offered','accepted','completed','partial','failed','rejected','expired')),
  completion jsonb,
  debrief jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index quests_user_date on public.quests(user_id, quest_date);
create unique index quests_rules_once_per_day on public.quests(user_id, quest_date, repeat_key) where source = 'rules' and repeat_key is not null;

create table public.progression_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('baseline','quest_completed','quest_partial','quest_failed','trial_passed','rank_promoted','achievement_unlocked','reward_redeemed','rules_changed','skill_changed')),
  quest_id uuid references public.quests(id) on delete set null,
  idempotency_key text not null,
  xp integer not null default 0,
  attr_xp jsonb not null default '{}'::jsonb,
  merit integer not null default 0,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (user_id, idempotency_key)
);
create unique index events_one_resolution_per_quest on public.progression_events(quest_id) where kind in ('quest_completed','quest_partial','quest_failed');
create index events_user_time on public.progression_events(user_id, created_at);

create table public.checkins (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  minutes integer not null check (minutes between 0 and 1440),
  energy integer not null check (energy between 1 and 5),
  sleep_hours numeric check (sleep_hours between 0 and 24),
  note text not null default '',
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);

create table public.trials (
  user_id uuid not null references auth.users(id) on delete cascade,
  rank text not null,
  trial_key text not null,
  evidence_level text not null check (evidence_level in ('artifact','verified')),
  evidence text not null,
  passed_at timestamptz not null default now(),
  primary key (user_id, rank, trial_key)
);

create table public.achievement_defs (
  key text primary key,
  title text not null,
  description text not null,
  hidden boolean not null default false,
  grants_title text,
  ord integer not null default 0
);

create table public.achievements (
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null references public.achievement_defs(key),
  unlocked_at timestamptz not null default now(),
  primary key (user_id, key)
);

create table public.units (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  code text not null check (code ~ '^[A-Z]{3}[0-9]{4}$'),
  name text not null default '',
  credit_points integer not null default 6 check (credit_points between 1 and 48),
  status text not null default 'planned' check (status in ('planned','enrolled','completed')),
  final_mark numeric check (final_mark between 0 and 100),
  target_mark numeric check (target_mark between 0 and 100),
  semester text not null default '',
  note text not null default '',
  created_at timestamptz not null default now()
);

create table public.assessments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  unit_id uuid not null references public.units(id) on delete cascade,
  name text not null check (length(name) between 1 and 120),
  weight numeric not null check (weight > 0 and weight <= 100),
  score numeric check (score >= 0),
  max_score numeric not null default 100 check (max_score > 0),
  due date,
  hurdle boolean not null default false,
  created_at timestamptz not null default now(),
  check (score is null or score <= max_score)
);

create table public.skill_nodes (
  id text primary key,
  tree text not null,
  title text not null,
  attr text not null check (attr in ('INT','TEC','FIN','DIS','VIT','CHA','INF')),
  prereqs text[] not null default '{}',
  objectives text[] not null default '{}',
  assessment text not null,
  mastery text not null,
  ord integer not null default 0
);

create table public.skill_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  node_id text not null references public.skill_nodes(id),
  status text not null check (status in ('in_progress','completed','mastered','revision')),
  evidence_level text check (evidence_level in ('self','artifact','verified')),
  evidence text not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, node_id)
);

create table public.rewards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(name) between 1 and 120),
  kind text not null default 'leisure' check (kind in ('leisure','purchase','experience')),
  merit_cost integer not null check (merit_cost >= 0),
  cost_myr numeric not null default 0 check (cost_myr >= 0),
  note text not null default '',
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.quests enable row level security;
alter table public.progression_events enable row level security;
alter table public.checkins enable row level security;
alter table public.trials enable row level security;
alter table public.achievements enable row level security;
alter table public.achievement_defs enable row level security;
alter table public.units enable row level security;
alter table public.assessments enable row level security;
alter table public.skill_nodes enable row level security;
alter table public.skill_progress enable row level security;
alter table public.rewards enable row level security;

create policy own_read on public.profiles for select to authenticated using (user_id = auth.uid());
create policy own_read on public.quests for select to authenticated using (user_id = auth.uid());
create policy own_read on public.progression_events for select to authenticated using (user_id = auth.uid());
create policy own_read on public.checkins for select to authenticated using (user_id = auth.uid());
create policy own_read on public.trials for select to authenticated using (user_id = auth.uid());
create policy own_read on public.achievements for select to authenticated using (user_id = auth.uid());
create policy own_read on public.units for select to authenticated using (user_id = auth.uid());
create policy own_read on public.assessments for select to authenticated using (user_id = auth.uid());
create policy own_read on public.skill_progress for select to authenticated using (user_id = auth.uid());
create policy own_read on public.rewards for select to authenticated using (user_id = auth.uid());
create policy all_read on public.achievement_defs for select to authenticated using (true);
create policy all_read on public.skill_nodes for select to authenticated using (true);

revoke all on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to authenticated;

create or replace function public.sys_now() returns timestamptz
language sql stable as $$
  select coalesce(nullif(current_setting('system.now', true), '')::timestamptz, now())
$$;



create or replace function public.user_today(p_user uuid) returns date
language sql stable as $$
  select (public.sys_now() at time zone coalesce((select timezone from public.profiles where user_id = p_user), 'Asia/Kuala_Lumpur'))::date
$$;

create or replace function public.default_rules() returns jsonb
language sql immutable as $$
  select '{
    "version": 1,
    "minutesCap": 180,
    "baseFactor": 0.8,
    "difficulty": {"E": 0.5, "D": 0.8, "C": 1, "B": 1.4, "A": 1.9, "S": 2.5},
    "evidence": {"self": 0.7, "artifact": 1, "verified": 1.25},
    "independence": {"independent": 1.25, "ai-assisted": 0.6, "na": 1},
    "repeat": {"windowDays": 7, "lowRate": 0.35, "highRate": 0.1},
    "dailyCap": {"perAttr": 300, "beyond": 0.5},
    "split": {"primary": 0.7, "secondary": 0.3},
    "meritRate": 0.1,
    "attrCurve": {"base": 100, "exp": 1.5},
    "globalCurve": {"base": 250, "exp": 1.55},
    "energyFactor": {"1": 0.5, "2": 0.7, "3": 0.85, "4": 1, "5": 1.1},
    "maxDailyQuests": 6,
    "ranks": [
      {"rank": "D", "minLevel": 5, "trials": [
        {"key": "d_independent_problems", "title": "Five problems, no AI", "criteria": "Solve 5 programming problems without AI help and write a short explanation of each solution in your own words."},
        {"key": "d_consistency", "title": "Week of discipline", "criteria": "Complete every mandatory quest on at least 5 of 7 consecutive days."}
      ]},
      {"rank": "C", "minLevel": 12, "trials": [
        {"key": "c_timed_test", "title": "Timed assessment", "criteria": "Score at least 70% on a 60-minute timed coding test with no AI assistance."},
        {"key": "c_small_app", "title": "Independent build", "criteria": "Independently build a small working application and explain its design without notes."}
      ]},
      {"rank": "B", "minLevel": 22, "trials": [
        {"key": "b_degree", "title": "Degree complete", "criteria": "Complete the Bachelor of Computer Science (target final WAM 70+)."},
        {"key": "b_offer", "title": "Next chapter secured", "criteria": "Accept a graduate engineering offer or a postgraduate admission offer."},
        {"key": "b_engineer_boss", "title": "Engineer''s Awakening boss", "criteria": "Independently design, build, test, deploy and explain a production-quality application."}
      ]},
      {"rank": "A", "minLevel": 35, "trials": [
        {"key": "a_security_project", "title": "Security capstone", "criteria": "Complete and document a substantial cybersecurity engineering project."},
        {"key": "a_lead_delivery", "title": "Lead delivery", "criteria": "Lead the design and delivery of a system used by real users."},
        {"key": "a_networth_100k", "title": "RM100,000", "criteria": "Reach RM100,000 net worth, shown by statements."}
      ]},
      {"rank": "S", "minLevel": 50, "trials": [
        {"key": "s_recognition", "title": "Recognised expertise", "criteria": "Give a public talk, publish, or maintain open source with real adoption."},
        {"key": "s_networth_1m", "title": "The First Million", "criteria": "Reach RM1,000,000 net worth, shown by statements."}
      ]},
      {"rank": "SS", "minLevel": 70, "trials": [
        {"key": "ss_business", "title": "Sustained business", "criteria": "Run a product or business with 12 months of sustained profit."},
        {"key": "ss_networth_5m", "title": "RM5,000,000", "criteria": "Reach RM5,000,000 net worth, shown by statements."}
      ]},
      {"rank": "SSS", "minLevel": 90, "trials": [
        {"key": "sss_networth_10m", "title": "RM10,000,000", "criteria": "Reach RM10,000,000 net worth, shown by statements."},
        {"key": "sss_aventador", "title": "The Aventador, responsibly", "criteria": "Own and maintain a Lamborghini Aventador while emergency fund, investments and income stay intact."}
      ]}
    ]
  }'::jsonb
$$;

create or replace function public.me() returns uuid
language plpgsql as $$
declare v uuid := auth.uid();
begin
  if v is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  insert into public.profiles(user_id, rules) values (v, public.default_rules()) on conflict do nothing;
  return v;
end $$;

create or replace function public.rules_valid(r jsonb) returns boolean
language plpgsql immutable as $$
declare k text;
begin
  if jsonb_typeof(r) <> 'object' then return false; end if;
  foreach k in array array['minutesCap','baseFactor','meritRate','maxDailyQuests'] loop
    if jsonb_typeof(r->k) <> 'number' or (r->>k)::numeric < 0 then return false; end if;
  end loop;
  foreach k in array array['E','D','C','B','A','S'] loop
    if jsonb_typeof(r->'difficulty'->k) <> 'number' or (r->'difficulty'->>k)::numeric <= 0 then return false; end if;
  end loop;
  foreach k in array array['self','artifact','verified'] loop
    if jsonb_typeof(r->'evidence'->k) <> 'number' or (r->'evidence'->>k)::numeric <= 0 then return false; end if;
  end loop;
  foreach k in array array['independent','ai-assisted','na'] loop
    if jsonb_typeof(r->'independence'->k) <> 'number' or (r->'independence'->>k)::numeric <= 0 then return false; end if;
  end loop;
  if (r->'repeat'->>'windowDays')::numeric is null or (r->'repeat'->>'lowRate')::numeric is null or (r->'repeat'->>'highRate')::numeric is null then return false; end if;
  if (r->'dailyCap'->>'perAttr')::numeric is null or (r->'dailyCap'->>'beyond')::numeric is null then return false; end if;
  if (r->'split'->>'primary')::numeric is null or (r->'split'->>'secondary')::numeric is null then return false; end if;
  if coalesce((r->'attrCurve'->>'base')::numeric, 0) <= 0 or coalesce((r->'attrCurve'->>'exp')::numeric, 0) <= 0 then return false; end if;
  if coalesce((r->'globalCurve'->>'base')::numeric, 0) <= 0 or coalesce((r->'globalCurve'->>'exp')::numeric, 0) <= 0 then return false; end if;
  if jsonb_typeof(r->'ranks') <> 'array' then return false; end if;
  return true;
end $$;

create or replace function public.level_for(p_xp numeric, p_base numeric, p_exp numeric) returns integer
language sql immutable as $$
  select floor(power(greatest(p_xp, 0) / p_base, 1 / p_exp) + 1e-9)::integer + 1
$$;

create or replace function public.quest_raw_xp(r jsonb, p_minutes integer, p_difficulty text, p_evidence text, p_independence text, p_attr text, p_fraction numeric, p_repeats integer) returns numeric
language sql immutable as $$
  select least(p_minutes, (r->>'minutesCap')::numeric)
    * (r->'difficulty'->>p_difficulty)::numeric
    * (r->'evidence'->>p_evidence)::numeric
    * case when p_attr = 'TEC' then (r->'independence'->>p_independence)::numeric else 1 end
    * p_fraction
    * (r->>'baseFactor')::numeric
    / (1 + p_repeats * case when p_difficulty in ('E','D') then (r->'repeat'->>'lowRate')::numeric else (r->'repeat'->>'highRate')::numeric end)
$$;

create or replace function public.capped_award(r jsonb, p_raw numeric, p_already numeric) returns integer
language sql immutable as $$
  select round(
    least(p_raw, greatest(0, (r->'dailyCap'->>'perAttr')::numeric - p_already))
    + greatest(0, p_raw - greatest(0, (r->'dailyCap'->>'perAttr')::numeric - p_already)) * (r->'dailyCap'->>'beyond')::numeric
  )::integer
$$;

create or replace function public.split_award(r jsonb, p_raw numeric, p_attr text, p_secondary text, p_today jsonb) returns jsonb
language plpgsql immutable as $$
declare
  v_primary numeric := case when p_secondary is null or p_secondary = p_attr then p_raw else p_raw * (r->'split'->>'primary')::numeric end;
  v_out jsonb;
begin
  v_out := jsonb_build_object(p_attr, public.capped_award(r, v_primary, coalesce((p_today->>p_attr)::numeric, 0)));
  if p_secondary is not null and p_secondary <> p_attr then
    v_out := v_out || jsonb_build_object(p_secondary, public.capped_award(r, p_raw * (r->'split'->>'secondary')::numeric, coalesce((p_today->>p_secondary)::numeric, 0)));
  end if;
  return v_out;
end $$;

create or replace function public.attr_totals(p_user uuid) returns jsonb
language sql stable as $$
  select coalesce(jsonb_object_agg(k, s), '{}'::jsonb) from (
    select a.key as k, sum(a.value::numeric) as s
    from public.progression_events e, jsonb_each_text(e.attr_xp) a
    where e.user_id = p_user
    group by a.key
  ) t
$$;

create or replace function public.today_attr_xp(p_user uuid) returns jsonb
language sql stable as $$
  select coalesce(jsonb_object_agg(k, s), '{}'::jsonb) from (
    select a.key as k, sum(a.value::numeric) as s
    from public.progression_events e, jsonb_each_text(e.attr_xp) a
    where e.user_id = p_user
      and e.kind in ('quest_completed','quest_partial')
      and (e.created_at at time zone coalesce((select timezone from public.profiles where user_id = p_user), 'Asia/Kuala_Lumpur'))::date = public.user_today(p_user)
    group by a.key
  ) t
$$;

create or replace function public.total_xp(p_user uuid) returns numeric
language sql stable as $$
  select coalesce(sum(xp), 0) from public.progression_events where user_id = p_user
$$;

create or replace function public.merit_balance(p_user uuid) returns integer
language sql stable as $$
  select coalesce(sum(merit), 0)::integer from public.progression_events where user_id = p_user
$$;

create or replace function public.mandatory_streak(p_user uuid) returns integer
language plpgsql stable as $$
declare
  d date := public.user_today(p_user);
  n integer := 0;
  total integer;
  done integer;
begin
  select count(*), count(*) filter (where status = 'completed') into total, done
    from public.quests where user_id = p_user and quest_date = d and mandatory;
  if total = 0 or done < total then d := d - 1; end if;
  loop
    select count(*), count(*) filter (where status = 'completed') into total, done
      from public.quests where user_id = p_user and quest_date = d and mandatory;
    exit when total = 0 or done < total or n >= 3650;
    n := n + 1;
    d := d - 1;
  end loop;
  return n;
end $$;

create or replace function public.unlock(p_user uuid, p_key text) returns boolean
language plpgsql as $$
begin
  insert into public.achievements(user_id, key, unlocked_at) values (p_user, p_key, public.sys_now()) on conflict do nothing;
  if found then
    insert into public.progression_events(user_id, kind, idempotency_key, detail, created_at)
      values (p_user, 'achievement_unlocked', 'achievement:' || p_key, jsonb_build_object('key', p_key), public.sys_now())
      on conflict do nothing;
    return true;
  end if;
  return false;
end $$;

create or replace function public.check_achievements(p_user uuid) returns text[]
language plpgsql as $$
declare
  v_new text[] := '{}';
  v_today date := public.user_today(p_user);
begin
  if exists (select 1 from public.profiles where user_id = p_user and onboarded_at is not null) and public.unlock(p_user, 'awakened') then v_new := array_append(v_new, 'awakened'); end if;
  if exists (select 1 from public.quests where user_id = p_user and status = 'completed') and public.unlock(p_user, 'first_quest') then v_new := array_append(v_new, 'first_quest'); end if;
  if public.mandatory_streak(p_user) >= 7 and public.unlock(p_user, 'iron_will') then v_new := array_append(v_new, 'iron_will'); end if;
  if (select count(*) from public.quests where user_id = p_user and status = 'completed' and attr = 'TEC'
        and completion->>'independence' = 'independent' and completion->>'evidenceLevel' in ('artifact','verified')) >= 10
     and public.unlock(p_user, 'algorithm_apprentice') then v_new := array_append(v_new, 'algorithm_apprentice'); end if;
  if exists (select 1 from public.skill_progress where user_id = p_user and node_id = 'eng.capstone' and status = 'mastered')
     and public.unlock(p_user, 'independent_developer') then v_new := array_append(v_new, 'independent_developer'); end if;
  if exists (select 1 from public.skill_progress where user_id = p_user and node_id = 'eng.system_design' and status = 'mastered')
     and public.unlock(p_user, 'system_architect') then v_new := array_append(v_new, 'system_architect'); end if;
  if exists (select 1 from public.skill_progress where user_id = p_user and node_id = 'sec.capstone' and status = 'mastered')
     and public.unlock(p_user, 'security_sentinel') then v_new := array_append(v_new, 'security_sentinel'); end if;
  if exists (select 1 from public.skill_progress where user_id = p_user and node_id = 'sec.cloud' and status = 'mastered')
     and public.unlock(p_user, 'cloud_guardian') then v_new := array_append(v_new, 'cloud_guardian'); end if;
  if exists (select 1 from public.quests where user_id = p_user and status = 'completed' and category = 'recovery')
     and public.unlock(p_user, 'comeback') then v_new := array_append(v_new, 'comeback'); end if;
  if exists (select 1 from public.quests where user_id = p_user and status = 'failed' and length(coalesce(debrief->>'note', '')) >= 20)
     and public.unlock(p_user, 'honest_ledger') then v_new := array_append(v_new, 'honest_ledger'); end if;
  if (select count(distinct a.key) from public.progression_events e, jsonb_each(e.attr_xp) a
        where e.user_id = p_user and e.kind in ('quest_completed','quest_partial')
          and e.created_at >= public.sys_now() - interval '7 days') >= 5
     and public.unlock(p_user, 'balanced_week') then v_new := array_append(v_new, 'balanced_week'); end if;
  if exists (select 1 from public.checkins where user_id = p_user and day = v_today and energy <= 2)
     and exists (select 1 from public.quests where user_id = p_user and quest_date = v_today and mandatory and status = 'completed')
     and public.unlock(p_user, 'steady_on_low') then v_new := array_append(v_new, 'steady_on_low'); end if;
  return v_new;
end $$;

create or replace function public.ensure_profile() returns void
language plpgsql security definer set search_path = public as $$
declare v_user uuid := public.me();
begin
  insert into public.profiles(user_id, rules) values (v_user, public.default_rules()) on conflict do nothing;
end $$;

create or replace function public.get_state() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := public.me();
  v_today date;
  v_month_start timestamptz;
begin
  perform public.ensure_profile();
  v_today := public.user_today(v_user);
  v_month_start := date_trunc('month', public.sys_now() at time zone (select timezone from public.profiles where user_id = v_user)) at time zone (select timezone from public.profiles where user_id = v_user);
  return jsonb_build_object(
    'serverNow', public.sys_now(),
    'today', v_today,
    'profile', (select to_jsonb(p) - 'user_id' from public.profiles p where user_id = v_user),
    'attrXp', public.attr_totals(v_user),
    'todayAttrXp', public.today_attr_xp(v_user),
    'totalXp', public.total_xp(v_user),
    'merit', public.merit_balance(v_user),
    'streak', public.mandatory_streak(v_user),
    'monthSpentMyr', coalesce((select sum((detail->>'costMyr')::numeric) from public.progression_events where user_id = v_user and kind = 'reward_redeemed' and created_at >= v_month_start), 0),
    'quests', coalesce((select jsonb_agg(to_jsonb(q) - 'user_id' order by q.quest_date desc, q.mandatory desc, q.created_at) from public.quests q
        where q.user_id = v_user and (q.quest_date >= v_today - 30 or q.status in ('offered','accepted'))), '[]'::jsonb),
    'checkins', coalesce((select jsonb_agg(to_jsonb(c) - 'user_id' order by c.day desc) from public.checkins c where c.user_id = v_user and c.day >= v_today - 60), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(to_jsonb(e) - 'user_id' order by e.id desc) from (select * from public.progression_events where user_id = v_user order by id desc limit 200) e), '[]'::jsonb),
    'trials', coalesce((select jsonb_agg(to_jsonb(t) - 'user_id') from public.trials t where t.user_id = v_user), '[]'::jsonb),
    'achievementDefs', coalesce((select jsonb_agg(to_jsonb(d) order by d.ord) from public.achievement_defs d), '[]'::jsonb),
    'achievements', coalesce((select jsonb_agg(to_jsonb(a) - 'user_id') from public.achievements a where a.user_id = v_user), '[]'::jsonb),
    'units', coalesce((select jsonb_agg(to_jsonb(u) - 'user_id' order by u.status, u.code) from public.units u where u.user_id = v_user), '[]'::jsonb),
    'assessments', coalesce((select jsonb_agg(to_jsonb(a) - 'user_id' order by a.due nulls last, a.created_at) from public.assessments a where a.user_id = v_user), '[]'::jsonb),
    'skillNodes', coalesce((select jsonb_agg(to_jsonb(n) order by n.tree, n.ord) from public.skill_nodes n), '[]'::jsonb),
    'skillProgress', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id') from public.skill_progress s where s.user_id = v_user), '[]'::jsonb),
    'rewards', coalesce((select jsonb_agg(to_jsonb(r) - 'user_id' order by r.merit_cost) from public.rewards r where r.user_id = v_user and not r.archived), '[]'::jsonb)
  );
end $$;

create or replace function public.start_day() returns integer
language plpgsql security definer set search_path = public as $$
declare v_user uuid := public.me(); n integer;
begin
  perform public.ensure_profile();
  update public.quests set status = 'expired', resolved_at = public.sys_now(), updated_at = public.sys_now()
    where user_id = v_user and status in ('offered','accepted') and category in ('daily','recovery')
      and quest_date < public.user_today(v_user)
      and (deadline is null or deadline < public.sys_now());
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.update_profile(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare v_user uuid := public.me();
begin
  perform public.ensure_profile();
  update public.profiles set
    display_name = coalesce(nullif(trim(p->>'displayName'), ''), display_name),
    timezone = coalesce(p->>'timezone', timezone),
    context = case when p ? 'context' then p->'context' else context end,
    wam_baseline = case when p ? 'wamBaseline' then p->'wamBaseline' else wam_baseline end,
    reward_budget_myr = coalesce((p->>'rewardBudgetMyr')::numeric, reward_budget_myr),
    updated_at = public.sys_now()
  where user_id = v_user;
  if p ? 'timezone' and not exists (select 1 from pg_timezone_names where name = p->>'timezone') then
    raise exception 'invalid_timezone';
  end if;
end $$;

create or replace function public.set_ai_consent(p_consent boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set ai_consent = p_consent, ai_consent_at = case when p_consent then public.sys_now() else null end, updated_at = public.sys_now()
  where user_id = public.me();
end $$;

create or replace function public.set_rules(p_rules jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare v_user uuid := public.me();
begin
  if not public.rules_valid(p_rules) then raise exception 'invalid_rules'; end if;
  update public.profiles set rules = p_rules, updated_at = public.sys_now() where user_id = v_user;
  insert into public.progression_events(user_id, kind, idempotency_key, detail, created_at)
    values (v_user, 'rules_changed', 'rules:' || gen_random_uuid(), jsonb_build_object('rules', p_rules), public.sys_now());
end $$;

create or replace function public.set_title(p_key text) returns void
language plpgsql security definer set search_path = public as $$
declare v_user uuid := public.me(); v_title text;
begin
  if p_key is null then
    update public.profiles set title = null where user_id = v_user;
    return;
  end if;
  select d.grants_title into v_title from public.achievements a join public.achievement_defs d on d.key = a.key
    where a.user_id = v_user and a.key = p_key and d.grants_title is not null;
  if v_title is null then raise exception 'title_locked'; end if;
  update public.profiles set title = v_title, updated_at = public.sys_now() where user_id = v_user;
end $$;

create or replace function public.complete_onboarding(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := public.me();
  v_rules jsonb;
  v_attr text;
  v_score integer;
  v_xp integer;
begin
  perform public.ensure_profile();
  if exists (select 1 from public.profiles where user_id = v_user and onboarded_at is not null) then
    raise exception 'already_onboarded';
  end if;
  select rules into v_rules from public.profiles where user_id = v_user;
  perform public.update_profile(p);
  foreach v_attr in array array['INT','TEC','FIN','DIS','VIT','CHA','INF'] loop
    v_score := coalesce((p->'baselines'->>v_attr)::integer, 1);
    if v_score < 1 or v_score > 5 then raise exception 'invalid_baseline'; end if;
    v_xp := round((v_rules->'attrCurve'->>'base')::numeric * power(v_score * 2 - 2, (v_rules->'attrCurve'->>'exp')::numeric));
    insert into public.progression_events(user_id, kind, idempotency_key, attr_xp, detail, created_at)
      values (v_user, 'baseline', 'baseline:' || v_attr, jsonb_build_object(v_attr, v_xp),
              jsonb_build_object('score', v_score, 'reason', coalesce(p->'baselineReasons'->>v_attr, '')), public.sys_now())
      on conflict do nothing;
  end loop;
  update public.profiles set onboarded_at = public.sys_now() where user_id = v_user;
  return jsonb_build_object('unlocked', public.check_achievements(v_user));
end $$;

create or replace function public.save_checkin(p_day date, p_minutes integer, p_energy integer, p_sleep numeric, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare v_user uuid := public.me();
begin
  if p_day > public.user_today(v_user) or p_day < public.user_today(v_user) - 7 then raise exception 'checkin_day_out_of_range'; end if;
  insert into public.checkins(user_id, day, minutes, energy, sleep_hours, note)
    values (v_user, p_day, p_minutes, p_energy, p_sleep, coalesce(p_note, ''))
  on conflict (user_id, day) do update set minutes = excluded.minutes, energy = excluded.energy, sleep_hours = excluded.sleep_hours, note = excluded.note;
end $$;

create or replace function public.create_quests(p_quests jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := public.me();
  q jsonb;
  v_id uuid;
  v_ids jsonb := '[]'::jsonb;
  v_source text;
begin
  if jsonb_typeof(p_quests) <> 'array' or jsonb_array_length(p_quests) > 20 then raise exception 'invalid_quest_batch'; end if;
  for q in select * from jsonb_array_elements(p_quests) loop
    v_source := coalesce(q->>'source', 'manual');
    if v_source not in ('rules','ai','manual') then raise exception 'invalid_source'; end if;
    insert into public.quests(user_id, category, title, narrative, objective, attr, secondary_attr, skill_id, campaign_id, difficulty,
        est_minutes, quest_date, deadline, mandatory, criteria, evidence_required, contributes_to, reason, repeat_key, prerequisites, source)
      values (v_user, q->>'category', q->>'title', coalesce(q->>'narrative', ''), coalesce(q->>'objective', ''), q->>'attr',
        nullif(q->>'secondaryAttr', ''), nullif(q->>'skillId', ''), nullif(q->>'campaignId', ''), q->>'difficulty',
        (q->>'estMinutes')::integer, coalesce((q->>'questDate')::date, public.user_today(v_user)), (q->>'deadline')::timestamptz,
        coalesce((q->>'mandatory')::boolean, false), coalesce(q->'criteria', '[]'::jsonb), coalesce(q->>'evidenceRequired', 'self'),
        coalesce(q->>'contributesTo', ''), coalesce(q->>'reason', ''), nullif(q->>'repeatKey', ''),
        coalesce((select array_agg(x::uuid) from jsonb_array_elements_text(coalesce(q->'prerequisites', '[]'::jsonb)) x), '{}'),
        v_source)
      on conflict do nothing
      returning id into v_id;
    if v_id is not null then v_ids := v_ids || to_jsonb(v_id); end if;
    v_id := null;
  end loop;
  return v_ids;
end $$;

create or replace function public.update_quest(p_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := public.me();
  v_q public.quests;
  v_action text := p->>'action';
begin
  select * into v_q from public.quests where id = p_id and user_id = v_user for update;
  if not found then raise exception 'quest_not_found'; end if;
  if v_q.status not in ('offered','accepted') then raise exception 'quest_already_resolved'; end if;

  if v_action = 'accept' then
    if v_q.status <> 'offered' then raise exception 'quest_not_offered'; end if;
    if exists (select 1 from unnest(v_q.prerequisites) pid left join public.quests pq on pq.id = pid
               where pq.id is null or pq.status <> 'completed') then
      raise exception 'prerequisites_incomplete';
    end if;
    update public.quests set status = 'accepted', updated_at = public.sys_now() where id = p_id;
  elsif v_action = 'reject' then
    update public.quests set status = 'rejected', resolved_at = public.sys_now(), updated_at = public.sys_now() where id = p_id;
  elsif v_action = 'unaccept' then
    update public.quests set status = 'offered', updated_at = public.sys_now() where id = p_id;
  elsif v_action = 'reschedule' then
    update public.quests set quest_date = coalesce((p->>'questDate')::date, quest_date),
      deadline = case when p ? 'deadline' then (p->>'deadline')::timestamptz else deadline end,
      updated_at = public.sys_now() where id = p_id;
  elsif v_action = 'edit' then
    update public.quests set
      title = coalesce(p->>'title', title),
      narrative = coalesce(p->>'narrative', narrative),
      objective = coalesce(p->>'objective', objective),
      criteria = coalesce(p->'criteria', criteria),
      contributes_to = coalesce(p->>'contributesTo', contributes_to),
      mandatory = coalesce((p->>'mandatory')::boolean, mandatory),
      difficulty = case when v_q.status = 'offered' then coalesce(p->>'difficulty', difficulty) else difficulty end,
      est_minutes = case when v_q.status = 'offered' then coalesce((p->>'estMinutes')::integer, est_minutes) else est_minutes end,
      evidence_required = case when v_q.status = 'offered' then coalesce(p->>'evidenceRequired', evidence_required) else evidence_required end,
      updated_at = public.sys_now()
    where id = p_id;
  else
    raise exception 'invalid_action';
  end if;
end $$;

create or replace function public.complete_quest(p_id uuid, p_outcome text, p_fraction numeric, p_evidence_level text, p_evidence text, p_independence text, p_note text, p_idem text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := public.me();
  v_q public.quests;
  v_rules jsonb;
  v_existing public.progression_events;
  v_repeats integer := 0;
  v_raw numeric := 0;
  v_attr_xp jsonb := '{}'::jsonb;
  v_total integer := 0;
  v_merit integer := 0;
  v_fraction numeric;
  v_kind text;
  v_recovery uuid;
  v_levels text[] := array['self','artifact','verified'];
  v_diffs text[] := array['E','D','C','B','A','S'];
  v_new text[];
begin
  if p_idem is null or length(p_idem) < 8 then raise exception 'idempotency_key_required'; end if;
  select * into v_existing from public.progression_events where user_id = v_user and idempotency_key = p_idem;
  if found then
    return jsonb_build_object('duplicate', true, 'xp', v_existing.xp, 'attrXp', v_existing.attr_xp, 'merit', v_existing.merit, 'unlocked', '[]'::jsonb);
  end if;

  select * into v_q from public.quests where id = p_id and user_id = v_user for update;
  if not found then raise exception 'quest_not_found'; end if;

  select * into v_existing from public.progression_events where quest_id = p_id and kind in ('quest_completed','quest_partial','quest_failed');
  if found then
    return jsonb_build_object('duplicate', true, 'xp', v_existing.xp, 'attrXp', v_existing.attr_xp, 'merit', v_existing.merit, 'unlocked', '[]'::jsonb);
  end if;

  if v_q.status <> 'accepted' then raise exception 'quest_not_accepted'; end if;
  if p_outcome not in ('completed','partial','failed') then raise exception 'invalid_outcome'; end if;
  if p_independence not in ('independent','ai-assisted','na') then raise exception 'invalid_independence'; end if;

  if p_outcome = 'failed' then
    v_fraction := 0;
    v_kind := 'quest_failed';
  else
    if p_evidence_level is null or array_position(v_levels, p_evidence_level) is null then raise exception 'invalid_evidence_level'; end if;
    if array_position(v_levels, p_evidence_level) < array_position(v_levels, v_q.evidence_required) then raise exception 'evidence_insufficient'; end if;
    if p_evidence_level <> 'self' and length(trim(coalesce(p_evidence, ''))) < 3 then raise exception 'evidence_missing'; end if;
    if p_outcome = 'completed' then
      v_fraction := 1;
      v_kind := 'quest_completed';
    else
      if p_fraction is null or p_fraction <= 0 or p_fraction >= 1 then raise exception 'invalid_fraction'; end if;
      v_fraction := round(p_fraction, 2);
      v_kind := 'quest_partial';
    end if;
    select rules into v_rules from public.profiles where user_id = v_user;
    if v_q.repeat_key is not null then
      select count(*) into v_repeats from public.progression_events e join public.quests q2 on q2.id = e.quest_id
        where e.user_id = v_user and e.kind in ('quest_completed','quest_partial') and q2.repeat_key = v_q.repeat_key
          and e.created_at >= public.sys_now() - make_interval(days => (v_rules->'repeat'->>'windowDays')::integer);
    end if;
    v_raw := public.quest_raw_xp(v_rules, v_q.est_minutes, v_q.difficulty, p_evidence_level, p_independence, v_q.attr, v_fraction, v_repeats);
    v_attr_xp := public.split_award(v_rules, v_raw, v_q.attr, v_q.secondary_attr, public.today_attr_xp(v_user));
    select coalesce(sum(value::integer), 0) into v_total from jsonb_each_text(v_attr_xp);
    v_merit := floor(v_total * (v_rules->>'meritRate')::numeric)::integer;
  end if;

  insert into public.progression_events(user_id, kind, quest_id, idempotency_key, xp, attr_xp, merit, detail, created_at)
    values (v_user, v_kind, p_id, p_idem, v_total, v_attr_xp, v_merit,
      jsonb_build_object('repeats', v_repeats, 'raw', round(v_raw, 3), 'title', v_q.title), public.sys_now());

  update public.quests set
    status = p_outcome,
    resolved_at = public.sys_now(),
    updated_at = public.sys_now(),
    completion = jsonb_build_object('evidenceLevel', p_evidence_level, 'evidence', coalesce(p_evidence, ''), 'independence', p_independence,
      'fraction', v_fraction, 'xp', v_total, 'attrXp', v_attr_xp, 'merit', v_merit, 'repeats', v_repeats, 'note', coalesce(p_note, '')),
    debrief = case when p_outcome = 'failed' then jsonb_build_object('note', coalesce(p_note, ''), 'source', 'rules') else null end
  where id = p_id;

  if p_outcome = 'failed' then
    insert into public.quests(user_id, category, title, narrative, objective, attr, secondary_attr, skill_id, campaign_id, difficulty, est_minutes,
        quest_date, mandatory, criteria, evidence_required, contributes_to, reason, parent_quest_id, source)
      values (v_user, 'recovery', left('Recovery: ' || v_q.title, 200),
        'The System registered a failed objective. Recovery is a smaller step back onto the path, not a punishment.',
        'Do a reduced version of the original objective, and write one sentence on what blocked you.',
        v_q.attr, v_q.secondary_attr, v_q.skill_id, v_q.campaign_id,
        v_diffs[greatest(1, array_position(v_diffs, v_q.difficulty) - 1)],
        greatest(10, round(v_q.est_minutes / 2.0)::integer),
        public.user_today(v_user) + 1, false,
        jsonb_build_array('Name the exact step where the original attempt broke down', 'Complete a reduced version of the objective'),
        'self', v_q.contributes_to,
        'Generated after the failure of "' || v_q.title || '"' || case when coalesce(p_note, '') <> '' then ': ' || p_note else '' end,
        p_id, 'system')
      returning id into v_recovery;
  end if;

  v_new := public.check_achievements(v_user);
  return jsonb_build_object('duplicate', false, 'xp', v_total, 'attrXp', v_attr_xp, 'merit', v_merit, 'repeats', v_repeats,
    'recoveryQuestId', v_recovery, 'unlocked', to_jsonb(v_new));
end $$;

create or replace function public.pass_trial(p_rank text, p_key text, p_evidence_level text, p_evidence text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_user uuid := public.me(); v_rules jsonb;
begin
  select rules into v_rules from public.profiles where user_id = v_user;
  if not exists (select 1 from jsonb_array_elements(v_rules->'ranks') as r(v), jsonb_array_elements(r.v->'trials') as t(v)
                 where r.v->>'rank' = p_rank and t.v->>'key' = p_key) then
    raise exception 'unknown_trial';
  end if;
  if p_evidence_level not in ('artifact','verified') then raise exception 'trial_needs_artifact_or_verified_evidence'; end if;
  if length(trim(coalesce(p_evidence, ''))) < 15 then raise exception 'evidence_missing'; end if;
  insert into public.trials(user_id, rank, trial_key, evidence_level, evidence, passed_at)
    values (v_user, p_rank, p_key, p_evidence_level, p_evidence, public.sys_now())
    on conflict do nothing;
  if found then
    insert into public.progression_events(user_id, kind, idempotency_key, detail, created_at)
      values (v_user, 'trial_passed', 'trial:' || p_rank || ':' || p_key, jsonb_build_object('rank', p_rank, 'key', p_key), public.sys_now());
  end if;
  return jsonb_build_object('unlocked', to_jsonb(public.check_achievements(v_user)));
end $$;

create or replace function public.promote_rank() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := public.me();
  v_p public.profiles;
  v_order text[] := array['E','D','C','B','A','S','SS','SSS'];
  v_next text;
  v_req jsonb;
  v_level integer;
begin
  select * into v_p from public.profiles where user_id = v_user for update;
  if v_p.rank = 'SSS' then raise exception 'max_rank'; end if;
  v_next := v_order[array_position(v_order, v_p.rank) + 1];
  select x.v into v_req from jsonb_array_elements(v_p.rules->'ranks') as x(v) where x.v->>'rank' = v_next;
  if v_req is null then raise exception 'rank_not_configured'; end if;
  v_level := public.level_for(public.total_xp(v_user), (v_p.rules->'globalCurve'->>'base')::numeric, (v_p.rules->'globalCurve'->>'exp')::numeric);
  if v_level < (v_req->>'minLevel')::integer then raise exception 'level_too_low'; end if;
  if exists (select 1 from jsonb_array_elements(v_req->'trials') as t(v)
             where not exists (select 1 from public.trials tr where tr.user_id = v_user and tr.rank = v_next and tr.trial_key = t.v->>'key')) then
    raise exception 'trials_incomplete';
  end if;
  update public.profiles set rank = v_next, updated_at = public.sys_now() where user_id = v_user;
  insert into public.progression_events(user_id, kind, idempotency_key, detail, created_at)
    values (v_user, 'rank_promoted', 'rank:' || v_next, jsonb_build_object('from', v_p.rank, 'to', v_next, 'level', v_level), public.sys_now());
  return jsonb_build_object('rank', v_next, 'unlocked', to_jsonb(public.check_achievements(v_user)));
end $$;

create or replace function public.upsert_unit(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_user uuid := public.me(); v_id uuid := (p->>'id')::uuid;
begin
  if v_id is null then
    insert into public.units(user_id, code, name, credit_points, status, final_mark, target_mark, semester, note)
      values (v_user, upper(p->>'code'), coalesce(p->>'name', ''), coalesce((p->>'creditPoints')::integer, 6), coalesce(p->>'status', 'planned'),
        (p->>'finalMark')::numeric, (p->>'targetMark')::numeric, coalesce(p->>'semester', ''), coalesce(p->>'note', ''))
      returning id into v_id;
  else
    update public.units set code = upper(coalesce(p->>'code', code)), name = coalesce(p->>'name', name),
      credit_points = coalesce((p->>'creditPoints')::integer, credit_points), status = coalesce(p->>'status', status),
      final_mark = case when p ? 'finalMark' then (p->>'finalMark')::numeric else final_mark end,
      target_mark = case when p ? 'targetMark' then (p->>'targetMark')::numeric else target_mark end,
      semester = coalesce(p->>'semester', semester), note = coalesce(p->>'note', note)
    where id = v_id and user_id = v_user;
    if not found then raise exception 'unit_not_found'; end if;
  end if;
  return v_id;
end $$;

create or replace function public.delete_unit(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.units where id = p_id and user_id = public.me();
end $$;

create or replace function public.upsert_assessment(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_user uuid := public.me(); v_id uuid := (p->>'id')::uuid; v_unit uuid := (p->>'unitId')::uuid;
begin
  if v_id is null then
    if not exists (select 1 from public.units where id = v_unit and user_id = v_user) then raise exception 'unit_not_found'; end if;
    insert into public.assessments(user_id, unit_id, name, weight, score, max_score, due, hurdle)
      values (v_user, v_unit, p->>'name', (p->>'weight')::numeric, (p->>'score')::numeric, coalesce((p->>'maxScore')::numeric, 100),
        (p->>'due')::date, coalesce((p->>'hurdle')::boolean, false))
      returning id into v_id;
  else
    update public.assessments set name = coalesce(p->>'name', name), weight = coalesce((p->>'weight')::numeric, weight),
      score = case when p ? 'score' then (p->>'score')::numeric else score end,
      max_score = coalesce((p->>'maxScore')::numeric, max_score),
      due = case when p ? 'due' then (p->>'due')::date else due end,
      hurdle = coalesce((p->>'hurdle')::boolean, hurdle)
    where id = v_id and user_id = v_user;
    if not found then raise exception 'assessment_not_found'; end if;
  end if;
  if (select sum(weight) from public.assessments where unit_id = (select unit_id from public.assessments where id = v_id)) > 100.0001 then
    raise exception 'weights_exceed_100';
  end if;
  return v_id;
end $$;

create or replace function public.delete_assessment(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.assessments where id = p_id and user_id = public.me();
end $$;

create or replace function public.set_skill_status(p_node text, p_status text, p_evidence_level text, p_evidence text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := public.me();
  v_node public.skill_nodes;
  v_prev text;
begin
  select * into v_node from public.skill_nodes where id = p_node;
  if not found then raise exception 'skill_not_found'; end if;
  if p_status not in ('locked','in_progress','completed','mastered','revision') then raise exception 'invalid_skill_status'; end if;
  if p_status in ('in_progress','completed','mastered') and exists (
      select 1 from unnest(v_node.prereqs) pr
      where not exists (select 1 from public.skill_progress sp where sp.user_id = v_user and sp.node_id = pr and sp.status in ('completed','mastered'))) then
    raise exception 'skill_prerequisites_incomplete';
  end if;
  if p_status = 'completed' and (p_evidence_level is null or length(trim(coalesce(p_evidence, ''))) < 3) then
    raise exception 'evidence_missing';
  end if;
  if p_status = 'mastered' and (coalesce(p_evidence_level, 'self') = 'self' or length(trim(coalesce(p_evidence, ''))) < 15) then
    raise exception 'mastery_needs_artifact_or_verified_evidence';
  end if;
  select status into v_prev from public.skill_progress where user_id = v_user and node_id = p_node;
  if p_status = 'locked' then
    delete from public.skill_progress where user_id = v_user and node_id = p_node;
  else
    insert into public.skill_progress(user_id, node_id, status, evidence_level, evidence, updated_at)
      values (v_user, p_node, p_status, p_evidence_level, coalesce(p_evidence, ''), public.sys_now())
    on conflict (user_id, node_id) do update set status = excluded.status,
      evidence_level = coalesce(excluded.evidence_level, skill_progress.evidence_level),
      evidence = case when excluded.evidence <> '' then excluded.evidence else skill_progress.evidence end,
      updated_at = excluded.updated_at;
  end if;
  insert into public.progression_events(user_id, kind, idempotency_key, detail, created_at)
    values (v_user, 'skill_changed', 'skill:' || gen_random_uuid(), jsonb_build_object('node', p_node, 'from', v_prev, 'to', p_status), public.sys_now());
  return jsonb_build_object('unlocked', to_jsonb(public.check_achievements(v_user)));
end $$;

create or replace function public.upsert_reward(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_user uuid := public.me(); v_id uuid := (p->>'id')::uuid;
begin
  if v_id is null then
    insert into public.rewards(user_id, name, kind, merit_cost, cost_myr, note)
      values (v_user, p->>'name', coalesce(p->>'kind', 'leisure'), (p->>'meritCost')::integer, coalesce((p->>'costMyr')::numeric, 0), coalesce(p->>'note', ''))
      returning id into v_id;
  else
    update public.rewards set name = coalesce(p->>'name', name), kind = coalesce(p->>'kind', kind),
      merit_cost = coalesce((p->>'meritCost')::integer, merit_cost), cost_myr = coalesce((p->>'costMyr')::numeric, cost_myr),
      note = coalesce(p->>'note', note), archived = coalesce((p->>'archived')::boolean, archived)
    where id = v_id and user_id = v_user;
    if not found then raise exception 'reward_not_found'; end if;
  end if;
  return v_id;
end $$;

create or replace function public.redeem_reward(p_id uuid, p_idem text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := public.me();
  v_r public.rewards;
  v_p public.profiles;
  v_spent numeric;
  v_month_start timestamptz;
begin
  if p_idem is null or length(p_idem) < 8 then raise exception 'idempotency_key_required'; end if;
  if exists (select 1 from public.progression_events where user_id = v_user and idempotency_key = p_idem) then
    return jsonb_build_object('duplicate', true);
  end if;
  select * into v_p from public.profiles where user_id = v_user for update;
  select * into v_r from public.rewards where id = p_id and user_id = v_user and not archived;
  if not found then raise exception 'reward_not_found'; end if;
  if public.merit_balance(v_user) < v_r.merit_cost then raise exception 'not_enough_merit'; end if;
  v_month_start := date_trunc('month', public.sys_now() at time zone v_p.timezone) at time zone v_p.timezone;
  select coalesce(sum((detail->>'costMyr')::numeric), 0) into v_spent from public.progression_events
    where user_id = v_user and kind = 'reward_redeemed' and created_at >= v_month_start;
  if v_r.cost_myr > 0 and v_spent + v_r.cost_myr > v_p.reward_budget_myr then raise exception 'over_reward_budget'; end if;
  insert into public.progression_events(user_id, kind, idempotency_key, merit, detail, created_at)
    values (v_user, 'reward_redeemed', p_idem, -v_r.merit_cost, jsonb_build_object('rewardId', v_r.id, 'name', v_r.name, 'costMyr', v_r.cost_myr), public.sys_now());
  return jsonb_build_object('duplicate', false, 'merit', public.merit_balance(v_user));
end $$;

create or replace function public.export_all() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_user uuid := public.me();
begin
  return jsonb_build_object(
    'exportedAt', public.sys_now(),
    'schemaVersion', 1,
    'profile', (select to_jsonb(p) - 'user_id' from public.profiles p where user_id = v_user),
    'quests', coalesce((select jsonb_agg(to_jsonb(q) - 'user_id' order by q.created_at) from public.quests q where user_id = v_user), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(to_jsonb(e) - 'user_id' order by e.id) from public.progression_events e where user_id = v_user), '[]'::jsonb),
    'checkins', coalesce((select jsonb_agg(to_jsonb(c) - 'user_id' order by c.day) from public.checkins c where user_id = v_user), '[]'::jsonb),
    'trials', coalesce((select jsonb_agg(to_jsonb(t) - 'user_id') from public.trials t where user_id = v_user), '[]'::jsonb),
    'achievements', coalesce((select jsonb_agg(to_jsonb(a) - 'user_id') from public.achievements a where user_id = v_user), '[]'::jsonb),
    'units', coalesce((select jsonb_agg(to_jsonb(u) - 'user_id') from public.units u where user_id = v_user), '[]'::jsonb),
    'assessments', coalesce((select jsonb_agg(to_jsonb(a) - 'user_id') from public.assessments a where user_id = v_user), '[]'::jsonb),
    'skillProgress', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id') from public.skill_progress s where user_id = v_user), '[]'::jsonb),
    'rewards', coalesce((select jsonb_agg(to_jsonb(r) - 'user_id') from public.rewards r where user_id = v_user), '[]'::jsonb)
  );
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.get_state(), public.start_day(), public.ensure_profile(), public.update_profile(jsonb), public.set_ai_consent(boolean),
  public.set_rules(jsonb), public.set_title(text), public.complete_onboarding(jsonb),
  public.save_checkin(date, integer, integer, numeric, text), public.create_quests(jsonb), public.update_quest(uuid, jsonb),
  public.complete_quest(uuid, text, numeric, text, text, text, text, text), public.pass_trial(text, text, text, text), public.promote_rank(),
  public.upsert_unit(jsonb), public.delete_unit(uuid), public.upsert_assessment(jsonb), public.delete_assessment(uuid),
  public.set_skill_status(text, text, text, text), public.upsert_reward(jsonb), public.redeem_reward(uuid, text), public.export_all(),
  public.default_rules()
to authenticated;
