-- Life Board (separate app, mc-lifeboard) shares this database. Copied from
-- supabase_migrations.schema_migrations so the repo matches the live database.
-- The real db_secret_sha256 value is not committed; it is already set in production.
create schema if not exists lifeboard;
revoke all on schema lifeboard from public, anon, authenticated;

create table lifeboard.config (k text primary key, v text not null);
create table lifeboard.items (id text primary key, data jsonb not null, updated_at timestamptz not null default now());
create table lifeboard.reminders (id bigserial primary key, item_id text not null, fire_at timestamptz not null, title text not null, body text, url text, sent boolean not null default false);
create index on lifeboard.reminders (fire_at) where not sent;
create index on lifeboard.reminders (item_id);
create table lifeboard.photos (id text primary key, type text not null, data text not null, created_at timestamptz not null default now());
create table lifeboard.push_subs (endpoint text primary key, sub jsonb not null, created_at timestamptz not null default now());
alter table lifeboard.config enable row level security;
alter table lifeboard.items enable row level security;
alter table lifeboard.reminders enable row level security;
alter table lifeboard.photos enable row level security;
alter table lifeboard.push_subs enable row level security;

insert into lifeboard.config values ('db_secret_sha256','REDACTED_SET_IN_PRODUCTION');

create or replace function lifeboard.ok(p_secret text) returns void language plpgsql security definer set search_path='' as $$
begin
  if p_secret is null or encode(extensions.digest(p_secret,'sha256'),'hex') <> (select v from lifeboard.config where k='db_secret_sha256') then
    raise exception 'not allowed' using errcode='42501';
  end if;
end $$;

create or replace function public.lb_list(p_secret text) returns setof jsonb language plpgsql security definer set search_path='' as $$
begin perform lifeboard.ok(p_secret);
  return query select jsonb_build_object('id',i.id,'data',i.data,'updated_at',i.updated_at) from lifeboard.items i;
end $$;

create or replace function public.lb_put(p_secret text, p_id text, p_data jsonb, p_reminders jsonb default '[]') returns void language plpgsql security definer set search_path='' as $$
begin perform lifeboard.ok(p_secret);
  insert into lifeboard.items(id,data,updated_at) values (p_id,p_data,now()) on conflict (id) do update set data=excluded.data, updated_at=now();
  delete from lifeboard.reminders where item_id=p_id and not sent;
  insert into lifeboard.reminders(item_id,fire_at,title,body,url)
    select p_id,(r->>'fire_at')::timestamptz,r->>'title',r->>'body',r->>'url' from jsonb_array_elements(coalesce(p_reminders,'[]')) r
    where (r->>'fire_at')::timestamptz > now() - interval '5 minutes'
      and not exists (select 1 from lifeboard.reminders s where s.item_id=p_id and s.sent and s.fire_at=(r->>'fire_at')::timestamptz);
end $$;

create or replace function public.lb_delete(p_secret text, p_id text) returns void language plpgsql security definer set search_path='' as $$
begin perform lifeboard.ok(p_secret);
  delete from lifeboard.items where id=p_id; delete from lifeboard.reminders where item_id=p_id and not sent;
end $$;

create or replace function public.lb_photo_put(p_secret text, p_id text, p_type text, p_data text) returns void language plpgsql security definer set search_path='' as $$
begin perform lifeboard.ok(p_secret);
  if length(p_data) > 6000000 then raise exception 'too large'; end if;
  insert into lifeboard.photos(id,type,data) values (p_id,p_type,p_data);
end $$;

create or replace function public.lb_photo_get(p_secret text, p_id text) returns jsonb language plpgsql security definer set search_path='' as $$
begin perform lifeboard.ok(p_secret);
  return (select jsonb_build_object('type',type,'data',data) from lifeboard.photos where id=p_id);
end $$;

create or replace function public.lb_photo_delete(p_secret text, p_id text) returns void language plpgsql security definer set search_path='' as $$
begin perform lifeboard.ok(p_secret); delete from lifeboard.photos where id=p_id; end $$;

create or replace function public.lb_sub_put(p_secret text, p_endpoint text, p_sub jsonb) returns void language plpgsql security definer set search_path='' as $$
begin perform lifeboard.ok(p_secret);
  insert into lifeboard.push_subs(endpoint,sub) values (p_endpoint,p_sub) on conflict (endpoint) do update set sub=excluded.sub;
end $$;

create or replace function public.lb_sub_delete(p_secret text, p_endpoint text) returns void language plpgsql security definer set search_path='' as $$
begin perform lifeboard.ok(p_secret); delete from lifeboard.push_subs where endpoint=p_endpoint; end $$;

create or replace function public.lb_subs(p_secret text) returns setof jsonb language plpgsql security definer set search_path='' as $$
begin perform lifeboard.ok(p_secret); return query select jsonb_build_object('endpoint',endpoint,'sub',sub) from lifeboard.push_subs; end $$;

create or replace function public.lb_due(p_secret text) returns setof jsonb language plpgsql security definer set search_path='' as $$
begin perform lifeboard.ok(p_secret);
  return query select jsonb_build_object('id',r.id,'item_id',r.item_id,'title',r.title,'body',r.body,'url',r.url) from lifeboard.reminders r
    where not r.sent and r.fire_at <= now() and r.fire_at > now() - interval '6 hours' order by r.fire_at limit 50;
end $$;

create or replace function public.lb_mark_sent(p_secret text, p_ids bigint[]) returns void language plpgsql security definer set search_path='' as $$
begin perform lifeboard.ok(p_secret); update lifeboard.reminders set sent=true where id = any(p_ids); end $$;

do $$ declare f text; begin
  foreach f in array array['lb_list(text)','lb_put(text,text,jsonb,jsonb)','lb_delete(text,text)','lb_photo_put(text,text,text,text)','lb_photo_get(text,text)','lb_photo_delete(text,text)','lb_sub_put(text,text,jsonb)','lb_sub_delete(text,text)','lb_subs(text)','lb_due(text)','lb_mark_sent(text,bigint[])'] loop
    execute format('revoke all on function public.%s from public, authenticated', f);
    execute format('grant execute on function public.%s to anon, service_role', f);
  end loop;
end $$;
revoke all on function lifeboard.ok(text) from public, anon, authenticated;
