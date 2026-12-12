update crm_leads set tenant_id = 'Desk';

create or replace function app_tenant_of(project text) returns text
language sql
immutable
as $$
  select 'Desk'::text;
$$;
