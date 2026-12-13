import { describe, expect, it } from 'vitest';
import { freshness, lastEndedShift } from '../fresh';

const at = (kwTime: string) => Date.parse(`${kwTime}+03:00`);

describe('lastEndedShift', () => {
  it('knows which shift ended last on the Kuwait clock (a night belongs to the day it starts)', () => {
    expect(lastEndedShift(at('2026-12-13T06:44:00'))).toEqual({ date: '2026-12-12', shift: 'Night' });
    expect(lastEndedShift(at('2026-12-13T15:00:00'))).toEqual({ date: '2026-12-13', shift: 'Morning' });
    expect(lastEndedShift(at('2026-12-13T23:00:00'))).toEqual({ date: '2026-12-13', shift: 'Afternoon' });
    expect(lastEndedShift(at('2026-12-13T03:00:00'))).toEqual({ date: '2026-12-12', shift: 'Afternoon' });
  });
});

describe('freshness', () => {
  it('at 6:44 with Saturday Afternoon shown: the night log is not in yet, lab due 06:45, next run 06:50', () => {
    expect(freshness({ date: '2026-12-12', shift: 'Afternoon' }, at('2026-12-13T06:44:00'))).toMatchObject({
      missing: { date: '2026-12-12', shift: 'Night' }, labDue: '06:45', nextRun: '06:50', late: false });
  });
  it('is quiet once the night log is in', () => {
    expect(freshness({ date: '2026-12-12', shift: 'Night' }, at('2026-12-13T06:44:00'))).toBeNull();
  });
  it('turns late 30 minutes after the latest arrival seen', () => {
    expect(freshness({ date: '2026-12-12', shift: 'Afternoon' }, at('2026-12-13T07:30:00'))).toMatchObject({ late: true, labDue: null, nextRun: '14:50' });
    expect(freshness({ date: '2026-12-12', shift: 'Night' }, at('2026-12-13T15:20:00'))).toMatchObject({ missing: { shift: 'Morning' }, late: false, nextRun: '22:50' });
  });
});
