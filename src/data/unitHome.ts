// The Unit home page's figures, from the same fetchers and rules the dedicated pages use (owner, 29 Nov 2026).
import { checksOf } from '@/core/logbook/board';
import { productCards, shiftEnd } from '@/core/logbook/products';
import { LOG_COLS, toLog, type LogRow } from '@/core/logbook/rows';
import { scheduleStatus } from '@/core/logbook/schedule';
import { emailTime, titleCase } from '@/core/logbook/staff';
import { byShiftDesc, type StoredLog } from '@/core/logbook/view';
import { unitsOn } from '@/core/modes';
import { homeCounts } from '@/core/unit/actions';
import { fetchActions } from './actions';
import { liveCard, nextShutdown, productStates, trainSummary, type LiveCard, type NextDown, type SpecState, type TrainSummary } from '@/core/unit/home';
import { fetchOperationPlan } from './modes';
import { fetchDownEvents, fetchStartupSteps } from './sdPage';
import { supabase } from './supabase';
import { countNonSd, currentTracker, fetchTrackers } from './tracker';
import { fetchLabSamples, fetchLimits, fetchSchedule } from './unitLog';

export interface UnitHome {
  log: { log: StoredLog; controller: string | null; trains: TrainSummary[]; products: { name: string; state: SpecState; late: boolean }[] } | null;
  units: { code: string; label: string; down: boolean }[];
  live: LiveCard;
  next: NextDown | null;
  followUps: number;
  actions: { overdue: number; today: number; waiting: number } | null;
  lastReceived: string | null;
}

let lastReceived: string | null = null;
async function latestLog(): Promise<StoredLog | null> {
  const { data, error } = await supabase.from('unit_shift_logs').select(`${LOG_COLS},source_file`).eq('kind', 'ards').order('log_date', { ascending: false }).order('log_no', { ascending: false }).limit(6);
  if (error) throw error;
  lastReceived = (data as LogRow[]).reduce<string | null>((m, r) => (r.received_at && (!m || r.received_at > m) ? r.received_at : m), null);
  const logs = (data as (LogRow & { source_file: string | null })[]).map((r) => ({ ...toLog(r), emailedAt: emailTime(r.source_file) }));
  return byShiftDesc(logs)[0] ?? null;
}

export async function fetchUnitHome(today: string): Promise<UnitHome> {
  const [log, lib, lab, schedule, plan, events, trackers] = await Promise.all([
    latestLog(), fetchLimits(), fetchLabSamples(10), fetchSchedule(), fetchOperationPlan(), fetchDownEvents(), fetchTrackers().catch(() => []),
  ]);
  const actions = await fetchActions().then((l) => homeCounts(l, today)).catch(() => null);
  let logPart: UnitHome['log'] = null;
  if (log) {
    const checks = checksOf({ log, controller: null, lab, limits: lib.limits, matches: lib.matches, overrides: [], before: [] });
    const [d, hm] = shiftEnd(log.date, log.shift).split(' ');
    const asOf = new Date(Math.min(Date.now(), Date.parse(`${d}T${hm}:00+03:00`)));
    const ctl = (log.manpower ?? []).find((m) => m.role === 'Controller' || /^Controller$/i.test(m.position ?? ''));
    logPart = {
      log, controller: ctl ? titleCase(ctl.name) : null,
      trains: lib.limits.size ? [trainSummary(checks, 'TR-1'), trainSummary(checks, 'TR-2')] : [],
      products: productStates(productCards(lab, shiftEnd(log.date, log.shift), log.date, lib.limits, lib.matches), scheduleStatus(lab, schedule, asOf)),
    };
  }
  const units = plan.plan.units ?? [];
  const outages = events.map((e) => ({ id: e.id, units: e.unitCodes, start: e.start, end: e.end, title: e.title }));
  const status = unitsOn(today, { modes: [], periods: [], units, outages });
  const live = trackers.filter((t) => t.mode === 'live');
  const t = currentTracker(live, today);
  const steps = t?.eventId ? await fetchStartupSteps(t.eventId).catch(() => []) : [];
  const ho = t?.settings?.hoTarget ? Date.parse(String(t.settings.hoTarget)) : null;
  const followUps = (await Promise.all(live.map((x) => countNonSd(x.id).catch(() => 0)))).reduce((a, b) => a + b, 0);
  return {
    log: logPart,
    units: status.map(({ unit, down }) => ({ code: unit.code, label: unit.label, down: !!down })),
    live: liveCard(t, steps, today, ho, Date.now()),
    next: nextShutdown(events.map((e) => ({ title: e.title, unit: e.unit, start: e.start, end: e.end, tentative: e.tentative })), today),
    followUps,
    actions,
    lastReceived,
  };
}
