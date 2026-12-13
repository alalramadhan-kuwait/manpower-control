// The Today page's unit part (owner, 13 Dec 2026): the latest ARDS log, judged by the same library as the Unit log.
import { attentionOf, type AttentionItem } from '@/core/logbook/attention';
import { checksOf } from '@/core/logbook/board';
import { productCards, shiftEnd } from '@/core/logbook/products';
import { scheduleStatus } from '@/core/logbook/schedule';
import { byShiftDesc, sameShift, type StoredLog } from '@/core/logbook/view';
import { productRows, trainGrid, verdict, type GridRow, type ProductRow, type Verdict } from '@/core/unit/today';
import type { Override } from '@/core/logbook/board';
import { fetchLabSamples, fetchLimits, fetchOverrides, fetchSchedule, fetchUnitLogs } from './unitLog';

export interface TodayUnit { log: StoredLog; lastReceived: string | null; grid: GridRow[]; overrides: Override[]; products: ProductRow[]; remarks: AttentionItem[]; moreRemarks: number; verdict: Verdict }

export async function fetchTodayUnit(): Promise<TodayUnit | null> {
  const [{ logs, lastReceived }, lib, lab, schedule, overrides] = await Promise.all([fetchUnitLogs(5), fetchLimits(), fetchLabSamples(10), fetchSchedule(), fetchOverrides().catch(() => [] as Override[])]);
  const ards = byShiftDesc(logs.filter((l) => l.kind === 'ards'));
  const log = ards[0];
  if (!log || !lib.limits.size) return null;
  const controller = logs.find((l) => l.kind === 'controller1' && sameShift(l, log)) ?? null;
  const checks = checksOf({ log, controller, lab, limits: lib.limits, matches: lib.matches, overrides, before: ards.slice(1, 13) });
  const [d, hm] = shiftEnd(log.date, log.shift).split(' ');
  const due = scheduleStatus(lab, schedule, new Date(Math.min(Date.now(), Date.parse(`${d}T${hm}:00+03:00`))));
  const grid = trainGrid(checks, log, lib.limits);
  const products = productRows(productCards(lab, shiftEnd(log.date, log.shift), log.date, lib.limits, lib.matches), log, due);
  const att = attentionOf(log, controller, ards.slice(1, 13));
  const high = att.filter((a) => a.level === 'high');
  return { log, lastReceived, grid, overrides, products, remarks: high.slice(0, 3), moreRemarks: att.length - Math.min(3, high.length), verdict: verdict(grid, products, overrides.length) };
}
