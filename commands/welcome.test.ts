import { describe, expect, test } from 'bun:test';
import { BannerColor } from '../lib/banner.ts';
import { welcomeScreen } from './welcome.ts';

const WIDE = 100;

describe('bare crumbless', () => {
  test('greets a signed-in user and points at the first commands', () => {
    const screen = welcomeScreen({ email: 'ada@example.com', version: '9.9.9', color: BannerColor.Plain, columns: WIDE });

    expect(screen).toContain('v9.9.9');
    expect(screen).toContain('Signed in as ada@example.com');
    expect(screen).toContain('crumbless brands');
    expect(screen).toContain('crumbless --help');
    expect(screen).not.toContain('crumbless login');
  });

  test('sends a signed-out user to login first', () => {
    const screen = welcomeScreen({ email: null, version: '9.9.9', color: BannerColor.Plain, columns: WIDE });

    expect(screen).toContain('Not signed in');
    expect(screen).toContain('crumbless login');
  });

  test('fits an 80-column terminal', () => {
    const screen = welcomeScreen({ email: 'ada@example.com', version: '9.9.9', color: BannerColor.Plain, columns: 80 });

    for (const row of screen.split('\n')) {
      expect(row.length).toBeLessThanOrEqual(80);
    }
  });
});
