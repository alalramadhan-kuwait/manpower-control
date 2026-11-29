import { describe, expect, it } from 'vitest';
import type { Check } from '../../logbook/board';
import { liveCard, nextShutdown, trainSummary } from '../home';

const ck = (paramId: string, train: Check['train'], state: Check['state'], note: string | null = null, value: string | null = null): Check =>
  ({ paramId, section: null, train, label: paramId, value, unit: '', band: '', state, limit: {} as Check['limit'], note });

describe('trainSummary', () => {
  it('counts off target, IOW, check and blank-in-this-log; not lab gaps or never-logged limits', () => {
    const checks = [
      ck('FEED-RATE', 'TR-1', 'ok', null, '40'), ck('FB-CAT', 'TR-1', 'ok', null, '650'),
      ck('A', 'TR-1', 'off'), ck('B', 'TR-1', 'bad'), ck('C', 'TR-1', 'chk'),
      ck('D', 'TR-1', 'grey', 'not in this log'), ck('E', 'TR-1', 'grey', '3 passes: 1 + 2 · 1 of 4 not read'),
      ck('F', 'TR-1', 'grey', 'not in the e-logbook'), ck('G', 'TR-1', 'grey', 'no sample that day'),
      ck('A', 'TR-2', 'off'),
    ];
    expect(trainSummary(checks, 'TR-1')).toEqual({ train: 'TR-1', feed: '40', wabt: '650', count: 5 });
    expect(trainSummary(checks, 'TR-2').count).toBe(1);
  });
});

describe('liveCard', () => {
  const t = { title: 'Example SD', eventStart: '2026-01-10', eventEnd: '2026-01-29' };
  const step = (status: 'not_started' | 'running' | 'done', startedAt: string | null = null) => ({ status, startedAt, doneAt: null, kind: 'step' as const });
  it('shows nothing once every start-up step is done (back in service)', () => {
    expect(liveCard(t, [step('done', 'x'), step('done', 'x')], '2026-01-30', null, 0).active).toBe(false);
  });
  it('shows the start-up progress while it runs', () => {
    expect(liveCard(t, [step('done', 'x'), step('running', 'x'), step('not_started')], '2026-01-28', null, 0)).toMatchObject({ active: true, phase: 'startup', line: 'Start-up · 1 of 3 steps done' });
  });
  it('shows the day of the shutdown before the start-up, and nothing before it starts', () => {
    expect(liveCard(t, [step('not_started')], '2026-01-12', null, 0).line).toBe('Operations · Day 3 of 20');
    expect(liveCard(t, [], '2026-01-05', null, 0).active).toBe(false);
    expect(liveCard(null, [], '2026-01-05', null, 0).active).toBe(false);
  });
});

describe('nextShutdown', () => {
  const ev = [
    { title: 'Past', unit: 'Train-1', start: '2026-01-01', end: '2026-01-20', tentative: false },
    { title: 'Later', unit: 'Whole unit', start: '2027-03-01', end: '2027-03-30', tentative: true },
    { title: 'Next', unit: 'Train-2', start: '2026-12-01', end: '2026-12-20', tentative: false },
  ];
  it('picks the next to start with its countdown', () => {
    expect(nextShutdown(ev, '2026-11-29')).toMatchObject({ title: 'Next', running: false, days: 2, tentative: false });
  });
  it('picks a running one with its day number', () => {
    expect(nextShutdown(ev, '2026-12-05')).toMatchObject({ title: 'Next', running: true, days: 5 });
    expect(nextShutdown(ev, '2027-04-01')).toBeNull();
  });
});
