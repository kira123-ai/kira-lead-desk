create table if not exists crm_leads (
  id text primary key,
  tenant_id text not null,
  payload text not null,
  updated_at timestamptz not null default now()
);

create index if not exists crm_leads_tenant_idx on crm_leads (tenant_id);

create table if not exists crm_lead_import (
  id integer primary key,
  done boolean not null default false
);
