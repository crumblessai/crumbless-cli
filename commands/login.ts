import { startBrowserLogin, passwordLogin, loadSession } from '../lib/auth.ts';
import { bannerColor, Motion, showBanner } from '../lib/banner.ts';
import { c, ok } from '../lib/display.ts';

export type LoginOptions = { email?: string; password?: string; passwordStdin?: boolean };

// La password via stdin non finisce né in shell history né in `ps aux`.
async function readStdinPassword(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString('utf8').trim();
}

function fail(message: string): never {
  console.error(`  ${c.red('✗')} ${message}`);
  process.exit(1);
}

export async function cmdLogin(options: LoginOptions = {}) {
  console.log(c.bold('\nSign in to Crumbless\n'));

  // Check if already logged in
  const existing = await loadSession();
  if (existing) {
    console.log(`  Already signed in as: ${c.bold(existing.user.email)}`);
    console.log(`  Session valid until: ${new Date(existing.expires_at * 1000).toLocaleDateString('en-GB')}`);
    console.log(`\n  To sign in again, run: crumbless logout && crumbless login`);
    return;
  }

  if (options.password && options.passwordStdin) {
    fail('Use --password or --password-stdin, not both');
  }
  if (options.passwordStdin && !options.email) {
    fail('--password-stdin requires --email');
  }
  if (options.email && !options.password && !options.passwordStdin) {
    fail('--email requires --password or --password-stdin (or no flags for browser sign-in)');
  }

  if (options.email) {
    const password = options.passwordStdin ? await readStdinPassword() : options.password;
    if (!password) {
      fail('Empty password on stdin');
    }
    try {
      const session = await passwordLogin(options.email, password);
      ok(`Signed in as ${c.bold(session.user.email)}`);
    } catch (e) {
      fail(`Login failed: ${String(e)}`);
    }
    return;
  }

  console.log('  The browser will open automatically…');
  console.log('  Sign in and click "Authorize CLI" to finish.\n');

  try {
    const session = await startBrowserLogin((msg) => {
      console.log(`  ${msg}`);
    });
    // The one moment worth a flourish: the satellite makes a lap, then rests.
    await showBanner({
      color: bannerColor(c.level),
      columns: process.stdout.columns ?? 80,
      caption: [`Signed in as ${session.user.email}`, 'Next: crumbless brands']
    }, Motion.Orbit);
  } catch (e) {
    console.error(`\n  ${c.red('✗')} Login failed: ${String(e)}`);
    process.exit(1);
  }
}
