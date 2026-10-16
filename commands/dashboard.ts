import { loadSession } from '../lib/auth.ts';
import { api } from '../lib/api.ts';
import { section, statusBadge, formatDate, autopilotBadge, c, info } from '../lib/display.ts';

export async function cmdDashboard(slug: string) {
  const session = await loadSession();
  if (!session) { console.error('Session expired or not found. Run: crumbless login'); process.exit(1); }

  const detail = await api.getBrand(session.access_token, slug);
  const brand = detail.brand;

  section(`${brand.name}  (${brand.slug})`);

  // Stats
  console.log(`  Products:        ${c.bold(String(detail.productCount))}   Account: ${c.bold(String(detail.accountCount))}   Awaiting approval: ${detail.pendingCount > 0 ? c.yellow(String(detail.pendingCount)) : c.dim('0')}   Plan: ${c.bold(brand.plan ?? '—')}`);

  // Pipeline
  const stages = [
    { label: 'Research', detail: 'Studio and brand kit', done: detail.hasGtm },
    { label: 'Strategy', detail: 'GTM + editorial plan', done: detail.hasGtm && !!detail.plan },
    { label: 'Generation', detail: 'Seeds and content', done: !!detail.plan && (detail.hasContentPlans || detail.pendingCount > 0) },
    { label: 'Publishing', detail: 'Scheduling and posts', done: detail.scheduledCount > 0 || detail.publishedCount > 0 },
    { label: 'Analysis', detail: 'Metrics and optimization', done: detail.hasHistory },
  ];
  const firstIncomplete = stages.findIndex(s => !s.done);
  if (firstIncomplete >= 0) stages[firstIncomplete].done = false;

  section('Autopilot Pipeline');
  const pipelineStr = stages.map((s, i) => {
    const isCurrent = i === firstIncomplete || (firstIncomplete === -1 && i === stages.length - 1);
    const icon = s.done ? c.green('●') : isCurrent ? c.yellow('◉') : c.dim('○');
    const label = s.done ? c.green(s.label) : isCurrent ? c.yellow(s.label) : c.dim(s.label);
    return `${icon} ${label}`;
  }).join(` ${c.dim('─')} `);
  console.log(`  ${pipelineStr}`);
  if (firstIncomplete >= 0) console.log(`  ${c.dim(stages[firstIncomplete].detail)}`);

  // Status
  section('Status');
  console.log(`  Autopilot: ${autopilotBadge(brand.autopilot_enabled)}`);
  console.log(`  Status:    ${statusBadge(brand.status ?? '')}`);
  if (brand.autopilot_failure_count > 0) {
    console.log(`  ${c.red(`⚠ ${brand.autopilot_failure_count} consecutive failures`)}`);
  }
  if (detail.runs[0]) {
    const runErr = detail.runs[0].status === 'failed' ? c.red(`  ✗ ${detail.runs[0].error ?? ''}`) : '';
    console.log(`  Last run: ${formatDate(detail.runs[0].created_at)} — ${detail.runs[0].posts_created} posts${runErr}`);
  }
  if (detail.plan) {
    const weekCount = Array.isArray(detail.plan.weeks) ? detail.plan.weeks.length : '?';
    console.log(`  Editorial plan: ${c.green('active')} · ${detail.plan.cadence ?? '—'} · ${weekCount} weeks`);
  }

  console.log();
}
