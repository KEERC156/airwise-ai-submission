create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  sensitivity text not null default 'general'
    check (sensitivity in ('general', 'sensitive')),
  routine text not null default 'commute'
    check (routine in ('commute', 'exercise', 'indoors')),
  updated_at timestamptz not null default now()
);

create table if not exists public.completed_actions (
  user_id uuid not null references auth.users (id) on delete cascade,
  action_id text not null,
  completed_on date not null,
  is_completed boolean not null default true,
  primary key (user_id, action_id, completed_on)
);

create table if not exists public.impact_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  trip_date date not null,
  distance_km numeric(8, 2) not null check (distance_km >= 0),
  mode text not null check (mode in ('car', 'bus', 'metro', 'cycling', 'walking')),
  co2e_kg numeric(10, 4) not null check (co2e_kg >= 0),
  created_at timestamptz not null default now()
);

alter table public.user_preferences enable row level security;
alter table public.completed_actions enable row level security;
alter table public.impact_records enable row level security;

create policy "Users manage their own preferences"
  on public.user_preferences for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage their own completed actions"
  on public.completed_actions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage their own impact records"
  on public.impact_records for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update, delete
  on public.user_preferences, public.completed_actions, public.impact_records
  to authenticated;
