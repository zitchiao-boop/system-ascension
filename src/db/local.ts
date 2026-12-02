import type { PGlite } from '@electric-sql/pglite'

export const LOCAL_USER_ID = '00000000-0000-4000-8000-000000000001'

const SHIM = `
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key);
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
end $$;
create table if not exists public._migrations (name text primary key, applied_at timestamptz not null default now());
`

const migrations = import.meta.glob('/supabase/migrations/*.sql', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

export function migrationList() {
  return Object.entries(migrations)
    .map(([path, sql]) => ({ name: path.split('/').pop()!, sql }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

export async function migrate(db: PGlite) {
  await db.exec(SHIM)
  const done = new Set((await db.query<{ name: string }>('select name from public._migrations')).rows.map((r) => r.name))
  for (const m of migrationList()) {
    if (done.has(m.name)) continue
    await db.transaction(async (tx) => {
      await tx.exec(m.sql)
      await tx.query('insert into public._migrations(name) values ($1)', [m.name])
    })
  }
}

export async function signIn(db: PGlite, userId = LOCAL_USER_ID) {
  await db.query('insert into auth.users(id) values ($1) on conflict do nothing', [userId])
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [userId])
}
