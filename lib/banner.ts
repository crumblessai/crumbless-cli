/**
 * The Crumbless monad, drawn for a terminal.
 *
 * Each character cell holds two square pixels (▀ top, ▄ bottom), so a 22×11 cell grid is a
 * 22×22 pixel canvas. Shapes are sampled from the same 0–100 viewBox as static/favicon.svg:
 *
 *        .-----.  (o)   ← satellite, brand gold, the only colour
 *      /         \
 *     |   ███     |     ← ring and body, in the terminal's own ink,
 *      \  ███    /        so the mark reads on dark and light themes
 *        '-----'
 *
 * The wordmark is a hand-set 8-pixel lowercase face, set beside the mark.
 */

export enum BannerColor {
  Plain,
  Ansi,
  Truecolor
}

enum Ink {
  None,
  Body,
  Gold
}

const ESC = '\x1b[';
const RESET = `${ESC}0m`;
const DIM = `${ESC}2m`;
const GOLD_FG: Record<BannerColor, string> = {
  [BannerColor.Plain]: '',
  [BannerColor.Ansi]: `${ESC}33m`,
  [BannerColor.Truecolor]: `${ESC}38;2;201;166;97m`
};
const GOLD_BG: Record<BannerColor, string> = {
  [BannerColor.Plain]: '',
  [BannerColor.Ansi]: `${ESC}43m`,
  [BannerColor.Truecolor]: `${ESC}48;2;201;166;97m`
};

// Mark geometry, in favicon viewBox units. Strokes are thicker than the favicon's
// so they survive a 22-pixel canvas.
const MARK_PX = 22;
const VIEW = { x: 16, y: 18, size: 68 };
const RING = { cx: 50, cy: 52, r: 30, stroke: 4.2 };
const BODY = { cx: 42, cy: 60, r: 13 };
const SATELLITE = { orbit: Math.hypot(18, 18), r: 6.5, halo: 4 };
const SUPERSAMPLE = 4;
const COVERAGE = 0.42;

/** Where the satellite rests: up and to the right, as in the favicon. */
export const ORBIT_REST = Math.atan2(-18, 18);

const WORD_GAP = 3;
const INDENT = '  ';
const MAX_WIDTH = 80;

// 8-pixel lowercase face. Rows 0–2 are ascender space, 3–7 the x-height.
const GLYPHS: Record<string, string[]> = {
  c: ['....', '....', '....', '.###', '#...', '#...', '#...', '.###'],
  r: ['....', '....', '....', '#.##', '##..', '#...', '#...', '#...'],
  u: ['....', '....', '....', '#..#', '#..#', '#..#', '#..#', '.###'],
  m: ['.....', '.....', '.....', '####.', '#.#.#', '#.#.#', '#.#.#', '#.#.#'],
  b: ['#...', '#...', '#...', '###.', '#..#', '#..#', '#..#', '###.'],
  l: ['#', '#', '#', '#', '#', '#', '#', '#'],
  e: ['....', '....', '....', '.##.', '#..#', '####', '#...', '.###'],
  s: ['....', '....', '....', '.###', '#...', '.##.', '...#', '###.'],
  '.': ['..', '..', '..', '..', '..', '..', '##', '##']
};
const WORD = 'crumbless.';

type Pixels = Ink[][];

function sampleMark(orbit: number, x: number, y: number): Ink {
  const sx = SATELLITE.orbit * Math.cos(orbit) + RING.cx;
  const sy = SATELLITE.orbit * Math.sin(orbit) + RING.cy;

  // The satellite sits in front of the ring, so it is tested first.
  const fromSatellite = Math.hypot(x - sx, y - sy);
  if (fromSatellite <= SATELLITE.r) {
    return Ink.Gold;
  }

  // A clear gap around the satellite, so it reads as its own body against the ring.
  if (fromSatellite <= SATELLITE.r + SATELLITE.halo) {
    return Ink.None;
  }
  if (Math.hypot(x - BODY.cx, y - BODY.cy) <= BODY.r) {
    return Ink.Body;
  }
  if (Math.abs(Math.hypot(x - RING.cx, y - RING.cy) - RING.r) <= RING.stroke / 2) {
    return Ink.Body;
  }
  return Ink.None;
}

function markPixels(orbit: number): Pixels {
  const unit = VIEW.size / MARK_PX;
  const step = unit / SUPERSAMPLE;
  const samples = SUPERSAMPLE * SUPERSAMPLE;

  return Array.from({ length: MARK_PX }, (_, py) =>
    Array.from({ length: MARK_PX }, (_, px) => {
      let body = 0;
      let gold = 0;

      for (let i = 0; i < samples; i++) {
        const x = VIEW.x + px * unit + (i % SUPERSAMPLE + 0.5) * step;
        const y = VIEW.y + py * unit + (Math.floor(i / SUPERSAMPLE) + 0.5) * step;
        const ink = sampleMark(orbit, x, y);
        if (ink === Ink.Body) { body++; }
        if (ink === Ink.Gold) { gold++; }
      }

      if (gold / samples >= COVERAGE) { return Ink.Gold; }
      if ((body + gold) / samples >= COVERAGE) { return Ink.Body; }
      return Ink.None;
    })
  );
}

