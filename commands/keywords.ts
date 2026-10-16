import { requireSession } from '../lib/auth.ts';
import { api } from '../lib/api.ts';
import { section, table, c, info, ok, fail, formatDate } from '../lib/display.ts';

export async function cmdKeywords(slug: string, opts: { action: string }) {
  const { access_token: t } = await requireSession();

  if (opts.action === 'refresh') {
    info('Running keyword research (DataForSEO + AI, may take 1-2 min)…');
    const res = await api.refreshKeywords(t, slug);
    ok(`Strategy regenerated — ${res.keywords} keyword`);
    return;
  }
  if (opts.action !== 'show') { fail(`Unknown action: ${opts.action} (show, refresh)`); process.exit(1); }

  const { strategy, citations, updatedAt } = await api.getKeywords(t, slug);

  section('Keyword strategy');
  if (!strategy) { info(`No strategy yet. Run: crumbless keywords ${slug} refresh\n`); return; }

  console.log(`  ${strategy.focusSummary}`);
  console.log(`  ${c.dim(`updated ${formatDate(updatedAt)}`)}\n`);

  const color = (o?: string) => o === 'high' ? c.green : o === 'medium' ? c.yellow : c.dim;
  table(
    ['keyword', 'intent', 'volume', 'kd', 'opp.', 'action'],
    strategy.keywords.map((k) => [
      k.keyword.slice(0, 40),
      k.intent ?? '—',
      k.volume ?? '—',
      k.difficulty ?? '—',
      color(k.opportunity)(k.opportunity ?? '—'),
      (k.action ?? '—').slice(0, 24)
    ])
  );

  if (strategy.competitorGaps.length) {
    section('Competitor gaps');
    for (const g of strategy.competitorGaps) console.log(`  ${c.bold(g.competitor)} — ${g.gap}`);
  }
  if (citations.length) info(`\n${citations.length} sources consulted`);
  console.log();
}
