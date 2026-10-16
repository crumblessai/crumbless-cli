import { loadSession } from '../lib/auth.ts';
import { api } from '../lib/api.ts';
import { section, statusBadge, formatDate, formatPostQuota, c, table, info, ok, warn } from '../lib/display.ts';

export async function cmdWeeklyPlan(slug: string, opts: {
  action?: string;
  week?: number;
  verbose?: boolean;
}) {
  const session = await loadSession();
  if (!session) { console.error('Session expired or not found. Run: crumbless login'); process.exit(1); }

  const action = opts.action ?? 'show';

  switch (action) {
    case 'show':
      return showWeeklyPlan(session.access_token, slug, opts.week);
    case 'plan':
      return planWeek(session.access_token, slug, opts.week);
    case 'produce':
      return produceWeek(session.access_token, slug, opts.week);
    case 'render':
      return renderWeek(session.access_token, slug, opts.week, opts.verbose);
    default:
      console.error(`Unknown action: ${action}`);
      printHelp();
      process.exit(1);
  }
}

function printHelp() {
  console.log(`
${c.bold('Weekly plan actions:')}

  ${c.green('show')}                    Show the weekly plan (default)
    --week N                        Week number (default: current)

  ${c.green('plan')}                    Generate seeds for a week
    --week N                        Week number (0-3)

  ${c.green('produce')}                 Produce all seeds into posts
    --week N                        Week number (0-3)

  ${c.green('render')}                  Generate images for all posts of the week
    --week N                        Week number (default: all pending)
`);
}

async function showWeeklyPlan(token: string, slug: string, week?: number) {
  const data = await api.getWeeklyPlan(token, slug);

  section('Weekly Plan');

  if (!data.plan) {
    info('No active editorial plan.');
    console.log(`\n  ${c.dim('Run:')} crumbless plan ${slug} propose  ${c.dim('to generate the plan')}`);
    console.log();
    return;
  }

  // Week navigator
  const weekIdx = week ?? data.currentWeekIdx;
  console.log('  Weeks:');
  const weekLine = data.plan.weeks.map((w, i) => {
    const isCurrent = i === weekIdx;
    return isCurrent ? c.green(`▶W${i + 1} ${w.theme.slice(0, 15)}`) : c.dim(`  W${i + 1} ${w.theme.slice(0, 15)}`);
  }).join(c.dim(' │ '));
  console.log(`  ${weekLine}`);

  // Current week info
  const currentWeek = weekIdx != null ? data.plan.weeks[weekIdx] : null;
  if (currentWeek) {
    console.log(`\n  ${c.bold(`Week ${weekIdx! + 1}:`)} ${currentWeek.theme}`);
  }

  // Posts
  if (data.posts.length) {
    section('Generated posts');
    table(
      ['Platform', 'Slot', 'Status', 'Pillar', 'Caption'],
      data.posts.slice(0, 20).map(p => [
        p.platform ?? '—',
        formatDate(p.slot || p.scheduled_for),
        statusBadge(p.status),
        p.pillar ?? '—',
        (p.caption ?? '').slice(0, 40) + ((p.caption?.length ?? 0) > 40 ? '…' : ''),
      ])
    );
  }

  // Seeds
  if (data.seeds) {
    const seeds = (data.seeds.seeds ?? []) as Record<string, unknown>[];
    if (seeds.length) {
      section(`Seeds (${seeds.length})`);
      table(
        ['Platform', 'Format', 'Pillar', 'Angle'],
        seeds.map(s => [
          String(s.platform ?? '—'),
          String(s.format ?? '—'),
          String(s.pillar ?? '—'),
          String(s.angle ?? '—').slice(0, 50),
        ])
      );
      console.log(`\n  ${c.dim('Run:')} crumbless weekly-plan ${slug} produce --week ${weekIdx ?? 0}  ${c.dim('→ produce all')}`);
    }
  } else {
    info('\n  No seeds for this week.');
    console.log(`  ${c.dim('Run:')} crumbless weekly-plan ${slug} plan --week ${weekIdx ?? 0}  ${c.dim('→ generate seeds')}`);
  }

  // Quota
  console.log(`\n  Quota: ${formatPostQuota(data.quota)}`);

  console.log();
}

async function planWeek(token: string, slug: string, week?: number) {
  if (week === undefined) { console.error('--week is required (0-3)'); process.exit(1); }
  console.log(c.yellow(`Generating seeds for week ${week + 1}…`));
  const result = await api.planWeek(token, slug, week);
  ok(`Seeds generated. Run ` + c.bold(`crumbless weekly-plan ${slug}`) + ` to see them.`);
}

async function produceWeek(token: string, slug: string, week?: number) {
  // Get the draft
  const data = await api.getWeeklyPlan(token, slug);
  if (!data.seeds) { warn('No seeds to produce.'); return; }

  console.log(c.yellow('Producing posts…'));
  const result = await api.produceWeek(token, slug, data.seeds.id);
  ok(`${result.produced} posts produced.`);
}

async function renderWeek(token: string, slug: string, week?: number, verbose?: boolean) {
  console.log(c.yellow('Generating images (review on)…'));
  const result = await api.renderWeek(token, slug, week);
  if (!result.results.length) { info('No posts to render (images already present or text-only).'); return; }
  for (const r of result.results) {
    const label = r.product ? c.dim(` [${r.product.slice(0, 40)}]`) : '';
    if (r.ok) console.log(`  ${c.green('✓')}${label} ${r.url}`);
    else console.log(`  ${c.red('✗')}${label} ${r.id}: ${r.error ?? 'error'}`);
    if (verbose && r.qc) {
      const tag = r.qc.pass ? c.green(`QC ${r.qc.score}/10`) : c.yellow(`QC ${r.qc.score}/10${r.qc.retried ? ' (retry)' : ''}`);
      console.log(`     ${tag}${r.qc.issues.length ? c.dim(` — ${r.qc.issues.join('; ')}`) : ''}`);
    }
  }
  ok(`${result.rendered} images generated${result.failed ? `, ${result.failed} failed` : ''}.`);
}
