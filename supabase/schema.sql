-- ALTNEX Supabase schema
-- Run this in: Supabase Dashboard → SQL Editor → New query → Run
-- Idempotent. Safe to re-run any time (after code updates, fresh projects, etc.).
--
-- IMPORTANT: after this policy is active, the ALTNEX client MUST send an
-- X-Workspace-Id header on every request. src/lib/supabaseSync.ts does this
-- automatically. If you ran this SQL before pushing the code update that
-- added the header, re-run this SQL after the code deploy lands.

create table if not exists public.altnex_snapshots (
  workspace_id text not null default 'main',
  module text not null check (module in (
    'thp', 'otdr', 'permits', 'workpackages', 'dailyprogress', 'tasks', 'workspace', 'mapdata'
  )),
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (workspace_id, module)
);

-- If you ran an earlier version of this file with only ('thp','otdr','permits'),
-- the create table above is a no-op on your existing table and the check
-- constraint stays at 3 modules. Run these two statements once to update the
-- constraint to the current 8-module list:
--
--   alter table public.altnex_snapshots drop constraint if exists altnex_snapshots_module_check;
--   alter table public.altnex_snapshots add constraint altnex_snapshots_module_check
--     check (module in ('thp','otdr','permits','workpackages','dailyprogress','tasks','workspace','mapdata'));
);

create index if not exists idx_altnex_snapshots_workspace
  on public.altnex_snapshots (workspace_id);

alter table public.altnex_snapshots enable row level security;

-- Hardened RLS: rows are only readable/writable when the request's
-- X-Workspace-Id header matches the row's workspace_id.
-- Anyone with the anon key but the wrong workspace ID sees zero rows,
-- and cannot write. The workspace ID becomes the shared capability secret.
--
-- Recommended: use a random UUID as your workspace ID (Settings page has a
-- "Generate" button). Avoid keeping the default 'main' on real deployments.
drop policy if exists "altnex_anon_all" on public.altnex_snapshots;
drop policy if exists "altnex_by_workspace_header" on public.altnex_snapshots;

create policy "altnex_by_workspace_header" on public.altnex_snapshots
  for all
  to anon
  using (
    workspace_id = (current_setting('request.headers', true)::json->>'x-workspace-id')
  )
  with check (
    workspace_id = (current_setting('request.headers', true)::json->>'x-workspace-id')
  );
  

-- Snapshot history (append-only). Powers deltas, Rollout Progress chart, Activity Feed.
-- History rows accumulate; main snapshots table stays one row per (workspace, module).
create table if not exists public.altnex_snapshot_history (
  id bigserial primary key,
  workspace_id text not null,
  module text not null check (module in ('thp', 'otdr', 'permits')),
  data jsonb not null,
  captured_at timestamptz not null default now()
);

create index if not exists idx_altnex_history_workspace_module_time
  on public.altnex_snapshot_history (workspace_id, module, captured_at desc);

alter table public.altnex_snapshot_history enable row level security;

drop policy if exists "altnex_history_by_workspace_header" on public.altnex_snapshot_history;

create policy "altnex_history_by_workspace_header" on public.altnex_snapshot_history
  for all
  to anon
  using (
    workspace_id = (current_setting('request.headers', true)::json->>'x-workspace-id')
  )
  with check (
    workspace_id = (current_setting('request.headers', true)::json->>'x-workspace-id')
  );  