function wordPixels(): Pixels {
  const letters = [...WORD].map((ch) => GLYPHS[ch]);
  const rows = letters[0].length;

  return Array.from({ length: rows }, (_, y) =>
    letters.flatMap((glyph, i) => {
      const ink = WORD[i] === '.' ? Ink.Gold : Ink.Body;
      const cells = [...glyph[y]].map((p) => (p === '#' ? ink : Ink.None));
      return i < letters.length - 1 ? [...cells, Ink.None] : cells;
    })
  );
}

// One cell from two stacked pixels. Body ink is the terminal's default foreground,
// so it can only be drawn as foreground; gold fills the other half as background.
function cell(top: Ink, bottom: Ink, color: BannerColor): string {
  if (top === Ink.None && bottom === Ink.None) {
    return ' ';
  }
  if (top === bottom) {
    return paint('█', top, color);
  }
  if (bottom === Ink.None) {
    return paint('▀', top, color);
  }
  if (top === Ink.None) {
    return paint('▄', bottom, color);
  }

  // Mixed: body ink in front, gold behind.
  const glyph = top === Ink.Body ? '▀' : '▄';
  if (color === BannerColor.Plain) {
    return glyph;
  }
  return `${GOLD_BG[color]}${glyph}${RESET}`;
}

function paint(glyph: string, ink: Ink, color: BannerColor): string {
  if (ink !== Ink.Gold || color === BannerColor.Plain) {
    return glyph;
  }
  return `${GOLD_FG[color]}${glyph}${RESET}`;
}

function toCells(pixels: Pixels, color: BannerColor): string[] {
  const rows: string[] = [];

  for (let y = 0; y < pixels.length; y += 2) {
    const top = pixels[y];
    const bottom = pixels[y + 1] ?? top.map(() => Ink.None);
    rows.push(top.map((ink, x) => cell(ink, bottom[x], color)).join('').trimEnd());
  }
  return rows;
}

export function renderMark(color: BannerColor, orbit = ORBIT_REST): string {
  return toCells(markPixels(orbit), color).join('\n');
}

export function renderWordmark(color: BannerColor): string {
  return toCells(wordPixels(), color).join('\n');
}

const visible = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, '').length;

export type BannerOptions = {
  color: BannerColor;
  columns: number;
  caption: string[];
  orbit?: number;
};

/**
 * Mark on the left, wordmark and caption on the right:
 *
 *   ▄▀▀▀▀▄ ▄█▄
 *   █ ██  █▀      crumbless.
 *   ▀▄▄▄▄▀        caption…
 */
export function renderBanner({ color, columns, caption, orbit = ORBIT_REST }: BannerOptions): string {
  const dim = (s: string) => (color === BannerColor.Plain ? s : `${DIM}${s}${RESET}`);
  const word = toCells(wordPixels(), color);
  const right = ['', ...word, '', ...caption.map(dim)];
  const wide = INDENT.length + MARK_PX + WORD_GAP + visible(word[0]) <= Math.min(columns, MAX_WIDTH);

  if (!wide) {
    const dot = color === BannerColor.Plain ? '.' : `${GOLD_FG[color]}.${RESET}`;
    return ['', `${INDENT}crumbless${dot}`, ...caption.map((line) => INDENT + dim(line)), ''].join('\n');
  }

  const mark = toCells(markPixels(orbit), color);
  const height = Math.max(mark.length, right.length);
  const lines = Array.from({ length: height }, (_, i) => {
    const left = mark[i] ?? '';
    const text = right[i] ?? '';
    if (!text) {
      return (INDENT + left).trimEnd();
    }
    return INDENT + left + ' '.repeat(MARK_PX - visible(left) + WORD_GAP) + text;
  });

  return ['', ...lines, ''].join('\n');
}

export function bannerColor(level: number): BannerColor {
  if (level >= 3) { return BannerColor.Truecolor; }
  if (level >= 1) { return BannerColor.Ansi; }
  return BannerColor.Plain;
}

export enum Motion {
  Still,
  Orbit
}

const ORBIT_FRAMES = 22;
const FRAME_MS = 38;

// Not Bun.sleep: the npm build of this CLI runs on Node.
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Prints the banner. On an interactive terminal the satellite first makes one
 * eased lap of the ring (about 0.8 s), then settles where it rests.
 */
export async function showBanner(options: Omit<BannerOptions, 'orbit'>, motion: Motion): Promise<void> {
  const out = process.stdout;
  const final = renderBanner(options);
  const still = motion === Motion.Still || !out.isTTY || options.color === BannerColor.Plain || Boolean(process.env.CI);

  if (still) {
    out.write(final + '\n');
    return;
  }

  const height = final.split('\n').length;
  const showCursor = () => out.write(`${ESC}?25h`);

  // Ctrl+C mid-lap skips `finally`, and the shell would keep a hidden cursor.
  const onInterrupt = () => {
    showCursor();
    process.exit(130);
  };
  process.once('SIGINT', onInterrupt);

  out.write(`${ESC}?25l`);
  try {
    for (let f = 0; f <= ORBIT_FRAMES; f++) {
      const t = 1 - Math.pow(1 - f / ORBIT_FRAMES, 3);
      const frame = renderBanner({ ...options, orbit: ORBIT_REST - 2 * Math.PI * (1 - t) });
      if (f > 0) {
        out.write(`${ESC}${height}A\r`);
      }
      out.write(frame.split('\n').map((l) => `${l}${ESC}K`).join('\n') + '\n');
      await sleep(FRAME_MS);
    }
  } finally {
    process.off('SIGINT', onInterrupt);
    showCursor();
  }
}
