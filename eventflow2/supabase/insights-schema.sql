-- Run this in your Supabase SQL Editor (adds to your existing schema)

create table if not exists insights (
  id         uuid        primary key default gen_random_uuid(),
  project_id uuid        not null references projects(id) on delete cascade,
  title      text        not null,
  value      text        not null,
  updated_at timestamptz not null default now(),
  -- Unique constraint so upsert-by-title works
  unique(project_id, title)
);

create index if not exists insights_project_id_idx on insights(project_id);

alter table insights enable row level security;

create policy "Public read insights"   on insights for select using (true);
create policy "Public insert insights" on insights for insert with check (true);
create policy "Public update insights" on insights for update using (true);

-- Enable realtime
alter publication supabase_realtime add table insights;
