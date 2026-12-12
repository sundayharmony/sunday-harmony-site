insert into lifeboard.config(k,v) values ('digest_url','https://mc-lifeboard.vercel.app/api/digest') on conflict (k) do update set v=excluded.v;
create or replace function lifeboard.digest(p_kind text) returns void language plpgsql security definer set search_path='' as $$
begin
  perform net.http_post(
    url := (select v from lifeboard.config where k='digest_url') || '?kind=' || p_kind,
    headers := jsonb_build_object('Content-Type','application/json','x-tick',(select v from lifeboard.config where k='tick_secret')),
    body := '{}'::jsonb, timeout_milliseconds := 25000);
end $$;
revoke all on function lifeboard.digest(text) from public, anon, authenticated;
-- The app only sends when it is the right hour in New York, so each runs at both UTC offsets (EST/EDT).
select cron.schedule('lifeboard-morning', '0 12,13 * * *', $$select lifeboard.digest('morning')$$);
select cron.schedule('lifeboard-evening', '0 0,1 * * *', $$select lifeboard.digest('evening')$$);
select cron.schedule('lifeboard-review', '0 22,23 * * 0', $$select lifeboard.digest('review')$$);
