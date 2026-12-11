// The Unit log stops when the Mac's export stops (owner, 11 Dec 2026: a 30 Nov - 11 Dec gap went unnoticed). The export
// runs every 8 hours, so nothing received for 9 hours means it has stopped.
export const STALE_HOURS = 9;
export function staleSince(lastReceived: string | null, now = Date.now()): { hours: number; since: string } | null {
  if (!lastReceived) return null;
  const h = (now - Date.parse(lastReceived)) / 3600_000;
  if (!(h >= STALE_HOURS)) return null;
  const d = new Date(Date.parse(lastReceived) + 3 * 3600_000);
  const since = `${d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })} ${d.toISOString().slice(11, 16)}`;
  return { hours: Math.floor(h), since };
}
