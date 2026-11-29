import { describe, expect, it } from 'vitest';
import { filterActions, grouped, homeCounts, presetDate, remindOn, suggestions, type Action } from '../actions';

const T = '2026-11-29';
let n = 0;
const a = (over: Partial<Action>): Action => ({ id: `a${++n}`, body: 'Example action', person: null, department: null, equipmentTag: null, ref: null, dueOn: null, remindAt: null,
  status: 'open', comment: null, completedAt: null, createdAt: '2026-11-20T05:00:00Z', updatedAt: '2026-11-20T05:00:00Z', ...over });

describe('action rules', () => {
  const list = [
    a({ dueOn: '2026-11-25' }),                                        // overdue
    a({ remindAt: remindOn(T) }),                                       // today (reminder 07:00 today)
    a({ dueOn: T }),                                                    // today (due today)
    a({ status: 'waiting', person: 'Engineer X', department: 'Rotating' }),
    a({ status: 'waiting', person: 'Engineer X' }),
    a({ remindAt: remindOn('2026-12-05') }),                            // open, later
    a({ status: 'done', dueOn: '2026-11-01', completedAt: '2026-11-02T05:00:00Z' }),
  ];
  it('counts overdue, today and waiting for the home card', () => {
    expect(homeCounts(list, T)).toEqual({ overdue: 1, today: 2, waiting: 2 });
  });
  it('groups the list in order and keeps completed ones apart', () => {
    expect(grouped(list, T).map((g) => [g.bucket, g.items.length])).toEqual([['overdue', 1], ['today', 2], ['waiting', 2], ['open', 1], ['done', 1]]);
  });
  it('reminds at 07:00 Kuwait time and works out the quick dates', () => {
    expect(remindOn('2026-11-30')).toBe('2026-11-30T04:00:00.000Z');
    expect(presetDate('tomorrow', T)).toBe('2026-11-30');
    expect(presetDate('week', T)).toBe('2026-12-06');
    expect(presetDate('month', '2027-01-31')).toBe('2027-02-28');
  });
  it('filters and searches, and suggests names typed before', () => {
    expect(filterActions(list, { q: 'rotating', person: null, department: null, equipment: null, status: null })).toHaveLength(1);
    expect(filterActions(list, { q: '', person: 'Engineer X', department: null, equipment: null, status: 'waiting' })).toHaveLength(2);
    expect(suggestions(list, 'person')).toEqual(['Engineer X']);
  });
});
