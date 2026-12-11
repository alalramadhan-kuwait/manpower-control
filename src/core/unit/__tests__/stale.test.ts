import { describe, expect, it } from 'vitest';
import { staleSince } from '../stale';

describe('staleSince', () => {
  const now = Date.parse('2026-12-11T12:00:00Z');
  it('is quiet within 9 hours of the last export', () => {
    expect(staleSince('2026-12-11T04:00:00Z', now)).toBeNull();
    expect(staleSince(null, now)).toBeNull();
  });
  it('says since when (Kuwait time) after 9 hours', () => {
    expect(staleSince('2026-11-30T19:50:00Z', now)).toEqual({ hours: 256, since: 'Mon 30 Nov 22:50' });
  });
});
