import { describe, expect, test } from 'bun:test';
import { renderMark, renderWordmark, renderBanner, BannerColor, ORBIT_REST } from './banner.ts';

const ANSI = /\x1b\[[0-9;]*m/g;
const strip = (s: string) => s.replace(ANSI, '');
const GOLD = '\x1b[38;2;201;166;97m';

describe('the monad mark', () => {
  test('is a square of half-block cells with no trailing spaces', () => {
    const rows = renderMark(BannerColor.Plain).split('\n');

    expect(rows).toHaveLength(11);
    for (const row of rows) {
      expect(row.length).toBeLessThanOrEqual(22);
      expect(row).not.toMatch(/ $/);
      expect(row).toMatch(/^[ ▀▄█]*$/);
    }
  });

  test('draws the satellite in brand gold and the body in the terminal ink', () => {
    const mark = renderMark(BannerColor.Truecolor);

    expect(mark).toContain(GOLD);
    expect(strip(mark)).toBe(renderMark(BannerColor.Plain));
  });

  test('moves only the satellite when it orbits', () => {
    const rest = renderMark(BannerColor.Plain, ORBIT_REST);
    const turned = renderMark(BannerColor.Plain, ORBIT_REST + Math.PI);

    expect(turned).not.toBe(rest);
    expect(renderMark(BannerColor.Plain, ORBIT_REST + 2 * Math.PI)).toBe(rest);
  });
});

describe('the wordmark', () => {
  test('spells crumbless in four rows with a gold full stop', () => {
    const word = renderWordmark(BannerColor.Truecolor);

    expect(strip(word).split('\n')).toHaveLength(4);
    expect(word).toContain(GOLD);
  });
});

describe('the banner', () => {
  test('sets the wordmark and caption beside the mark', () => {
    const banner = strip(renderBanner({ color: BannerColor.Plain, columns: 100, caption: ['v9.9.9'] }));

    expect(banner).toContain('v9.9.9');
    expect(banner.split('\n').length).toBeGreaterThanOrEqual(11);
    for (const row of banner.split('\n')) {
      expect(row.length).toBeLessThanOrEqual(80);
    }
  });

  test('falls back to the caption alone on a narrow terminal', () => {
    const banner = renderBanner({ color: BannerColor.Plain, columns: 40, caption: ['v9.9.9'] });

    expect(banner).not.toMatch(/[▀▄█]/);
    expect(banner).toContain('crumbless.');
    expect(banner).toContain('v9.9.9');
  });
});
