-- Action Tracker (owner, 29 Nov 2026: "a simple tool to manage daily action items and follow-ups that I may otherwise
-- forget"; approved: private to the person who adds them). Only the text is required. A reminder can be moved without
-- touching the due date. Every status or reminder change, and every follow-up note, is kept as a dated note. Nothing
-- is deleted (completed actions stay searchable); the audit trigger records every change.
create table public.action_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  body text not null check (length(btrim(body)) between 2 and 500),
  person text check (length(person) <= 120),
  department text check (length(department) <= 120),
  equipment_tag text check (length(equipment_tag) <= 120),
  ref text check (length(ref) <= 120),
  due_on date,
  remind_at timestamptz,
  status text not null default 'open' check (status in ('open', 'in_progress', 'waiting', 'done')),
  comment text check (length(comment) <= 2000),
  reminded_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index action_items_owner_idx on public.action_items (owner_id, status);
create index action_items_remind_idx on public.action_items (remind_at) where status <> 'done';

create table public.action_notes (
  id uuid primary key default gen_random_uuid(),
  action_id uuid not null references public.action_items (id),
  owner_id uuid not null default auth.uid(),
  kind text not null default 'note' check (kind in ('note', 'status', 'reminder', 'created')),
  body text not null check (length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index action_notes_action_idx on public.action_notes (action_id, created_at);

alter table public.action_items enable row level security;
alter table public.action_notes enable row level security;
create policy action_items_own on public.action_items for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy action_notes_own on public.action_notes for all to authenticated using (owner_id = auth.uid())
  with check (owner_id = auth.uid() and exists (select 1 from public.action_items a where a.id = action_id and a.owner_id = auth.uid()));
revoke all on public.action_items, public.action_notes from anon;
revoke delete, truncate on public.action_items, public.action_notes from authenticated;

-- history: creation, status and reminder changes become dated notes; completed_at follows the status
create or replace function public.action_items_track() returns trigger language plpgsql security definer set search_path = public as $$
declare lbl jsonb := '{"open":"Open","in_progress":"In progress","waiting":"Waiting for others","done":"Completed"}';
begin
  if tg_op = 'INSERT' then
    insert into public.action_notes (action_id, owner_id, kind, body) values (new.id, new.owner_id, 'created', 'Added');
    if new.status = 'done' then new.completed_at := now(); end if;
    return new;
  end if;
  new.updated_at := now();
  if new.status is distinct from old.status then
    new.completed_at := case when new.status = 'done' then now() else null end;
    insert into public.action_notes (action_id, owner_id, kind, body)
      values (new.id, new.owner_id, 'status', case when old.status = 'done' then 'Reopened · ' else '' end || (lbl ->> new.status));
  end if;
  if new.remind_at is distinct from old.remind_at then
    new.reminded_at := null;
    insert into public.action_notes (action_id, owner_id, kind, body)
      values (new.id, new.owner_id, 'reminder', case when new.remind_at is null then 'Reminder removed' else 'Reminder set for ' || to_char(new.remind_at at time zone 'Asia/Kuwait', 'Dy DD Mon HH24:MI') end);
  end if;
  return new;
end $$;
revoke all on function public.action_items_track() from public, anon;
create trigger action_items_track_ins after insert on public.action_items for each row execute function public.action_items_track();
create trigger action_items_track_upd before update on public.action_items for each row execute function public.action_items_track();
create trigger action_items_audit after insert or update or delete on public.action_items for each row execute function public.audit_row_change();
create trigger action_notes_audit after insert or update or delete on public.action_notes for each row execute function public.audit_row_change();

-- reminders: the database's cron calls the edge function action-reminders every minute (same secret as shift alerts)
select cron.schedule('action-reminders', '* * * * *', $job$
  select net.http_post(
    url := 'https://fhnqaurtryfmmomvzrpl.supabase.co/functions/v1/action-reminders',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select cron_secret from public.push_config where id)),
    body := '{}'::jsonb
  ) where exists (select 1 from public.action_items where status <> 'done' and remind_at <= now() and (reminded_at is null or reminded_at < remind_at));
$job$);
