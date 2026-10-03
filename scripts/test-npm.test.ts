import { describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { inspectPackage, validateListing, validateManifest } from './test-npm.mjs';

const VERSION = '1.2.3';
const FILES = ['LICENSE', 'README.md', 'cli.js', 'mcp-stdio.js', 'package.json'];
const MANIFEST = {
  name: 'crumbless-cli', version: VERSION, description: 'Fixture CLI',
  license: 'AGPL-3.0-or-later', author: 'Crumbless', homepage: 'https://crumbless.ai',
  repository: { type: 'git', url: 'git+https://github.com/crumblessai/crumbless-cli.git' },
  bugs: { url: 'https://github.com/crumblessai/crumbless-cli/issues' },
  type: 'module', engines: { node: '>=22' },
  bin: { crumbless: './cli.js', 'crumbless-mcp': './mcp-stdio.js' },
  keywords: ['crumbless'], files: ['cli.js', 'mcp-stdio.js', 'README.md', 'LICENSE'],
};
const LISTING = FILES.map(name => `${name.endsWith('.js') ? '-rwxr-xr-x' : '-rw-r--r--'} 0/0 42 2026-01-01 00:00 package/${name}`).join('\n');

function runnerUrl(dir: string) {
  const source = readFileSync(new URL('./test-npm.mjs', import.meta.url), 'utf8');
  expect(source.match(/^function runtimeEnvironment\(/gm)).toHaveLength(1);
  expect(source.match(/^async function runBin\(/gm)).toHaveLength(1);
  expect(source.match(/^function temporaryDirectory\(/gm)).toHaveLength(1);
  const exposed = source.replace(/^function runtimeEnvironment\(/m, 'export function runtimeEnvironment(')
    .replace(/^async function runBin\(/m, 'export async function runBin(')
    .replace(/^function temporaryDirectory\(/m, 'export function temporaryDirectory(');
  const runner = join(dir, 'runner.mjs');
  writeFileSync(runner, exposed);
  return pathToFileURL(runner).href;
}

describe('npm artifact contract', () => {
  test('accepts the complete public manifest without dependencies or lifecycle scripts', () => {
    expect(() => validateManifest(MANIFEST, VERSION)).not.toThrow();
  });

  test.each([
    ['private git metadata', { ...MANIFEST, gitHead: 'a'.repeat(40) }],
    ['lifecycle scripts', { ...MANIFEST, scripts: { postinstall: 'unexpected' } }],
    ['dependencies', { ...MANIFEST, dependencies: { unexpected: '*' } }],
    ['private flag', { ...MANIFEST, private: true }],
    ['different name', { ...MANIFEST, name: 'other-package' }],
    ['different version', { ...MANIFEST, version: '9.9.9' }],
    ['unsupported Node', { ...MANIFEST, engines: { node: '>=20' } }],
    ['private repository', { ...MANIFEST, repository: { type: 'git', url: 'git+https://example.invalid/private.git' } }],
    ['source MCP entry', { ...MANIFEST, bin: { ...MANIFEST.bin, 'crumbless-mcp': './mcp/stdio.ts' } }],
    ['extra package files', { ...MANIFEST, files: [...MANIFEST.files, 'extra.txt'] }],
  ])('rejects %s', (_name, manifest) => {
    expect(() => validateManifest(manifest, VERSION)).toThrow();
  });

  test('accepts GNU and BSD tar inventories', () => {
    expect(validateListing(LISTING)).toEqual(FILES);
    expect(validateListing(LISTING.replaceAll('0/0 42 2026-01-01 00:00', '0 0 0 42 Oct 26 1985'))).toEqual(FILES);
  });

  test.each([
    ['extra entry', LISTING + '\n-rw-r--r-- 0/0 42 2026-01-01 00:00 package/extra.txt'],
    ['duplicate entry', LISTING + '\n' + LISTING.split('\n')[0]],
    ['missing entry', LISTING.split('\n').slice(1).join('\n')],
    ['non-executable CLI', LISTING.replace('-rwxr-xr-x', '-rw-r--r--')],
    ['symlink', LISTING.replace('-rwxr-xr-x', 'lrwxr-xr-x')],
    ['path traversal', LISTING.replace('package/cli.js', 'package/../cli.js')],
    ['hard link', LISTING.replace('package/cli.js', 'package/cli.js link to elsewhere')],
  ])('rejects a tar inventory with %s', (_name, listing) => {
    expect(() => validateListing(listing)).toThrow();
  });

  test.each(['valid', 'bad-shebang', 'empty-code', 'empty-document', 'private-metadata'] as const)(
    'checks actual tar bytes: %s', scenario => {
      const dir = mkdtempSync(join(tmpdir(), 'crumbless-npm-artifact-test-'));
      try {
        mkdirSync(join(dir, 'package'));
        for (const name of FILES) {
          const text = name === 'package.json' ? JSON.stringify(MANIFEST)
            : name.endsWith('.js') ? '#!/usr/bin/env node\nconsole.log("fixture");\n' : 'Fixture document\n';
          const path = join(dir, 'package', name);
          writeFileSync(path, text);
          chmodSync(path, name.endsWith('.js') ? 0o755 : 0o644);
        }
        if (scenario === 'bad-shebang') {
          writeFileSync(join(dir, 'package/cli.js'), '#!/usr/bin/env bun\nconsole.log("fixture");\n');
        }
        if (scenario === 'empty-code') {
          writeFileSync(join(dir, 'package/mcp-stdio.js'), '#!/usr/bin/env node\n');
        }
        if (scenario === 'empty-document') {
          writeFileSync(join(dir, 'package/LICENSE'), ' \n');
        }
        if (scenario === 'private-metadata') {
          writeFileSync(join(dir, 'package/package.json'), JSON.stringify({ ...MANIFEST, gitHead: 'b'.repeat(40) }));
        }
        const archive = join(dir, 'fixture.tgz');
        const packed = spawnSync('tar', ['-czf', archive, '-C', dir, ...FILES.map(name => `package/${name}`)], {
          env: { PATH: process.env.PATH ?? '' }, encoding: 'utf8', timeout: 5_000,
        });
        expect(packed.status).toBe(0);
        if (scenario !== 'valid') {
          expect(() => inspectPackage(archive, VERSION)).toThrow();
          return;
        }
        const bytes = readFileSync(archive);
        expect(inspectPackage(archive, VERSION)).toEqual({
          name: MANIFEST.name, version: VERSION, files: FILES,
          sha256: createHash('sha256').update(bytes).digest('hex'),
          integrity: `sha512-${createHash('sha512').update(bytes).digest('base64')}`,
        });
      } finally { rmSync(dir, { recursive: true, force: true }); }
    },
  );
});

describe('npm smoke process isolation', () => {
  test('canonicalizes an aliased temp directory without widening filesystem permissions', () => {
    const dir = realpathSync(mkdtempSync(join(tmpdir(), 'crumbless-npm-realpath-test-')));
    try {
      const actual = join(dir, 'actual');
      const alias = join(dir, 'alias');
      const canary = join(dir, 'outside.txt');
      mkdirSync(actual);
      symlinkSync(actual, alias, 'junction');
      writeFileSync(canary, 'synthetic outside file\n');
      const code = `
import { realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
const { temporaryDirectory, runtimeEnvironment } = await import(${JSON.stringify(runnerUrl(dir))});
const root = temporaryDirectory();
try {
  const env = runtimeEnvironment(root, join(root, 'prefix'));
  const main = join(root, 'main.cjs');
  writeFileSync(main, 'try { require("node:fs").readFileSync(process.argv[2]); process.exitCode = 1; } catch (error) { if (error.code !== "ERR_ACCESS_DENIED") throw error; console.log("isolated"); }');
  const child = spawnSync(join(root, 'runtime', process.platform === 'win32' ? 'node.exe' : 'node'), [main, ${JSON.stringify(canary)}], {
    cwd: root, env, encoding: 'utf8', timeout: 5000
  });
  console.log(JSON.stringify({ root, canonical: realpathSync(root), status: child.status, stdout: child.stdout, stderr: child.stderr }));
} finally {
  rmSync(root, { recursive: true, force: true });
}`;
      const result = spawnSync('node', ['--input-type=module', '--eval', code], {
        cwd: dir, env: { PATH: process.env.PATH ?? '', TMPDIR: alias, TMP: alias, TEMP: alias },
        encoding: 'utf8', timeout: 10_000,
      });
      expect(result.error).toBeUndefined();
      expect(result.signal).toBeNull();
      expect(result.status).toBe(0);
      const child = JSON.parse(result.stdout);
      expect(child.root).toBe(child.canonical);
      expect(child.status).toBe(0);
      expect(child.stdout.trim()).toBe('isolated');
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  test('honors the caller deadline instead of the default runtime deadline', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'crumbless-npm-deadline-test-'));
    try {
      const { runBin } = await import(runnerUrl(dir));
      const delayed = join(dir, 'delayed.mjs');
      writeFileSync(delayed, 'setTimeout(() => {}, 250);\n');
      let failure: Error | undefined;
      try {
        await runBin('node', [delayed], { PATH: process.env.PATH ?? '' }, dir, undefined, 25);
      } catch (error) {
        failure = error as Error;
      }
      expect(failure?.message).toContain('Runtime deadline: node');
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  test('allows Windows shims to write only inside the temporary runtime directory', () => {
    const dir = mkdtempSync(join(tmpdir(), 'crumbless-npm-windows-test-'));
    try {
      const code = `
Object.defineProperty(process, 'platform', { value: 'win32' });
const { runtimeEnvironment } = await import(${JSON.stringify(runnerUrl(dir))});
const env = runtimeEnvironment(${JSON.stringify(dir)}, ${JSON.stringify(join(dir, 'prefix'))});
console.log(JSON.stringify({ ownerDirectory: env.NPM_SMOKE_DIR, options: env.NODE_OPTIONS }));`;
      const result = spawnSync('node', ['--input-type=module', '--eval', code], {
        cwd: dir, env: { PATH: process.env.PATH ?? '', SystemRoot: 'C:\\Windows' },
        encoding: 'utf8', timeout: 5_000,
      });
      expect(result.error).toBeUndefined();
      expect(result.signal).toBeNull();
      expect(result.status).toBe(0);
      const runtime = JSON.parse(result.stdout);
      expect(runtime.ownerDirectory).toBe(join(dir, 'runtime'));
      expect(runtime.options).toContain(`--allow-fs-write=${JSON.stringify(join(dir, 'runtime').replace(/\\/g, '/'))}`);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  test.skipIf(process.platform !== 'linux')('rotates real Node owner markers across Windows shim calls', () => {
    const dir = mkdtempSync(join(tmpdir(), 'crumbless-npm-shim-test-'));
    try {
      const system = join(dir, 'C:\\Windows', 'System32');
      mkdirSync(system, { recursive: true });
      writeFileSync(join(system, 'cmd.exe'), `#!/bin/sh
printf '%s|%s\\n' "$NPM_SMOKE_PID_FILE" "$NPM_SMOKE_NONCE"
exec "$NPM_SMOKE_DIR/node.exe" -p 1
`, { mode: 0o755 });
      const code = `
Object.defineProperty(process, 'platform', { value: 'win32' });
const { runtimeEnvironment, runBin } = await import(${JSON.stringify(runnerUrl(dir))});
const env = runtimeEnvironment(${JSON.stringify(dir)}, ${JSON.stringify(join(dir, 'prefix'))});
const first = await runBin('crumbless.cmd', [], env, ${JSON.stringify(dir)});
const second = await runBin('crumbless.cmd', [], env, ${JSON.stringify(dir)});
console.log(JSON.stringify([first, second]));`;
      const result = spawnSync('node', ['--input-type=module', '--eval', code], {
        cwd: dir, env: { PATH: process.env.PATH ?? '', SystemRoot: 'C:\\Windows' },
        encoding: 'utf8', timeout: 5_000,
      });
      expect(result.error).toBeUndefined();
      expect(result.signal).toBeNull();
      if (result.status !== 0) {
        throw new Error(result.stderr || 'Windows shim fixture failed');
      }
      const [first, second] = JSON.parse(result.stdout);
      for (const output of [first, second]) {
        const [marker, response] = output.trim().split('\n');
        const [file, nonce] = marker.split('|');
        expect(file.startsWith(join(dir, 'runtime'))).toBe(true);
        expect(nonce.length).toBeGreaterThan(0);
        expect(response).toBe('1');
      }
      expect(first).not.toBe(second);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  test.skipIf(process.platform !== 'linux')('kills the shim owner when its wrapper exits first', () => {
    const dir = mkdtempSync(join(tmpdir(), 'crumbless-npm-orphan-test-'));
    const pidFile = join(dir, 'fixture.pid');
    try {
      const sleep = Bun.which('sleep');
      expect(sleep).not.toBeNull();
      const system = join(dir, 'C:\\Windows', 'System32');
      mkdirSync(system, { recursive: true });
      writeFileSync(join(system, 'cmd.exe'), `#!/bin/sh
"$NPM_SMOKE_DIR/node.exe" -e 'setTimeout(() => {}, 100000)' >/dev/null 2>&1 &
printf '%s\\n' "$!" > "$FIXTURE_PID_FILE"
i=0
while [ "$i" -lt 200 ] && [ ! -f "$NPM_SMOKE_PID_FILE" ]; do
  "${sleep}" 0.01
  i=$((i + 1))
done
test -f "$NPM_SMOKE_PID_FILE"
`, { mode: 0o755 });
      writeFileSync(join(system, 'taskkill.exe'), '#!/bin/sh\n[ "$1" = /pid ] || exit 2\nkill -9 "$2" 2>/dev/null || true\n', { mode: 0o755 });
      const code = `
Object.defineProperty(process, 'platform', { value: 'win32' });
const { runtimeEnvironment, runBin } = await import(${JSON.stringify(runnerUrl(dir))});
const env = { ...runtimeEnvironment(${JSON.stringify(dir)}, ${JSON.stringify(join(dir, 'prefix'))}), FIXTURE_PID_FILE: ${JSON.stringify(pidFile)} };
try {
  await runBin('crumbless.cmd', [], env, ${JSON.stringify(dir)}, undefined, 3000);
  console.log(JSON.stringify({ outcome: 'orphaned' }));
} catch (error) {
  console.log(JSON.stringify({ outcome: error.message }));
}`;
      const result = spawnSync('node', ['--input-type=module', '--eval', code], {
        cwd: dir, env: { PATH: process.env.PATH ?? '', SystemRoot: 'C:\\Windows' },
        encoding: 'utf8', timeout: 7_000,
      });
      expect(result.error).toBeUndefined();
      expect(result.signal).toBeNull();
      expect(result.status).toBe(0);
      const { outcome } = JSON.parse(result.stdout);
      expect(outcome).toContain('Windows shim left a Node process running');
      expect(readdirSync(join(dir, 'runtime')).filter(name => name.startsWith('owner-'))).toEqual([]);
      const pid = Number(readFileSync(pidFile, 'utf8'));
      const state = existsSync(`/proc/${pid}/stat`) ? readFileSync(`/proc/${pid}/stat`, 'utf8').split(' ')[2] : 'gone';
      expect(['gone', 'Z']).toContain(state);
    } finally {
      if (existsSync(pidFile)) {
        const pid = Number(readFileSync(pidFile, 'utf8'));
        if (Number.isSafeInteger(pid) && pid > 0) {
          try { process.kill(pid, 'SIGKILL'); } catch (error) {
            if ((error as NodeJS.ErrnoException).code !== 'ESRCH') {
              throw error;
            }
          }
        }
      }
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
