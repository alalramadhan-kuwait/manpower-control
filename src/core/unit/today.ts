// The Today page's unit part (owner, 13 Dec 2026, from the interview: "how is the unit running" first; key figures per
// train; important remarks only; the crew coming on large; products with flow and four results each). Pure: works
// on what the Unit log already reads and judges, so Today and the Unit log always agree.
import { reactorStrip, type Check, type St } from '../logbook/board';
import type { Limit } from '../logbook/limits';
import type { ProductCard, ProductValue } from '../logbook/products';
import type { DueState } from '../logbook/schedule';
import { dueFor } from '../logbook/schedule';
import type { StoredLog } from '../logbook/view';

export type TrainSide = 'TR-1' | 'TR-2';
export interface Cell { value: string | null; st: St; note?: string }
export interface GridRow { key: string; label: string; unit: string; cells: Record<TrainSide, Cell> }

/** The same key figures as the train cards on the Unit log, plus the highest reactor ΔP with its reactor. */
export const TODAY_KPI: { id: string; label: string; unit: string }[] = [
  { id: 'FEED-RATE', label: 'Feed', unit: 'KBPD' }, { id: 'FB-CAT', label: 'WABT', unit: '°F' }, { id: 'OCR-TIN', label: 'OCR in', unit: '°F' },
  { id: 'OCR-MAXBED', label: 'OCR bed', unit: '°F' }, { id: 'MAX-DP', label: 'Max ΔP', unit: 'psi' }, { id: 'RG-PURITY', label: 'H₂ purity', unit: '%' },
  { id: 'MEA-CONC', label: 'Rich MEA', unit: '%' }, { id: 'H1-SKIN', label: 'Skin max', unit: '°F' }, { id: 'H1-INJW', label: 'Inj. water', unit: 'gpm' },
];
const RANK: Record<St, number> = { bad: 0, off: 1, chk: 2, grey: 3, ok: 4 };

export function trainGrid(checks: Check[], log: StoredLog, limits: Map<string, Limit>): GridRow[] {
  return TODAY_KPI.map((k) => {
    const cells = {} as Record<TrainSide, Cell>;
    for (const t of ['TR-1', 'TR-2'] as TrainSide[]) {
      if (k.id === 'MAX-DP') {
        const dp = reactorStrip(log, limits, t).dp.filter((c) => c.value !== null);
        const top = dp.reduce<(typeof dp)[number] | null>((m, c) => (!m || Number(c.value) > Number(m.value) || (Number(c.value) === Number(m.value) && RANK[c.st] < RANK[m.st]) ? c : m), null);
        // the worst state among the five, so a reactor beyond its own limit still shows even if another is higher
        const worst = dp.reduce<St>((w, c) => (RANK[c.st] < RANK[w] ? c.st : w), 'ok');
        cells[t] = top ? { value: top.value, st: worst, note: top.name === 'OCR' ? 'OCR' : `R-${top.name}` } : { value: null, st: 'grey' };
      } else {
        const c = checks.find((x) => x.paramId === k.id && x.train === t);
        cells[t] = { value: c?.value ?? null, st: c?.state ?? 'grey' };
      }
    }
    return { key: k.id, label: k.label, unit: k.unit, cells };
  });
}

// ── Products: flow and destination from the log, four main results each ────────────────────────────────────────────
const PREFER = ['H₂S', 'API', 'Sulphur', 'Colour', '95%', 'RVP', 'Flash', 'Conradson', 'Pour', 'Cloud'];
const bad = (v: ProductValue) => v.state === 'off' || v.state === 'breach' || v.state === 'critical';
/** The results shown first: beyond the spec, then those with a spec, then API / Sulphur / Colour …, up to four. */
export function mainResults(values: ProductValue[], n = 4): ProductValue[] {
  const score = (v: ProductValue) => (bad(v) ? 0 : v.limit ? 1 : 2) * 100 + (PREFER.indexOf(v.label) < 0 ? 99 : PREFER.indexOf(v.label));
  return [...values].sort((a, b) => score(a) - score(b)).slice(0, n);
}
export interface Flow { product: string; value: string | null; unit: string | null; route: string | null }
const FLOW_OF: Record<string, RegExp> = { NAPHTHA: /^naphtha/i, DISTILLATE: /^distillate/i, 'FRAC. RESIDUE': /^(lsar|residue)/i };
export interface ProductRow { name: string; when: string | null; flows: Flow[]; results: (ProductValue & { late: boolean })[]; lateTests: string[] }
export function productRows(cards: ProductCard[], log: StoredLog, due: DueState[]): ProductRow[] {
  const flows = (log.products ?? []).map((p) => ({ product: p.product, value: p.value, unit: p.unit, route: p.route }));
  return cards.map((c) => {
    const re = FLOW_OF[c.def.material];
    const mine = flows.filter((f) => re?.test(f.product));
    if (c.def.material === 'DISTILLATE') mine.push(...flows.filter((f) => /^diesel/i.test(f.product)));
    const late = (v: ProductValue) => !!dueFor(due, v.sample.material, v.sample.equipment, v.component)?.overdue;
    return { name: c.def.name.replace(' (LSAR)', ''), when: c.when, flows: mine, results: mainResults(c.values).map((v) => ({ ...v, late: late(v) })),
      lateTests: c.values.filter(late).map((v) => v.label) };
  });
}

// ── The verdict line ───────────────────────────────────────────────────────────────────────────────────────────────
export interface Verdict { overrides: number; off: number; late: number }
export function verdict(grid: GridRow[], products: ProductRow[], overrides: number): Verdict {
  const gridOff = grid.flatMap((r) => Object.values(r.cells)).filter((c) => c.st === 'off' || c.st === 'bad').length;
  const prodOff = products.flatMap((p) => p.results).filter(bad).length;
  return { overrides, off: gridOff + prodOff, late: products.reduce((n, p) => n + p.lateTests.length, 0) };
}

// ── Shifts: the one on now (or coming on) first ─────────────────────────────────────────────────────────────────────
const END: Record<string, string> = { M: '14:00', A: '22:00', N: '30:00' };
/** Today's shifts from the one running or coming on next (Kuwait clock, "HH:MM"); another date starts at Morning. */
export function shiftOrder<T extends { state: string }>(crews: T[], nowHM: string | null): { crew: T; label: 'now' | 'next' | 'then' | null }[] {
  const order = ['M', 'A', 'N'];
  const working = order.map((s) => crews.find((c) => c.state === s)).filter((c): c is T => !!c);
  if (!nowHM) return working.map((crew) => ({ crew, label: null }));
  const i = Math.max(0, working.findIndex((c) => nowHM < END[c.state]));
  return [...working.slice(i), ...working.slice(0, i)].map((crew, k) => ({ crew, label: k === 0 ? 'now' : k === 1 ? 'next' : 'then' }));
}
