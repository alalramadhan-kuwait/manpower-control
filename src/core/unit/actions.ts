// Action Tracker (owner, 29 Nov 2026: "a lightweight daily follow-up tool, not a complicated project management
// system"). Pure rules for the lists, the home counts and the reminder presets. Kuwait time throughout.
export type ActionStatus = 'open' | 'in_progress' | 'waiting' | 'done';
export const STATUS_LABEL: Record<ActionStatus, string> = { open: 'Open', in_progress: 'In progress', waiting: 'Waiting for others', done: 'Completed' };
export interface Action {
  id: string; body: string; person: string | null; department: string | null; equipmentTag: string | null; ref: string | null;
  dueOn: string | null; remindAt: string | null; status: ActionStatus; comment: string | null; completedAt: string | null; createdAt: string; updatedAt: string;
}
export interface ActionNote { id: string; actionId: string; kind: 'note' | 'status' | 'reminder' | 'created'; body: string; createdAt: string }

const KW = 3 * 3600_000;
/** The Kuwait calendar date of an instant. */
export const kwDate = (iso: string) => new Date(Date.parse(iso) + KW).toISOString().slice(0, 10);
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const addMonth = (d: string) => { const [y, m, dd] = d.split('-').map(Number); const t = new Date(Date.UTC(y, m, 1)); const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate(); return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(Math.min(dd, last)).padStart(2, '0')}`; };
/** A reminder on a Kuwait date, at 07:00 unless a time is given. */
export const remindOn = (date: string, time = '07:00') => new Date(`${date}T${time}:00+03:00`).toISOString();
export type Preset = 'tomorrow' | 'week' | 'month';
export const PRESET_LABEL: Record<Preset, string> = { tomorrow: 'Tomorrow', week: 'Next week', month: 'Next month' };
export const presetDate = (p: Preset, today: string) => (p === 'tomorrow' ? addDays(today, 1) : p === 'week' ? addDays(today, 7) : addMonth(today));

export const isOverdue = (a: Action, today: string) => a.status !== 'done' && !!a.dueOn && a.dueOn < today;
/** Needs a look today: the reminder is today or earlier, or it is due today (and not already overdue). */
export const isToday = (a: Action, today: string) => a.status !== 'done' && !isOverdue(a, today) && ((!!a.remindAt && kwDate(a.remindAt) <= today) || a.dueOn === today);
export const isWaiting = (a: Action) => a.status === 'waiting';

export function homeCounts(list: Action[], today: string) {
  return { overdue: list.filter((a) => isOverdue(a, today)).length, today: list.filter((a) => isToday(a, today)).length, waiting: list.filter(isWaiting).length };
}

export type Bucket = 'overdue' | 'today' | 'waiting' | 'open' | 'done';
export const BUCKET_LABEL: Record<Bucket, string> = { overdue: 'Overdue', today: 'Today', waiting: 'Waiting for others', open: 'Open', done: 'Completed' };
export const bucketOf = (a: Action, today: string): Bucket =>
  a.status === 'done' ? 'done' : isOverdue(a, today) ? 'overdue' : isToday(a, today) ? 'today' : a.status === 'waiting' ? 'waiting' : 'open';

export interface ActionFilter { q: string; person: string | null; department: string | null; equipment: string | null; status: ActionStatus | null }
export function filterActions(list: Action[], f: ActionFilter): Action[] {
  const q = f.q.trim().toLowerCase();
  return list.filter((a) => (!f.person || a.person === f.person) && (!f.department || a.department === f.department) && (!f.equipment || a.equipmentTag === f.equipment)
    && (!f.status || a.status === f.status)
    && (!q || [a.body, a.person, a.department, a.equipmentTag, a.ref, a.comment].some((x) => x?.toLowerCase().includes(q))));
}
/** Open actions grouped Overdue → Today → Waiting → Open (each by due date, then newest); completed ones newest first. */
export function grouped(list: Action[], today: string): { bucket: Bucket; items: Action[] }[] {
  const order: Bucket[] = ['overdue', 'today', 'waiting', 'open', 'done'];
  const by = (a: Action, b: Action) => (a.dueOn ?? '9999').localeCompare(b.dueOn ?? '9999') || b.createdAt.localeCompare(a.createdAt);
  return order.map((bucket) => ({ bucket, items: list.filter((a) => bucketOf(a, today) === bucket).sort(bucket === 'done' ? (a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? '') : by) })).filter((g) => g.items.length);
}
/** Values typed before, most used first (person, department): suggestions instead of a directory to maintain. */
export function suggestions(list: Action[], key: 'person' | 'department'): string[] {
  const n = new Map<string, number>();
  for (const a of list) { const v = a[key]?.trim(); if (v) n.set(v, (n.get(v) ?? 0) + 1); }
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([v]) => v);
}
