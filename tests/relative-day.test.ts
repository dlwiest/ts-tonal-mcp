import assert from 'node:assert/strict';
import test from 'node:test';
import { relativeDayLabel } from '../src/utils/relative-day.js';

const ZONE = 'America/New_York';

test('counts calendar days, not elapsed 24-hour periods', () => {
  // Friday 13:02 to Monday 09:57 local is 2.8 elapsed days but three calendar days.
  assert.equal(
    relativeDayLabel('2026-11-20T18:02:58Z', ZONE, new Date('2026-11-23T14:57:00Z')),
    '3 days ago'
  );
  // Last night's workout is Yesterday the next morning, not Today.
  assert.equal(
    relativeDayLabel('2026-11-22T23:30:00Z', ZONE, new Date('2026-11-23T13:00:00Z')),
    'Yesterday'
  );
  assert.equal(
    relativeDayLabel('2026-11-23T12:00:00Z', ZONE, new Date('2026-11-23T22:00:00Z')),
    'Today'
  );
});

test("uses the activity's time zone for the day boundary", () => {
  // 03:30 UTC on the 21st is 22:30 on the 20th in New York.
  const timestamp = '2026-11-21T03:30:00Z';
  const now = new Date('2026-11-21T14:00:00Z');
  assert.equal(relativeDayLabel(timestamp, ZONE, now), 'Yesterday');
  assert.equal(relativeDayLabel(timestamp, 'UTC', now), 'Today');
});

test('an unknown time zone falls back instead of throwing', () => {
  assert.doesNotThrow(() => relativeDayLabel('2026-11-20T18:00:00Z', 'Not/AZone'));
});
