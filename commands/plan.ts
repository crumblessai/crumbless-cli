import { loadSession } from '../lib/auth.ts';
import { api } from '../lib/api.ts';
import { section, table, formatDate, c, info, ok, warn } from '../lib/display.ts';

export async function cmdPlan(slug: string, opts: {
  action?: string;
  feedback?: string;
  week?: number;
  brief?: string;
  products?: string;
  clearProducts?: boolean;
}) {
  const session = await loadSession();
  if (!session) { console.error('Session expired or not found. Run: crumbless login'); process.exit(1); }

  const action = opts.action ?? 'show';

  switch (action) {
    case 'show':
      return showPlan(session.access_token, slug);
    case 'propose':
      return proposePlan(session.access_token, slug);
    case 'revise':
      return revisePlan(session.access_token, slug, opts.feedback);
    case 'approve':
      return approvePlan(session.access_token, slug);
    case 'discard':
      return discardPlan(session.access_token, slug);
    case 'save-brief':
      return saveBrief(session.access_token, slug, opts.week, opts.brief, opts.products, opts.clearProducts);
    case 'replan':
      return replanWeek(session.access_token, slug, opts.week, opts.brief);
    default:
      console.error(`Unknown action: ${action}`);
      printHelp();
      process.exit(1);
  }
}

function printHelp() {
  console.log(`
${c.bold('Editorial plan actions:')}

  ${c.green('show')}                    Show the active plan (default)

  ${c.green('propose')}                 Generate the first editorial plan
    For brands with no active plan

  ${c.green('revise')}                  Request a revision
    --feedback "I want more behind-the-scenes"

  ${c.green('approve')}                 Approve the proposed plan

  ${c.green('discard')}                 Discard the proposed plan

  ${c.green('save-brief')}              Save a brief and/or products for a week
    --week 0                        Week index (0-3)
    --brief "Show the creative process"
    --products "TKD Pt.1,INTRO S100"  Products to feature (exact names, comma-separated)

  ${c.green('replan')}                  Regenerate a week
    --week 0                        Week index (0-3)
    --brief "Behind the scenes"      Brief required
`);
}

async function showPlan(token: string, slug: string) {
  const data = await api.getEditorialPlan(token, slug);
  const plan = data.plan as Record<string, unknown> | null;
  const proposed = data.proposed as Record<string, unknown> | null;

  section('Editorial Plan');

  // ── Proposed plan (if any) ──
  if (proposed) {
    console.log(c.yellow('\n  ⚠ PROPOSED PLAN PENDING'));
    if (data.proposedFeedback) {
      console.log(`  Feedback: ${c.dim(data.proposedFeedback)}`);
    }
    const changes = proposed.changes_summary as string[] | undefined;
    if (changes?.length) {
      console.log('  Changes:');
      for (const ch of changes) console.log(`    • ${ch}`);
    }
    console.log(`\n  ${c.dim('Run:')} crumbless plan ${slug} approve  ${c.dim('to approve')}`);
    console.log(`  ${c.dim('Run:')} crumbless plan ${slug} discard  ${c.dim('to discard')}`);
    console.log();
  }

  // ── Active plan ──
  if (!plan) {
    info('No active editorial plan.');
    console.log(`\n  ${c.dim('Run:')} crumbless plan ${slug} propose  ${c.dim('to generate the first plan')}`);
    console.log();
    return;
  }

  console.log(`  Cadence:     ${c.bold(String(plan.cadence ?? '—'))}`);
  if (data.currentWeek != null) {
    console.log(`  Week:        ${c.green(String(data.currentWeek + 1))} of 4`);
  }

  // Voice
  const voice = plan.voice as Record<string, unknown> | undefined;
  if (voice) {
    console.log(`  Voice:       ${voice.mood ?? '—'} / ${voice.tone ?? '—'} / ${voice.goal ?? '—'}`);
  }

  // Platform mix
  const mix = plan.platform_mix as Array<{ platform: string; share: string }> | undefined;
  if (mix?.length) {
    const parts = mix.map(m => `${m.platform} ${m.share}`);
    console.log(`  Platform:    ${parts.join(' · ')}`);
  }

  // Strategy
  if (plan.strategy) {
    console.log(`\n  ${c.dim('Strategy:')}`);
    console.log(`  ${String(plan.strategy).slice(0, 300)}${String(plan.strategy).length > 300 ? '…' : ''}`);
  }

  // Weeks
  const weeks = (plan.weeks ?? []) as Record<string, unknown>[];
  section(`Weeks (${weeks.length})`);

  for (let i = 0; i < weeks.length; i++) {
    const w = weeks[i];
    const isCurrent = i === data.currentWeek;
    const prefix = isCurrent ? c.green('▶') : ' ';
    const theme = String(w.theme ?? '—');
    const focus = String(w.focus ?? '');
    const status = String(w.status ?? 'planned');
    const brief = w.brief as string | null;

    console.log(`\n  ${prefix} ${c.bold(`Week ${i + 1}`)} ${c.dim(`[${status}]`)}  ${theme}`);
    if (focus) console.log(`    Focus: ${c.dim(focus.slice(0, 100))}`);
    if (brief) console.log(`    Brief: ${c.yellow(brief.slice(0, 100))}`);
    const weekProducts = w.products as string[] | null;
    if (weekProducts?.length) {
      console.log(`    Products: ${c.cyan(weekProducts.join(', '))}`);
    }

    // Content mix
    const contentMix = w.content_mix as Array<{ type: string; count: number }> | undefined;
    if (contentMix?.length) {
      const parts = contentMix.map(cm => `${cm.count}× ${cm.type}`);
      console.log(`    Mix: ${c.dim(parts.join(', '))}`);
    }

    if (w.rationale) {
      console.log(`    ${c.dim(String(w.rationale).slice(0, 120))}`);
    }
  }

  // Commands
  console.log(`\n  ${c.dim('Commands:')}`);
  console.log(`  crumbless plan ${slug} revise --feedback "..."   ${c.dim('→ request a revision')}`);
  console.log(`  crumbless plan ${slug} save-brief --week 0 --brief "..."  ${c.dim('→ save brief')}`);
  console.log(`  crumbless plan ${slug} replan --week 0 --brief "..."      ${c.dim('→ regenerate week')}`);

  console.log();
}

