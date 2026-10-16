import { describe, expect, test } from 'bun:test';
import { formatPostQuota } from './display.ts';

describe('formatPostQuota', () => {
  test('keeps the legacy weekly quota fields', () => {
    expect(formatPostQuota({ used: 3, max: 30 })).toBe('3/30 posts this month');
  });

  test('prints the resolved quota through its compatible alias', () => {
    expect(formatPostQuota({ kind: 'resolved', used: 3, total: 90, max: 90, remaining: 87,
      admission: { allowed: true, reason: 'allowed' } })).toBe('3/90 posts this month');
  });

  test('tells explicit open apart from an absent balance', () => {
    expect(formatPostQuota({ kind: 'open' })).toBe('no limit');
  });

  // One-element rows: bun spreads a row into arguments, so a bare [] case would pass none.
  test.each(([
    { kind: 'unavailable', reason: 'counters_unavailable' },
    { kind: 'denied', reason: 'uncovered' },
    { kind: 'unknown', used: 0, max: 90 },
    undefined,
    null,
    'unknown',
    [],
    {},
    { used: 1 },
    { used: '1', max: 90 },
    { used: 1, max: '90' },
    { used: 0, max: null },
    { used: 0, max: Number.POSITIVE_INFINITY },
    { used: -1, max: 90 },
    { used: 1.5, max: 90 },
    { kind: 'resolved', used: 1, total: 90, max: 30 }
  ] as unknown[]).map((quota) => [quota]))('reports unavailable instead of fabricated or contradictory numbers: %j', (quota) => {
    expect(formatPostQuota(quota)).toBe('unavailable');
  });

  test('shows the canonical total without a legacy alias', () => {
    expect(formatPostQuota({ kind: 'resolved', used: 3, total: 90, remaining: 87,
      admission: { allowed: true, reason: 'allowed' } })).toBe('3/90 posts this month');
  });

  test('shows paused generation without hiding licensed capacity', () => {
    expect(formatPostQuota({ kind: 'resolved', used: 3, total: 90, max: 90, remaining: 87,
      admission: { allowed: false, reason: 'credits_exhausted' } })).toBe('3/90 posts this month (generation paused)');
  });
});
