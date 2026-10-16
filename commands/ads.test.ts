import { afterEach, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const command = new URL('./ads.ts', import.meta.url).href;
const base = {
  summary: { campaigns: [], totals: { spend: 0, impressions: 0, clicks: 0, active: 0, proposed: 0 } },
  adAccounts: [], candidates: []
};
const homes: string[] = [];
afterEach(() => { for (const home of homes.splice(0)) { rmSync(home, { recursive: true, force: true }); } });

function runAds(data: Record<string, unknown>, opts: Record<string, unknown> = {}, status = 200) {
  const home = mkdtempSync(join(tmpdir(), 'crumbless-cli-ads-'));
  homes.push(home);
  const config = join(home, '.config', 'crumbless');
  mkdirSync(config, { recursive: true });
  writeFileSync(join(config, 'session.json'), JSON.stringify({ access_token: 'fixture-token', refresh_token: 'fixture-refresh',
    expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'fixture', email: 'fixture@example.invalid' } }));
  const script = `
    globalThis.fetch = async (input, options) => {
      if (String(input) !== 'https://cli-ads.invalid.test/api/v1/brands/fixture/ads'
        || options?.headers?.Authorization !== 'Bearer fixture-token') {
        throw new Error('Unexpected network request');
      }
      return new Response(JSON.stringify(${JSON.stringify(data)}), {
        status: ${status}, headers: { 'content-type': 'application/json' }
      });
    };
    const { cmdAds } = await import(${JSON.stringify(command)});
    await cmdAds('fixture', ${JSON.stringify(opts)});
  `;
  const result = spawnSync(process.execPath, ['--eval', script], {
    cwd: home, env: { HOME: home, PATH: process.env.PATH ?? '', PUBLIC_APP_URL: 'https://cli-ads.invalid.test',
      NO_COLOR: '1', TERM: 'dumb' }, encoding: 'utf8', timeout: 5000
  });
  expect(result.error).toBeUndefined();
  expect(result.status, result.stderr || result.stdout).toBe(status === 200 ? 0 : 1);
  return `${result.stdout}\n${result.stderr}`;
}

test('shows retained Ads work without suggesting new generation on a billing outage', () => {
  const output = runAds({ ...base, adsEnabled: false, accessState: 'unavailable',
    adAccounts: [{ id: 'account-1', platform: 'metaads', name: 'Retained account', status: 'active' }],
    summary: { ...base.summary, campaigns: [{ id: '11111111-1111-4111-8111-111111111111',
      name: 'Retained campaign', platform: 'metaads', ad_type: 'boost', status: 'paused',
      budget_amount: 10, budget_type: 'daily' }] } });
  expect(output).toContain('Ads access could not be checked');
  expect(output).toContain('Retained campaign');
  expect(output).toContain('Retained account');
  expect(output).not.toContain('--propose');
});

test('does not suggest a paid proposal when access is denied or cannot be checked', () => {
  for (const accessState of ['denied', 'unavailable']) {
    const output = runAds({ ...base, adsEnabled: false, accessState });
    expect(output).not.toContain('--propose');
    expect(output).not.toContain('Nessuna campagna');
  }
});

test('does not infer paid permission from an older response without an access state', () => {
  const output = runAds({ ...base, adsEnabled: true });
  expect(output).toContain('Ads access could not be checked');
  expect(output).not.toContain('--propose');
});

test('keeps the first-campaign guidance for confirmed Ads access', () => {
  const output = runAds({ ...base, adsEnabled: true, accessState: 'available' });
  expect(output).toContain('--propose');
});

test('does not offer an unavailable launch after saving a proposal', () => {
  const output = runAds({ id: '11111111-1111-4111-8111-111111111111' },
    { create: true, name: 'Campaign', headline: 'Message' });
  expect(output).toContain('Proposal 11111111-1111-4111-8111-111111111111');
  expect(output).not.toContain('--approve');
});

test('labels retained totals as saved history and directs manual provider review', () => {
  const output = runAds({ ...base, adsEnabled: false, accessState: 'unavailable',
    summary: { ...base.summary, totals: { ...base.summary.totals, spend: 12, active: 1 },
      campaigns: [{ id: '11111111-1111-4111-8111-111111111111', name: 'Possibly running',
        status: 'active', platform: 'metaads', ad_type: 'boost', budget_amount: 10,
        budget_type: 'daily', zernio_ad_id: 'provider-ad' }] } });
  expect(output).toContain('Saved spend 12.00');
  expect(output).toContain('Stored as active 1');
  expect(output).toContain('Check and stop live ads in the ad platform.');
});

test('never reports a metric refresh when syncing only ad accounts', () => {
  const output = runAds({ ok: true, accounts: 2, metrics: 0 }, { sync: true });
  expect(output).toContain('Accounts: 2');
  expect(output).toContain('Ad metrics are not refreshed here.');
});

test('labels a confirmed rejection as local rather than a provider stop', () => {
  const output = runAds({ ok: true }, { reject: 'campaign-1' });
  expect(output).toContain('Local proposal rejected; no ad-platform change made.');
});

test.each([{ pause: 'campaign-1' }, { delete: 'campaign-1' }, { reject: 'campaign-1' }])(
  'does not describe an unconfirmed %p as a provider stop', opts => {
    const output = runAds({ error: 'ads_status_unconfirmed' }, opts, 503);
    expect(output).toContain('No change was sent to the ad platform.');
    expect(output).toContain('Check and stop live ads in the ad platform.');
    expect(output).not.toContain('Deleted (cancelled on platform');
  }
);

test('warns that ad metrics remain unverified after a failed sync', () => {
  const output = runAds({ error: 'ads_metrics_unconfirmed', accounts: 2, metrics: 0, failed: 1 },
    { sync: true }, 503);
  expect(output).toContain('Ad metrics are not refreshed here.');
  expect(output).toContain('Check and stop live ads in the ad platform.');
});