async function proposePlan(token: string, slug: string) {
  console.log(c.yellow('Generating editorial plan…'));
  const result = await api.proposePlan(token, slug);
  ok('Plan proposed. Run `crumbless plan ' + slug + '` to view it and `crumbless plan ' + slug + ' approve` to activate it.');
}

async function revisePlan(token: string, slug: string, feedback?: string) {
  if (!feedback) {
    console.error('--feedback is required');
    process.exit(1);
  }
  console.log(c.yellow('Revising…'));
  await api.revisePlan(token, slug, feedback);
  ok('Revision proposed. Run `crumbless plan ' + slug + '` to view it.');
}

async function approvePlan(token: string, slug: string) {
  await api.approvePlan(token, slug);
  ok('Editorial plan activated.');
}

async function discardPlan(token: string, slug: string) {
  await api.discardPlan(token, slug);
  ok('Proposed plan discarded.');
}

async function saveBrief(token: string, slug: string, week?: number, brief?: string, products?: string, clearProducts?: boolean) {
  if (week === undefined) { console.error('--week is required (0-3)'); process.exit(1); }
  if (!brief && !products && !clearProducts) { console.error('--brief, --products or --clear-products is required'); process.exit(1); }
  // --clear-products sends an explicit empty array; --products sends the parsed list.
  const productList = clearProducts ? [] : (products ? products.split(',').map(p => p.trim()).filter(Boolean) : undefined);
  await api.saveBrief(token, slug, week, brief ?? '', productList);
  const parts = [];
  if (brief) parts.push('brief');
  if (clearProducts) parts.push('products cleared');
  else if (productList?.length) parts.push(`${productList.length} products`);
  ok(`${parts.join(' + ')} for week ${week + 1}.`);
}

async function replanWeek(token: string, slug: string, week?: number, brief?: string) {
  if (week === undefined) { console.error('--week is required (0-3)'); process.exit(1); }
  if (!brief) { console.error('--brief is required'); process.exit(1); }
  console.log(c.yellow(`Regenerating week ${week + 1}…`));
  await api.replanWeek(token, slug, week, brief);
  ok(`Week ${week + 1} regenerated.`);
}
