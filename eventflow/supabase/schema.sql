-- Run this in your Supabase SQL Editor

create table if not exists projects (
  id         uuid        primary key default gen_random_uuid(),
  name       text        not null,
  api_key    text        not null unique default ('ef_' || encode(gen_random_bytes(24), 'hex')),
  created_at timestamptz not null default now()
);

create table if not exists events (
  id          uuid        primary key default gen_random_uuid(),
  project_id  uuid        not null references projects(id) on delete cascade,
  channel     text        not null,
  title       text        not null,
  description text,
  emoji       text,
  tags        text[]      not null default '{}',
  created_at  timestamptz not null default now()
);

create index if not exists events_project_id_idx  on events(project_id);
create index if not exists events_created_at_idx  on events(project_id, created_at desc);

alter table projects enable row level security;
alter table events   enable row level security;

create policy "Public read projects"   on projects for select using (true);
create policy "Public insert projects" on projects for insert with check (true);
create policy "Public read events"     on events   for select using (true);
create policy "Public insert events"   on events   for insert with check (true);

alter publication supabase_realtime add table events;
