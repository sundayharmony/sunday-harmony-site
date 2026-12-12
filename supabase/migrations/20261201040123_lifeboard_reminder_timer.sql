-- Life Board reminder timer. The real tick_secret is not committed; it is already set in production.
create extension if not exists pg_net;
create extension if not exists pg_cron;
insert into lifeboard.config(k,v) values ('tick_url','https://mc-lifeboard.vercel.app/api/tick'),('tick_secret','REDACTED_SET_IN_PRODUCTION')
  on conflict (k) do nothing;
create or replace function lifeboard.tick() returns void language plpgsql security definer set search_path='' as $$
begin
  if exists (select 1 from lifeboard.reminders where not sent and fire_at <= now() and fire_at > now() - interval '6 hours') then
    perform net.http_post(
      url := (select v from lifeboard.config where k='tick_url'),
      headers := jsonb_build_object('Content-Type','application/json','x-tick',(select v from lifeboard.config where k='tick_secret')),
      body := '{}'::jsonb, timeout_milliseconds := 20000);
  end if;
end $$;
revoke all on function lifeboard.tick() from public, anon, authenticated;
select cron.schedule('lifeboard-reminders', '* * * * *', 'select lifeboard.tick()');
