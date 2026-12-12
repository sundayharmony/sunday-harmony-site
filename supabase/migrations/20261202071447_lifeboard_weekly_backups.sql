create table if not exists lifeboard.backups (id bigserial primary key, taken_at timestamptz not null default now(), items jsonb not null, item_count int not null);
revoke all on lifeboard.backups from public, anon, authenticated;
create or replace function lifeboard.take_backup() returns void language plpgsql security definer set search_path = lifeboard, pg_temp as $$
begin
  insert into lifeboard.backups(items, item_count)
    select coalesce(jsonb_agg(data order by id), '[]'::jsonb), count(*) from lifeboard.items;
  delete from lifeboard.backups where id not in (select id from lifeboard.backups order by taken_at desc limit 8);
end $$;
revoke all on function lifeboard.take_backup() from public, anon, authenticated;
select cron.schedule('lifeboard-backup', '17 8 * * 0', $$select lifeboard.take_backup()$$);
select lifeboard.take_backup();
