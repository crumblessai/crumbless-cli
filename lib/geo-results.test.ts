import { afterEach, expect, test } from 'bun:test';
import { api } from './api.ts';
import { geoResultLines } from './geo-results.ts';
const id = '33333333-3333-4333-8333-333333333333';
const generation = { resultId: id, artifactIds: [], retainedResultIds: [id], warnings: ['output_retained'], candidates: [], artifacts: [] };
const original = globalThis.fetch;
afterEach(() => { globalThis.fetch = original; delete process.env.PUBLIC_APP_URL; });

test('GEO and SEO CLI preserve retained result references instead of reporting generated success', () => {
  const lines = geoResultLines({ ok: false, generated: 0, geoGeneration: generation } as never);
  expect(lines.some(line => line.includes(id))).toBe(true);
  expect(lines.some(line => line.includes('Saved assets: 0'))).toBe(true);
  expect(lines.some(line => line.includes('Review saved work'))).toBe(true);
});
test('read-only CLI recovery uses GET and never spends or repeats a generation request', async () => {
  process.env.PUBLIC_APP_URL = 'https://cli-fixture.invalid';
  const calls: Array<{ url: string; method: string }> = [];
  globalThis.fetch = (async (url, options) => {
    calls.push({ url: String(url), method: options?.method ?? 'GET' });
    return Response.json({ results: [], next: null });
  }) as typeof fetch;
  expect(await api.geoResults('fixture-token', 'original')).toEqual({ results: [], next: null });
  expect(calls).toEqual([{ url: 'https://cli-fixture.invalid/api/v1/brands/original/geo?results=1', method: 'GET' }]);
});
