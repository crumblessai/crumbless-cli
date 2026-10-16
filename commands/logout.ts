import { clearSession, loadSession } from '../lib/auth.ts';
import { c, ok } from '../lib/display.ts';

export async function cmdLogout() {
  const session = await loadSession();
  if (session) {
    console.log(`  Signing out ${c.bold(session.user.email)}…`);
  }

  clearSession();
  ok('Signed out. Run `crumbless login` to sign in again.');
}
