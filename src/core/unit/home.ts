// The Unit home page (owner, 29 Nov 2026: "a smart navigation menu, not a detailed operational report"). Pure
// summaries of what the dedicated pages already work out; nothing here judges a value on its own.
import type { Check, TrainId } from '../logbook/board';
import type { ProductCard } from '../logbook/products';
import type { DueState } from '../logbook/schedule';
import { dueFor } from '../logbook/schedule';
import { livePhase, type LivePhase, type PhaseStep } from '../shutdown/livePhase';

// ── Unit log: one count per train (owner chose: off target + IOW + what this log left blank; 29 Nov 2026) ─────────
/** A reading the log normally carries but this log left blank or partly blank. Lab gaps and limits the e-logbook never
 *  records are not counted: they would keep the card red every shift (20 of them per train on 28 Nov). */
export const blankInLog = (c: Check) => c.state === 'grey' && !!c.note && (c.note === 'not in this log' || /\bnot read$/.test(c.note));
export const toCheck = (c: Check) => c.state === 'bad' || c.state === 'off' || c.state === 'chk' || blankInLog(c);
export interface TrainSummary { train: TrainId; feed: string | null; wabt: string | null; count: number }
export function trainSummary(checks: Check[], train: TrainId): TrainSummary {
  const cs = checks.filter((c) => c.train === train);
  const val = (id: string) => cs.find((c) => c.paramId === id)?.value ?? null;
  return { train, feed: val('FEED-RATE'), wabt: val('FB-CAT'), count: new Set(cs.filter(toCheck).map((c) => c.paramId)).size };
}

/** Each product's spec state: red off-spec (beyond spec / IOW), amber warning (outside the normal range), green on
 *  spec, grey when nothing of it is judged; `late` when a scheduled test is overdue. */
export type SpecState = 'on' | 'warn' | 'off' | 'none';
export function productStates(cards: ProductCard[], due: DueState[]): { name: string; state: SpecState; late: boolean }[] {
  return cards.map((c) => {
    const st = c.values.map((v) => v.state);
    const state: SpecState = st.some((s) => s === 'breach' || s === 'critical') ? 'off' : st.includes('off') ? 'warn' : st.includes('normal') ? 'on' : 'none';
    const late = c.values.some((v) => !!dueFor(due, v.sample.material, v.sample.equipment, v.component)?.overdue);
    return { name: c.def.name, state, late };
  });
}

// ── Live tracker: active while its start-up is not complete (owner: never show an old shutdown as current) ─────────
export interface LiveCard { active: boolean; title: string | null; phase: LivePhase | null; line: string | null }
export function liveCard(t: { title: string; eventStart: string | null; eventEnd: string | null } | null, steps: (PhaseStep & { title?: string })[], today: string, handoverAt: number | null, now: number): LiveCard {
  const none: LiveCard = { active: false, title: null, phase: null, line: null };
  if (!t || !t.eventStart || t.eventStart > today) return none;
  const phase = livePhase(handoverAt, now, steps);
  if (phase === 'service') return none;
  if (!steps.length && t.eventEnd && t.eventEnd < today) return none;           // no start-up recorded and the dates are over
  const counted = steps.filter((s) => s.status !== 'not_required' && s.kind !== 'hold');
  const day = t.eventEnd ? `Day ${dayNo(today) - dayNo(t.eventStart) + 1} of ${dayNo(t.eventEnd) - dayNo(t.eventStart) + 1}` : null;
  const line = phase === 'startup' ? `Start-up · ${counted.filter((s) => s.status === 'done').length} of ${counted.length} steps done` : phase === 'mi' ? `M & I${day ? ` · ${day}` : ''}` : `Operations${day ? ` · ${day}` : ''}`;
  return { active: true, title: t.title, phase, line };
}
const dayNo = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / 864e5);

// ── Next shutdown: name, scope, date, days left, tentative or confirmed ──────────────────────────────────────────
export interface DownEvent { title: string; unit: string | null; start: string; end: string; tentative: boolean }
export interface NextDown extends DownEvent { running: boolean; days: number }
/** The shutdown running today, else the next one to start (tentative ones included, and marked). */
export function nextShutdown(events: DownEvent[], today: string): NextDown | null {
  const e = [...events].sort((a, b) => a.start.localeCompare(b.start)).find((x) => x.end >= today);
  if (!e) return null;
  const running = e.start <= today;
  return { ...e, running, days: running ? dayNo(today) - dayNo(e.start) + 1 : dayNo(e.start) - dayNo(today) };
}
