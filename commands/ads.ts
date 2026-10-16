import ora from 'ora';
import { loadSession } from '../lib/auth.ts';
import { api } from '../lib/api.ts';
import { ok, warn, c, table } from '../lib/display.ts';

const ADS_HOLD_HINTS = {
  ads_status_unconfirmed: 'No change was sent to the ad platform. Check and stop live ads in the ad platform.',
  ads_metrics_unconfirmed: 'Ad metrics are not refreshed here. Check and stop live ads in the ad platform.'
} as const;

function failAds(error: unknown, spinner?: ReturnType<typeof ora>): never {
  const message = String(error);
  if (spinner) spinner.fail(message);
  else console.error(message);
  const hint = Object.entries(ADS_HOLD_HINTS).find(([code]) => message.includes(code))?.[1];
  if (hint) warn(hint);
  process.exit(1);
}

export async function cmdAds(
  slug: string,
  opts: {
    propose?: boolean;
    approve?: string;
    reject?: string;
    pause?: string;
    resume?: string;
    duplicate?: string;
    delete?: string;
    ad?: string;
    sync?: boolean;
    budget?: string;
    create?: boolean;
    platform?: string;
    name?: string;
    headline?: string;
    body?: string;
    url?: string;
    image?: string;
    goal?: string;
  }
) {
  const session = await loadSession();
  if (!session) {
    console.error('Session expired or not found. Run: crumbless login');
    process.exit(1);
  }
  const token = session.access_token;

  if (opts.sync) {
    const spinner = ora('Checking ad accounts…').start();
    try {
      const r = await api.adsAction(token, slug, { action: 'sync' });
      spinner.stop();
      ok(`Accounts: ${r.accounts ?? 0}. Ad metrics are not refreshed here.`);
    } catch (e) {
      failAds(e, spinner);
    }
    return;
  }

  if (opts.propose) {
    const spinner = ora('Proposing boosts from top organic posts…').start();
    try {
      const r = await api.adsAction(token, slug, { action: 'propose' });
      spinner.stop();
      ok(`Created ${r.created ?? 0} proposals from ${r.candidates ?? 0} candidates`);
    } catch (e) {
      failAds(e, spinner);
    }
    return;
  }

  if (opts.approve) {
    const spinner = ora(`Approving campaign ${opts.approve}…`).start();
    try {
      const r = await api.adsAction(token, slug, {
        action: 'approve',
        campaignId: opts.approve,
        budgetAmount: opts.budget ? Number(opts.budget) : undefined,
        goal: opts.goal
      });
      spinner.stop();
      ok(`Live on Zernio: ${r.zernioAdId}`);
    } catch (e) {
      failAds(e, spinner);
    }
    return;
  }

  if (opts.pause || opts.resume) {
    const next = opts.pause ? 'paused' : 'active';
    const id = opts.pause ?? opts.resume!;
    const spinner = ora(
      opts.ad
        ? `${opts.pause ? 'Pausing' : 'Resuming'} creative ${opts.ad}…`
        : `${opts.pause ? 'Pausing' : 'Resuming'} campaign ${id}…`
    ).start();
    try {
      const r = await api.adsAction(token, slug, {
        action: 'toggle',
        campaignId: id,
        ...(opts.ad ? { adId: opts.ad } : {}),
        next
      });
      spinner.stop();
      ok(opts.ad ? `Creative ${opts.ad} → ${r.next}` : `Campaign ${id} → ${r.next}`);
    } catch (e) {
      failAds(e, spinner);
    }
    return;
  }

  if (opts.reject) {
    try {
      await api.adsAction(token, slug, { action: 'reject', campaignId: opts.reject });
      ok('Local proposal rejected; no ad-platform change made.');
    } catch (e) {
      failAds(e);
    }
    return;
  }

  if (opts.duplicate) {
    const spinner = ora(`Duplicating campaign ${opts.duplicate}…`).start();
    try {
      const r = await api.adsAction(token, slug, { action: 'duplicate', campaignId: opts.duplicate });
      spinner.stop();
      ok(
        `Copy ${r.id} (${r.copiedCampaignId}) created paused — approve with: crumbless ads ${slug} --approve ${r.id}`
      );
    } catch (e) {
      failAds(e, spinner);
    }
    return;
  }

  if (opts.delete) {
    const spinner = ora(`Deleting campaign ${opts.delete}…`).start();
    try {
      await api.adsAction(token, slug, { action: 'delete', campaignId: opts.delete });
      spinner.stop();
      ok('Deleted (cancelled on platform + history kept)');
    } catch (e) {
      failAds(e, spinner);
    }
    return;
  }

  if (opts.create) {
    if (!opts.name || !opts.headline) {
      warn('--name and --headline are required for create');
      process.exit(1);
    }
    const spinner = ora('Creating standalone proposal…').start();
    try {
      const r = await api.adsAction(token, slug, {
        action: 'create',
        platform: opts.platform ?? 'metaads',
        name: opts.name,
        headline: opts.headline,
        body: opts.body,
        landingPageUrl: opts.url,
        imageUrl: opts.image,
        goal: opts.goal ?? 'traffic',
        budgetAmount: opts.budget ? Number(opts.budget) : 25
      });
      spinner.stop();
      ok(`Proposal ${r.id} saved. Launching is temporarily unavailable.`);
    } catch (e) {
      failAds(e, spinner);
    }
    return;
  }

  // Default: list
  const spinner = ora('Loading ads…').start();
  try {
    const data = await api.getAds(token, slug);
    spinner.stop();
    console.log(`\n${c.bold(slug)} — ads\n`);
    const canCreate = data.adsEnabled === true && data.accessState === 'available';
    if (data.accessState === 'denied') {
      warn('Ads access is unavailable for this brand. Saved campaigns and accounts remain visible.');
    } else if (!canCreate) {
      warn('Ads access could not be checked. Saved campaigns and accounts remain visible. Try again.');
    }
    if (data.summary.campaigns.length) {
      warn('Saved campaign status and metrics are not live provider data. Check and stop live ads in the ad platform.');
    }
    console.log(
      `Saved spend ${data.summary.totals.spend.toFixed(2)} · Recorded imp ${data.summary.totals.impressions} · Recorded clicks ${data.summary.totals.clicks} · Stored as active ${data.summary.totals.active} · Proposed ${data.summary.totals.proposed}\n`
    );

    if (data.adAccounts?.length) {
      console.log(c.bold('Ad accounts'));
      table(
        ['Platform', 'Name', 'Saved status'],
        data.adAccounts.map((a) => [a.platform, a.name ?? a.zernio_ad_account_id, a.status])
      );
      console.log('');
    }

    if (data.summary.campaigns.length) {
      console.log(c.bold('Campaigns'));
      table(
        ['ID', 'Saved status', 'Type', 'Platform', 'Budget', 'Name'],
        data.summary.campaigns.map((c) => [
          c.id.slice(0, 8),
          c.status,
          c.ad_type,
          c.platform,
          `${c.budget_amount}/${c.budget_type}`,
          c.name.slice(0, 40)
        ])
      );
    } else if (canCreate) {
      warn('No campaigns. Try: crumbless ads <slug> --propose');
    } else {
      warn('No saved campaigns.');
    }

    if (canCreate && data.candidates?.length) {
      console.log(`\n${c.bold('Boost candidates')}`);
      table(
        ['Platform', 'Score', 'Reason'],
        data.candidates.slice(0, 8).map((c) => [
          c.platform,
          String(Math.round(c.score)),
          c.reason.slice(0, 50)
        ])
      );
    }
  } catch (e) {
    failAds(e, spinner);
  }
}
