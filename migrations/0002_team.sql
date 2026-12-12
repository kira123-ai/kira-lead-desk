create table if not exists team_seats (
  id text primary key,
  email text not null,
  name text not null,
  role text not null,
  can_call boolean not null default false,
  can_edit boolean not null default false,
  can_export boolean not null default false,
  can_remove boolean not null default false,
  user_id text,
  created_at timestamptz not null default now()
);

create unique index if not exists team_seats_email_idx on team_seats (lower(email));

create table if not exists lead_book (
  id integer primary key,
  payload text not null,
  updated_at timestamptz not null default now()
);
