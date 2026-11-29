// Action Tracker reminders (owner, 29 Nov 2026). The database's cron calls this every minute while a reminder is due
// (header x-cron-secret from push_config). Each due action is sent once to its owner's phones as a push notification,
// then marked reminded; moving the reminder in the app makes it due again. Nothing else is changed.
import webpush from 'npm:web-push@3';

const URL_ = Deno.env.get('SUPABASE_URL')!;
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const rest = (path: string, init: RequestInit = {}) => fetch(`${URL_}/rest/v1/${path}`, {
  ...init, headers: { apikey: SERVICE, authorization: `Bearer ${SERVICE}`, 'content-type': 'application/json', ...(init.headers ?? {}) },
});
async function rows<T>(path: string): Promise<T[]> {
  const r = await rest(path);
  if (!r.ok) throw new Error(`${path.split('?')[0]}: ${r.status}`);
  return (await r.json()) as T[];
}
interface Item { id: string; owner_id: string; body: string; person: string | null; due_on: string | null; remind_at: string; reminded_at: string | null }
interface Sub { id: string; user_id: string; endpoint: string; p256dh: string; auth: string }
const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'POST only' });
  const [cfg] = await rows<{ vapid_public: string | null; vapid_private: string | null; cron_secret: string }>('push_config?id=eq.true&select=vapid_public,vapid_private,cron_secret');
  if (!cfg || req.headers.get('x-cron-secret') !== cfg.cron_secret) return json(401, { error: 'secret' });
  if (!cfg.vapid_public || !cfg.vapid_private) return json(500, { error: 'push keys not set' });
  webpush.setVapidDetails('https://ops12ards.com', cfg.vapid_public, cfg.vapid_private);
  const now = new Date().toISOString();
  const due = (await rows<Item>(`action_items?status=neq.done&remind_at=lte.${encodeURIComponent(now)}&select=id,owner_id,body,person,due_on,remind_at,reminded_at&limit=50`))
    .filter((a) => !a.reminded_at || a.reminded_at < a.remind_at);
  if (!due.length) return json(200, { due: 0 });
  const owners = [...new Set(due.map((a) => a.owner_id))];
  const subs = await rows<Sub>(`push_subscriptions?user_id=in.(${owners.join(',')})&select=id,user_id,endpoint,p256dh,auth`);
  let sent = 0, failed = 0;
  const gone: string[] = [];
  for (const a of due) {
    const msg = JSON.stringify({ title: 'Action reminder', body: [a.body, [a.person, a.due_on ? `due ${day(a.due_on)}` : null].filter(Boolean).join(' · ')].filter(Boolean).join('\n'),
      tag: `action-${a.id}`, url: `./shutdowns?section=actions&open=${a.id}` });
    const mine = subs.filter((s) => s.user_id === a.owner_id);
    const res = await Promise.allSettled(mine.map((s) => webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, msg, { TTL: 86400, urgency: 'high' })));
    res.forEach((r, i) => {
      if (r.status === 'fulfilled') sent += 1;
      else { failed += 1; const code = (r.reason as { statusCode?: number }).statusCode; if (code === 404 || code === 410) gone.push(mine[i].id); }
    });
    await rest(`action_items?id=eq.${a.id}`, { method: 'PATCH', headers: { prefer: 'return=minimal' }, body: JSON.stringify({ reminded_at: now }) });
  }
  if (gone.length) await rest(`push_subscriptions?id=in.(${[...new Set(gone)].join(',')})`, { method: 'DELETE', headers: { prefer: 'return=minimal' } });
  return json(200, { due: due.length, sent, failed });
});
