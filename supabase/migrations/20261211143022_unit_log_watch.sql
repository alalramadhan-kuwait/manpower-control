-- Unit log watchdog (owner, 11 Dec 2026, after the Mac stopped sending from 30 Nov to 11 Dec unnoticed): when nothing
-- has come from the Mac's export for 9 hours (the export runs every 8 hours), phones with Unit log alerts get a push,
-- repeated once a day while it stays stopped. Runs on the server, so it works when the Mac is off.
create table public.unit_log_watch (
  id boolean primary key default true check (id),
  warned_for timestamptz,
  warned_at timestamptz
);
insert into public.unit_log_watch (id) values (true);
alter table public.unit_log_watch enable row level security;
revoke all on public.unit_log_watch from anon, authenticated;
comment on table public.unit_log_watch is 'Last "Unit log stopped" warning: for which last-received time and when. Server only.';

select cron.schedule('unit-log-watch', '*/15 * * * *', $job$
  select net.http_post(
    url := 'https://fhnqaurtryfmmomvzrpl.supabase.co/functions/v1/unit-log-watch',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select cron_secret from public.push_config where id)),
    body := '{}'::jsonb
  )
  from (select max(last_used_at) as last from public.logbook_ingest_keys where revoked_at is null) k, public.unit_log_watch w
  where k.last < now() - interval '9 hours'
    and (w.warned_for is distinct from k.last or w.warned_at < now() - interval '24 hours');
$job$);
