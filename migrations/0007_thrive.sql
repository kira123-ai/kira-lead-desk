create table thrive_partners (
 id uuid primary key default gen_random_uuid(),
 agency text not null, name text not null, city text not null,
 email text unique not null, phone text unique not null,
 consent_at timestamptz not null default now(),
 status text not null default 'Pending' check(status in ('Pending','Approved','Declined')),
 reviewed_by text, reviewed_at timestamptz
);
create table thrive_referrals (
 id uuid primary key default gen_random_uuid(),
 partner uuid not null references thrive_partners,
 name text not null, phone text not null, project text not null,
 created_at timestamptz not null default now(),
 stage text not null default 'Received', visit date,
 amount integer not null default 0 check(amount >= 0),
 payout text not null default 'Under review',
 unique(partner,phone,project)
);
-- Only the server's DB owner can access these tables.
alter table thrive_partners enable row level security;
alter table thrive_referrals enable row level security;
