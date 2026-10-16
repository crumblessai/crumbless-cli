import { readStoredSession } from '../lib/auth.ts';
import { BannerColor, bannerColor, renderBanner } from '../lib/banner.ts';
import { c } from '../lib/display.ts';

const TAGLINE = 'social media on autopilot';

// The first things worth typing, in the order a new user needs them.
const START: [command: string, what: string][] = [
  ['crumbless brands', 'your brands, status and autopilot'],
  ['crumbless dashboard <slug>', 'one brand at a glance'],
  ['crumbless content <slug>', 'posts waiting for you'],
  ['crumbless ai <slug>', 'talk to your team from here']
];
const COMMAND_WIDTH = 30;

export type WelcomeInput = {
  email: string | null;
  version: string;
  color: BannerColor;
  columns: number;
};

/** What bare `crumbless` prints: the mark, who you are, and where to start. */
export function welcomeScreen({ email, version, color, columns }: WelcomeInput): string {
  const plain = color === BannerColor.Plain;
  const bold = (s: string) => (plain ? s : c.bold(s));
  const dim = (s: string) => (plain ? s : c.dim(s));
  const who = email ? `Signed in as ${email}` : 'Not signed in';
  const banner = renderBanner({ color, columns, caption: [`${TAGLINE} · v${version}`, who] });

  if (!email) {
    return [banner, `  Connect your account:  ${bold('crumbless login')}`, ''].join('\n');
  }

  const start = START.map(([command, what]) => `    ${bold(command.padEnd(COMMAND_WIDTH))}${dim(what)}`);
  return [banner, '  Start here', ...start, '', dim(`  Every command: crumbless --help`), ''].join('\n');
}

export async function cmdWelcome(version: string): Promise<void> {
  // Read the file only: a refresh would need the network, and a failed one clears
  // the session, so an offline `crumbless` could sign you out.
  const session = readStoredSession();

  console.log(welcomeScreen({
    email: session?.user.email ?? null,
    version,
    color: bannerColor(c.level),
    columns: process.stdout.columns ?? 80
  }));
}
