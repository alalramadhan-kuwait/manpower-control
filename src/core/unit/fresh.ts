// Is the log shown the latest one? (owner, 13 Dec 2026: at 6:44 the page still showed Saturday Afternoon while the
// night log was due.) The shift that ended last is worked out from the Kuwait clock; when the newest log stored is
// older, the page says which log is not in yet, when it usually arrives and when the next export runs. Arrival times
// are the e-mail receive times seen 15 Nov - 13 Dec 2026; export times are the Mac's (two runs per shift).
import { shiftKey } from '../logbook/view';

type Shift = 'Morning' | 'Afternoon' | 'Night';
/** When each shift's log e-mail arrived (Kuwait): earliest, median and latest seen. */
export const ARRIVES: Record<Shift, { from: string; median: string; to: string }> = {
  Night: { from: '06:03', median: '06:19', to: '06:54' },
  Morning: { from: '14:04', median: '14:37', to: '15:11' },
  Afternoon: { from: '22:07', median: '22:17', to: '22:46' },
};
/** The Mac's export runs (Kuwait). Approved 13 Dec 2026: two per shift, 06:30 / 06:55, 14:40 / 15:15, 22:30 / 22:55; until
 *  the Mac's schedule is changed it still runs once per shift, so these are the times it really runs now. */
export const EXPORT_RUNS = ['06:50', '14:50', '22:50'];
const LAB_DUE: Record<Shift, string> = { Night: '06:45', Morning: '14:45', Afternoon: '22:45' };
const LATE_AFTER_MIN = 30;

const KW = 3 * 3600_000;
const kw = (ms: number) => { const s = new Date(ms + KW).toISOString(); return { date: s.slice(0, 10), hm: s.slice(11, 16) }; };
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const plusMin = (hm: string, m: number) => { const t = Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3)) + m; return `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };

/** The shift that ended last at this moment: its date (a night belongs to the date it starts) and name. */
export function lastEndedShift(nowMs: number): { date: string; shift: Shift } {
  const { date, hm } = kw(nowMs);
  if (hm < '06:00') return { date: addDays(date, -1), shift: 'Afternoon' };
  if (hm < '14:00') return { date: addDays(date, -1), shift: 'Night' };
  if (hm < '22:00') return { date, shift: 'Morning' };
  return { date, shift: 'Afternoon' };
}

export interface Freshness {
  missing: { date: string; shift: Shift };
  arrives: { from: string; median: string; to: string };
  labDue: string | null;
  nextRun: string;
  late: boolean;
}
/** Null when the newest log is the shift that ended last (or newer); otherwise what is not in yet. */
export function freshness(latest: { date: string; shift: string | null } | null, nowMs: number): Freshness | null {
  const want = lastEndedShift(nowMs);
  if (latest && shiftKey(latest) >= shiftKey(want)) return null;
  const { hm } = kw(nowMs);
  const a = ARRIVES[want.shift];
  const nextRun = EXPORT_RUNS.find((r) => r > hm) ?? EXPORT_RUNS[0];
  const lab = LAB_DUE[want.shift];
  // the lab report of this window is still to come while the window's last run has not passed
  const labDue = hm < plusMin(lab, 10) && hm >= plusMin(a.from, -180) ? lab : null;
  return { missing: want, arrives: a, labDue, nextRun, late: hm >= plusMin(a.to, LATE_AFTER_MIN) || (want.shift === 'Afternoon' && hm < '06:00') };
}
