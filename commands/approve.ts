import ora from 'ora';
import { loadSession } from '../lib/auth.ts';
import { api } from '../lib/api.ts';
import { ok, warn, c, table } from '../lib/display.ts';

export async function cmdApprove(slug: string, opts: { all?: boolean; dry?: boolean }) {
  const session = await loadSession();
  if (!session) { console.error('Session expired or not found. Run: crumbless login'); process.exit(1); }

  const posts = await api.getPosts(session.access_token, slug);
  const pending = posts.filter(p => p.status === 'pending_user');

  if (!pending.length) {
    warn('No posts awaiting approval.');
    return;
  }

  console.log(`\n${c.bold(slug)} — ${pending.length} pending posts:\n`);
  table(
    ['#', 'Platform', 'Slot', 'Caption'],
    pending.map((p, i) => [
      String(i + 1),
      p.platform ?? '—',
      p.slot ?? '—',
      (p.caption ?? '').slice(0, 60) + ((p.caption?.length ?? 0) > 60 ? '…' : ''),
    ])
  );

  if (opts.dry) {
    warn('Dry run — no posts approved.');
    return;
  }

  if (!opts.all) {
    console.log(`\n${c.dim('Use --all to approve everything, --dry to preview without approving.')}`);
    return;
  }

  const spinner = ora('Approving…').start();
  try {
    const result = await api.approveAll(session.access_token, slug);
    const done = result.results?.filter(r => r.ok).length ?? 0;
    const failedCount = result.results?.filter(r => !r.ok).length ?? 0;
    spinner.stop();
    ok(`${done}/${pending.length} approved${failedCount ? `, ${failedCount} failed` : ''}.`);
  } catch (e) {
    spinner.fail(`Error: ${String(e)}`);
  }
}
