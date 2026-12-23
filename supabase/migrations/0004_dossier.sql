alter table public.profiles add column if not exists dossier text not null default '' check (length(dossier) <= 16000);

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
    dossier = case when p ? 'dossier' then coalesce(p->>'dossier', '') else dossier end,
    updated_at = public.sys_now()
  where user_id = v_user;
  if p ? 'timezone' and not exists (select 1 from pg_timezone_names where name = p->>'timezone') then
    raise exception 'invalid_timezone';
  end if;
end $$;
