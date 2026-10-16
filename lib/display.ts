import chalk from 'chalk';
import Table from 'cli-table3';

export const c = chalk;

export function table(head: string[], rows: (string | number)[][]): void {
  const t = new Table({
    head: head.map((h) => chalk.bold(h)),
    style: { head: [], border: ['grey'] }
  });
  for (const row of rows) t.push(row.map(String));
  console.log(t.toString());
}

export function ok(msg: string) { console.log(chalk.green('✓'), msg); }
export function warn(msg: string) { console.log(chalk.yellow('⚠'), msg); }
export function fail(msg: string) { console.error(chalk.red('✗'), msg); }
export function info(msg: string) { console.log(chalk.dim(msg)); }

export function section(title: string) {
  console.log('\n' + chalk.bold.underline(title));
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return chalk.dim('—');
  const d = new Date(iso);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) +
    ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

const QUOTA_UNAVAILABLE = 'unavailable';

/** Preserve finite v1 aliases without turning missing or closed data into a balance. */
export function formatPostQuota(value: unknown): string {
  if (!value || typeof value !== 'object' || Array.isArray(value)) { return QUOTA_UNAVAILABLE; }
  const quota = value as Record<string, unknown>;
  if (quota.kind === 'open') { return 'no limit'; }
  if (quota.kind !== undefined && quota.kind !== 'resolved') { return QUOTA_UNAVAILABLE; }
  const hasTotal = Object.hasOwn(quota, 'total');
  const hasMax = Object.hasOwn(quota, 'max');
  if (!Object.hasOwn(quota, 'used') || (!hasTotal && !hasMax)) { return QUOTA_UNAVAILABLE; }
  if (hasTotal && hasMax && quota.total !== quota.max) { return QUOTA_UNAVAILABLE; }
  const used = quota.used;
  const total = hasTotal ? quota.total : quota.max;
  if (typeof used !== 'number' || !Number.isSafeInteger(used) || used < 0 ||
      typeof total !== 'number' || !Number.isSafeInteger(total) || total < 0) { return QUOTA_UNAVAILABLE; }
  const admission = quota.admission;
  const paused = admission && typeof admission === 'object' && 'allowed' in admission && admission.allowed === false;
  return `${used}/${total} posts this month${paused ? ' (generation paused)' : ''}`;
}

export function autopilotBadge(enabled: boolean): string {
  return enabled ? chalk.green('● autopilot') : chalk.dim('○ manual');
}

export function statusBadge(status: string): string {
  const map: Record<string, string> = {
    active: chalk.green('active'),
    trial: chalk.yellow('trial'),
    paused: chalk.dim('paused'),
    canceled: chalk.red('canceled'),
    pending_user: chalk.yellow('pending'),
    approved: chalk.cyan('approved'),
    scheduled: chalk.blue('scheduled'),
    published: chalk.green('published'),
    failed: chalk.red('failed'),
  };
  return map[status] ?? chalk.dim(status);
}
