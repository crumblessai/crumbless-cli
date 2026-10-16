import { loadSession } from '../lib/auth.ts';
import { api } from '../lib/api.ts';
import { table, statusBadge, autopilotBadge, formatDate, c } from '../lib/display.ts';

export async function cmdBrands() {
  const session = await loadSession();
  if (!session) { console.error('Session expired or not found. Run: crumbless login'); process.exit(1); }

  const brands = await api.listBrands(session.access_token);

  if (!brands.length) {
    console.log(c.dim('No brands found.'));
    return;
  }

  console.log(c.bold(`\n${brands.length} brand\n`));

  table(
    ['Brand', 'Slug', 'Plan', 'Status', 'Pending', 'Autopilot', 'Last run'],
    brands.map((b) => [
      c.bold(b.name),
      c.dim(b.slug),
      b.plan ?? '—',
      statusBadge(b.status ?? ''),
      b.pendingCount > 0 ? c.yellow(String(b.pendingCount)) : c.dim('0'),
      autopilotBadge(b.autopilot_enabled) +
        (b.autopilot_failure_count > 0 ? c.red(` (${b.autopilot_failure_count} failed)`) : ''),
      formatDate(b.last_autopilot_run_at),
    ])
  );
}
