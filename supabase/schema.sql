-- TripSplit Supabase PostgreSQL Schema (Idempotent)

create table if not exists trips (
  id text primary key,
  name text not null,
  origin text not null,
  destination text not null,
  start_date date not null,
  end_date date not null,
  currency text not null default 'INR',
  join_code text not null unique,
  status text not null default 'active',
  version int not null default 1,
  created_at timestamptz not null default now()
);

create table if not exists members (
  id text primary key,
  trip_id text not null references trips(id) on delete cascade,
  display_name text not null,
  role text not null default 'member',
  joined_at date not null,
  joined_at_ts timestamptz,
  left_at date,
  upi_id text,
  password_hash text,
  version int not null default 1
);

create unique index if not exists members_trip_name_uidx
  on members (trip_id, lower(display_name));
create index if not exists members_trip_idx on members (trip_id);

create table if not exists stops (
  id text primary key,
  trip_id text not null references trips(id) on delete cascade,
  position int not null,
  name text not null,
  arrival_at text not null default '',
  departure_at text not null default '',
  stay_duration text not null default '',
  notes text not null default '',
  lat double precision,
  lng double precision,
  version int not null default 1
);

create index if not exists stops_trip_idx on stops (trip_id);

create table if not exists legs (
  id text primary key,
  trip_id text not null references trips(id) on delete cascade,
  from_stop_id text not null references stops(id) on delete cascade,
  to_stop_id text not null references stops(id) on delete cascade,
  mode text not null default 'car'
);

create index if not exists legs_trip_idx on legs (trip_id);

create table if not exists expenses (
  id text primary key,
  trip_id text not null references trips(id) on delete cascade,
  title text not null,
  amount_minor bigint not null,
  category text not null,
  expense_date date not null,
  paid_by text not null references members(id),
  split_type text not null,
  is_fixed_cost boolean not null default false,
  selected_member_ids text[] not null default '{}',
  override_member_ids text[] not null default '{}',
  split_weights jsonb,
  created_by_member_id text,
  outside_trip_window boolean not null default false,
  version int not null default 1,
  created_at timestamptz not null default now()
);

create index if not exists expenses_trip_idx on expenses (trip_id);

create table if not exists expense_splits (
  id text primary key,
  expense_id text not null references expenses(id) on delete cascade,
  trip_id text not null references trips(id) on delete cascade,
  member_id text not null references members(id) on delete cascade,
  share_minor bigint not null
);

create index if not exists expense_splits_trip_idx on expense_splits (trip_id);
create index if not exists expense_splits_expense_idx on expense_splits (expense_id);

create table if not exists settlement_payments (
  id text primary key,
  trip_id text not null references trips(id) on delete cascade,
  from_member_id text not null,
  to_member_id text not null,
  amount_minor bigint not null,
  is_paid boolean not null default false,
  paid_at timestamptz,
  unique (trip_id, from_member_id, to_member_id, amount_minor)
);

create index if not exists settlement_payments_trip_idx on settlement_payments (trip_id);

create table if not exists activity_log (
  id text primary key,
  trip_id text not null references trips(id) on delete cascade,
  actor_name text not null,
  action text not null,
  detail text not null,
  created_at timestamptz not null default now()
);

create index if not exists activity_log_trip_idx on activity_log (trip_id);

create table if not exists login_attempts (
  attempt_key text primary key,
  failures int not null default 0,
  blocked_until timestamptz,
  updated_at timestamptz not null default now()
);

-- Idempotent column upgrades for existing databases
alter table stops add column if not exists lat double precision;
alter table stops add column if not exists lng double precision;
alter table expenses add column if not exists split_weights jsonb;
