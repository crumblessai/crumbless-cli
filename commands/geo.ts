import { requireSession } from '../lib/auth.ts';
import { api } from '../lib/api.ts';
import { section, table, c, info, ok, fail, formatDate } from '../lib/display.ts';
import { geoResultLines } from '../lib/geo-results.ts';

export async function cmdGeo(slug: string, opts: { action: string }) {
  const { access_token: t } = await requireSession();

  if (opts.action === 'results') {
    const result = await api.geoResults(t, slug);
    console.log(JSON.stringify(result, null, 2));
    if (result.next) { info('More original results are available through the API cursor.'); }
    return;
  }
  if (opts.action === 'run' || opts.action === 'fix') {
    const action = opts.action === 'run' ? 'audit' : 'fix';
    info(action === 'audit' ? 'Running citation probes (may take 1-2 min)…' : 'Generating fixes…');
    const res = await api.geoAction(t, slug, action);
    if (res.geoGeneration) { for (const line of geoResultLines(res)) { info(line); } }
    else { ok(`Audit complete — tech ${res.techScore ?? '—'}, share of voice ${Math.round((res.shareOfVoice ?? 0) * 100)}%`); }
    return;
  }
  if (opts.action !== 'show') { fail(`Unknown action: ${opts.action} (show, run, fix, results)`); process.exit(1); }

  const data = await api.getGeo(t, slug);

  section('GEO — AI visibility');
  if (!data.audit) { info(`No audit yet. Run: crumbless geo ${slug} run\n`); return; }

  console.log(`  Share of voice: ${c.bold(`${Math.round((data.audit.share_of_voice ?? 0) * 100)}%`)}`);
  console.log(`  Tech score:     ${c.bold(String(data.audit.tech_score ?? '—'))}/100`);
  console.log(`  Last run:       ${formatDate(data.audit.created_at)}`);

  if (data.trend.length > 1) {
    const spark = data.trend.map((p) => '▁▂▃▄▅▆▇█'[Math.min(7, Math.round(((p.shareOfVoice ?? 0) * 100) / 14))]).join('');
    console.log(`  Trend SoV:      ${c.cyan(spark)}`);
  }

  const cits = data.audit.citations ?? [];
  if (cits.length) {
    section('Citations per prompt');
    table(
      ['prompt', 'surface', 'cited'],
      cits.slice(0, 20).map((x) => [
        String(x.prompt ?? '—').slice(0, 52),
        x.surface ?? '—',
        x.cited ? c.green('✓') : x.mentioned ? c.yellow('~') : c.dim('✗')
      ])
    );
  }

  if (data.artifacts.length) {
    section(`Ready fixes (${data.artifacts.length})`);
    for (const a of data.artifacts.slice(0, 10)) {
      console.log(`  ${c.dim('·')} ${a.title} ${c.dim(`[${a.kind}${a.target_path ? ` → ${a.target_path}` : ''}]`)}`);
    }
  } else {
    info(`\nNo fixes generated. Run: crumbless geo ${slug} fix`);
  }
  console.log();
}
