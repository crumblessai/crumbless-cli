import { describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';

const BUILD_SCRIPT = readFileSync(new URL('./build-npm.ts', import.meta.url), 'utf8');
const BUILD_TIMEOUT_MS = 5_000;
const PACKAGE = {
  name: 'fixture-cli', version: '1.2.3', description: 'Fixture CLI',
  license: 'AGPL-3.0-or-later', author: 'Fixture',
  repository: { type: 'git', url: 'https://example.invalid/cli.git' },
  homepage: 'https://example.invalid', bugs: { url: 'https://example.invalid/issues' },
  engines: { node: '>=22' },
  scripts: { prepublishOnly: 'must not be copied' },
  dependencies: { unused: '1.0.0' },
};
const COMPILE_ARGS = `
out=''
target=''
while [ "$#" -gt 0 ]; do
  case "$1" in
    --outfile) out="$2"; shift 2 ;;
    --target=node) target='node'; shift ;;
    *) shift ;;
  esac
done
[ -n "$out" ] && [ "$target" = node ] || exit 2
printf '%s|%s\\n' "$target" "$out" >> compiler.calls
`;
const COMPILE_OK = `${COMPILE_ARGS}
printf 'console.log("fixture");\\n' > "$out"
chmod 600 "$out"
`;

function makeBuildDir(compiler = COMPILE_OK, pkg: Record<string, unknown> = PACKAGE) {
  const dir = mkdtempSync(join(tmpdir(), 'crumbless-npm-build-test-'));
  mkdirSync(join(dir, 'scripts'));
  mkdirSync(join(dir, 'bin'));
  mkdirSync(join(dir, 'mcp'));
  writeFileSync(join(dir, 'scripts/build-npm.ts'), BUILD_SCRIPT);
  writeFileSync(join(dir, 'cli.ts'), 'export {};\n');
  writeFileSync(join(dir, 'mcp/stdio.ts'), 'export {};\n');
  writeFileSync(join(dir, 'package.json'), JSON.stringify(pkg));
  writeFileSync(join(dir, 'README.md'), 'Fixture CLI\n');
  writeFileSync(join(dir, 'LICENSE'), 'Fixture license\n');
  writeFileSync(join(dir, 'target.js'), 'protected fixture\n');
  writeFileSync(join(dir, 'bin/bun'), `#!/bin/sh\n${compiler}\n`, { mode: 0o755 });
  return dir;
}

function runBuild(dir: string) {
  return spawnSync(process.execPath, ['--no-env-file', join(dir, 'scripts/build-npm.ts')], {
    cwd: dir,
    env: { PATH: `${join(dir, 'bin')}${delimiter}${process.env.PATH ?? ''}`, CI: '1' },
    encoding: 'utf8',
    timeout: BUILD_TIMEOUT_MS,
  });
}

describe('npm package build', () => {
  test('builds only the Node package contract and makes both bins executable', () => {
    const dir = makeBuildDir();
    try {
      const result = runBuild(dir);
      expect(result.error).toBeUndefined();
      expect(result.signal).toBeNull();
      expect(result.status).toBe(0);
      const out = join(dir, 'dist-npm');
      expect(readdirSync(out).sort()).toEqual(['LICENSE', 'README.md', 'cli.js', 'mcp-stdio.js', 'package.json']);
      for (const file of ['cli.js', 'mcp-stdio.js']) {
        expect(readFileSync(join(out, file), 'utf8')).toBe('#!/usr/bin/env node\nconsole.log("fixture");\n');
        expect(lstatSync(join(out, file)).mode & 0o777).toBe(0o755);
      }
      const pkg = JSON.parse(readFileSync(join(out, 'package.json'), 'utf8'));
      expect(pkg).toMatchObject({
        name: PACKAGE.name, version: PACKAGE.version, license: PACKAGE.license,
        repository: PACKAGE.repository, bugs: PACKAGE.bugs, engines: PACKAGE.engines,
        type: 'module', bin: { crumbless: './cli.js', 'crumbless-mcp': './mcp-stdio.js' },
        files: ['cli.js', 'mcp-stdio.js', 'README.md', 'LICENSE'],
      });
      expect(pkg.scripts).toBeUndefined();
      expect(pkg.dependencies).toBeUndefined();
      expect(pkg.gitHead).toBeUndefined();
      expect(readFileSync(join(dir, 'compiler.calls'), 'utf8').trim().split('\n')).toEqual([
        `node|${join(out, 'cli.js')}`, `node|${join(out, 'mcp-stdio.js')}`,
      ]);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  test('uses the declared Node engine instead of a separate hardcoded floor', () => {
    const dir = makeBuildDir(COMPILE_OK, { ...PACKAGE, engines: { node: '>=22.14.0' } });
    try {
      const result = runBuild(dir);
      expect(result.status).toBe(0);
      expect(JSON.parse(readFileSync(join(dir, 'dist-npm/package.json'), 'utf8')).engines).toEqual({ node: '>=22.14.0' });
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  test.each(['first', 'second'] as const)('a %s compiler failure cannot leave a publishable manifest', (stage) => {
    const compiler = stage === 'first' ? `${COMPILE_OK}\nexit 23` : `${COMPILE_OK}\ncase "$out" in */mcp-stdio.js) exit 24 ;; esac`;
    const dir = makeBuildDir(compiler);
    try {
      const result = runBuild(dir);
      expect(result.error).toBeUndefined();
      expect(result.signal).toBeNull();
      expect(result.status).not.toBeNull();
      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain('Failed:');
      expect(result.stdout).not.toContain('Done.');
      expect(existsSync(join(dir, 'dist-npm/package.json'))).toBe(false);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  test.each(['compiler-failure', 'inventory-rejection'] as const)('removes a compiler-created manifest after %s', (failure) => {
    const compiler = `${COMPILE_OK}\ncp package.json dist-npm/package.json\n${failure === 'compiler-failure' ? 'exit 23' : ''}`;
    const dir = makeBuildDir(compiler);
    try {
      const result = runBuild(dir);
      expect(result.error).toBeUndefined();
      expect(result.signal).toBeNull();
      expect(result.status).not.toBeNull();
      expect(result.status).not.toBe(0);
      expect(existsSync(join(dir, 'dist-npm/package.json'))).toBe(false);
      expect(result.stdout).not.toContain('Done.');
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  const invalidOutputs = {
    missing: 'exit 0',
    empty: ': > "$out"',
    whitespace: 'printf " \\n" > "$out"',
    'shebang-only': 'printf "#!/usr/bin/env bun" > "$out"',
    directory: 'mkdir "$out"',
    symlink: 'ln -s ../target.js "$out"',
  };
  test.each(Object.entries(invalidOutputs))('rejects %s compiler output before rewriting it', (_name, action) => {
    const dir = makeBuildDir(`${COMPILE_ARGS}\n${action}`);
    try {
      const result = runBuild(dir);
      expect(result.error).toBeUndefined();
      expect(result.signal).toBeNull();
      expect(result.status).not.toBeNull();
      expect(result.status).not.toBe(0);
      expect(result.stdout).not.toContain('Done.');
      expect(existsSync(join(dir, 'dist-npm/package.json'))).toBe(false);
      expect(readFileSync(join(dir, 'target.js'), 'utf8')).toBe('protected fixture\n');
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  test('a second empty bundle cannot leave a publishable manifest', () => {
    const dir = makeBuildDir(`${COMPILE_OK}\ncase "$out" in */mcp-stdio.js) : > "$out" ;; esac`);
    try {
      const result = runBuild(dir);
      expect(result.status).not.toBe(0);
      expect(existsSync(join(dir, 'dist-npm/package.json'))).toBe(false);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  test.each(['README.md', 'LICENSE'])('missing %s prevents manifest publication', (file) => {
    const dir = makeBuildDir();
    try {
      rmSync(join(dir, file));
      const result = runBuild(dir);
      expect(result.status).not.toBe(0);
      expect(existsSync(join(dir, 'dist-npm/package.json'))).toBe(false);
      expect(result.stdout).not.toContain('Done.');
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  test.each(['README.md', 'LICENSE'])('empty %s prevents manifest publication', (file) => {
    const dir = makeBuildDir();
    try {
      writeFileSync(join(dir, file), '');
      const result = runBuild(dir);
      expect(result.status).not.toBe(0);
      expect(existsSync(join(dir, 'dist-npm/package.json'))).toBe(false);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  test('removes stale outputs rather than packaging files from an earlier run', () => {
    const dir = makeBuildDir('exit 0');
    try {
      mkdirSync(join(dir, 'dist-npm'));
      for (const name of ['cli.js', 'mcp-stdio.js', 'package.json', 'unlisted.txt']) {
        writeFileSync(join(dir, 'dist-npm', name), 'stale');
      }
      const result = runBuild(dir);
      expect(result.status).not.toBe(0);
      expect(readdirSync(join(dir, 'dist-npm'))).toEqual([]);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  test('the final inventory rejects a first bundle removed by the second compiler', () => {
    const dir = makeBuildDir(`${COMPILE_OK}\ncase "$out" in */mcp-stdio.js) rm -f dist-npm/cli.js ;; esac`);
    try {
      const result = runBuild(dir);
      expect(result.status).not.toBe(0);
      expect(existsSync(join(dir, 'dist-npm/package.json'))).toBe(false);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  test.each(['bun', 'node', 'crlf'] as const)('normalizes a %s shebang without duplicating it', (header) => {
    const prefix = header === 'crlf' ? '#!/usr/bin/env bun\\r\\n' : `#!/usr/bin/env ${header}\\n`;
    const dir = makeBuildDir(`${COMPILE_ARGS}\nprintf '${prefix}console.log("fixture");\\n' > "$out"`);
    try {
      const result = runBuild(dir);
      expect(result.status).toBe(0);
      for (const file of ['cli.js', 'mcp-stdio.js']) {
        expect(readFileSync(join(dir, 'dist-npm', file), 'utf8')).toBe('#!/usr/bin/env node\nconsole.log("fixture");\n');
      }
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  test('the source manifest declares supported Node runtime and public package metadata', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    const mcp = JSON.parse(readFileSync(new URL('../mcp/package.json', import.meta.url), 'utf8'));
    expect(pkg.engines).toEqual({ node: '>=22' });
    expect(mcp.engines).toEqual(pkg.engines);
    expect(pkg.repository).toEqual({ type: 'git', url: 'git+https://github.com/crumblessai/crumbless-cli.git' });
    expect(pkg.bugs).toEqual({ url: 'https://github.com/crumblessai/crumbless-cli/issues' });
  });
});
