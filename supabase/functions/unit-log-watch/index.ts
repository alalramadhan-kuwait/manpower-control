// Unit log watchdog (owner, 11 Dec 2026). The database's cron calls this only when nothing has come from the Mac's
// export for 9 hours (header x-cron-secret from push_config). It sends "Unit log stopped" to every phone with Unit log
// alerts on, then records the warning so it is sent once per stop (again after 24 hours if it is still stopped).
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
const H = 3600_000;
const kw = (iso: string) => new Date(Date.parse(iso) + 3 * H).toISOString();
const label = (iso: string) => { const d = new Date(Date.parse(iso) + 3 * H); return `${d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })} ${kw(iso).slice(11, 16)}`; };

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'POST only' });
  const [cfg] = await rows<{ vapid_public: string | null; vapid_private: string | null; cron_secret: string }>('push_config?id=eq.true&select=vapid_public,vapid_private,cron_secret');
  if (!cfg || req.headers.get('x-cron-secret') !== cfg.cron_secret) return json(401, { error: 'secret' });
  if (!cfg.vapid_public || !cfg.vapid_private) return json(500, { error: 'push keys not set' });
  const keys = await rows<{ last_used_at: string | null }>('logbook_ingest_keys?revoked_at=is.null&select=last_used_at&order=last_used_at.desc.nullslast&limit=1');
  const last = keys[0]?.last_used_at ?? null;
  const [w] = await rows<{ warned_for: string | null; warned_at: string | null }>('unit_log_watch?id=eq.true&select=warned_for,warned_at');
  const now = Date.now();
  if (!last || now - Date.parse(last) < 9 * H) return json(200, { stopped: false });
  if (w && w.warned_for === last && w.warned_at && now - Date.parse(w.warned_at) < 24 * H) return json(200, { stopped: true, warned: 'already' });
  webpush.setVapidDetails('https://ops12ards.com', cfg.vapid_public, cfg.vapid_private);
  const subs = await rows<{ id: string; endpoint: string; p256dh: string; auth: string }>('push_subscriptions?unit_log_alerts=eq.true&select=id,endpoint,p256dh,auth');
  const hours = Math.floor((now - Date.parse(last)) / H);
  const msg = JSON.stringify({ title: 'Unit log stopped', body: `Nothing from the Mac's export since ${label(last)} (${hours} h). Check that the Mac is on and Outlook is open.`,
    tag: 'unitlog-stopped', url: './shutdowns' });
  const res = await Promise.allSettled(subs.map((s) => webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, msg, { TTL: 43200, urgency: 'high' })));
  await rest('unit_log_watch?id=eq.true', { method: 'PATCH', headers: { prefer: 'return=minimal' }, body: JSON.stringify({ warned_for: last, warned_at: new Date(now).toISOString() }) });
  return json(200, { stopped: true, sent: res.filter((r) => r.status === 'fulfilled').length, failed: res.filter((r) => r.status === 'rejected').length });
});
