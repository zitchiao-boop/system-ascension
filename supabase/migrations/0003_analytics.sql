create or replace function public.get_history(p_days integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := public.me();
  v_since timestamptz := public.sys_now() - make_interval(days => least(greatest(p_days, 1), 730));
begin
  return jsonb_build_object(
    'events', coalesce((select jsonb_agg(jsonb_build_object('kind', kind, 'xp', xp, 'attr_xp', attr_xp, 'created_at', created_at, 'detail', detail) order by id)
      from public.progression_events where user_id = v_user and created_at >= v_since), '[]'::jsonb),
    'quests', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'status', status, 'attr', attr, 'category', category, 'campaign_id', campaign_id,
        'est_minutes', est_minutes, 'quest_date', quest_date, 'resolved_at', resolved_at, 'completion', completion, 'source', source, 'created_at', created_at))
      from public.quests where user_id = v_user and created_at >= v_since), '[]'::jsonb),
    'checkins', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'minutes', minutes, 'energy', energy, 'sleep_hours', sleep_hours) order by day)
      from public.checkins where user_id = v_user and day >= (v_since at time zone 'UTC')::date), '[]'::jsonb)
  );
end $$;

revoke execute on function public.get_history(integer) from public, anon;
grant execute on function public.get_history(integer) to authenticated;
