#!/usr/bin/env bun
/**
 * Build Node-targeted JS bundles for npm (`npm i -g crumbless-cli`).
 *
 *   bun run scripts/build-npm.ts
 *
 * Output:
 *   dist-npm/cli.js        → bin `crumbless`
 *   dist-npm/mcp-stdio.js  → bin `crumbless-mcp`
 *   dist-npm/package.json  → publishable package root (copied fields)
 */

import { chmodSync, mkdirSync, existsSync, lstatSync, rmSync, writeFileSync, readFileSync, readdirSync } from 'fs';
import { basename, join } from 'path';

const ROOT = join(import.meta.dir, '..');
const OUT = join(ROOT, 'dist-npm');
const NODE_SHEBANG = '#!/usr/bin/env node\n';
const entries = [
  { entry: join(ROOT, 'cli.ts'), outfile: join(OUT, 'cli.js'), command: 'crumbless' },
  { entry: join(ROOT, 'mcp/stdio.ts'), outfile: join(OUT, 'mcp-stdio.js'), command: 'crumbless-mcp' },
];
const documents = ['README.md', 'LICENSE'];
const files = [...entries.map(({ outfile }) => basename(outfile)), ...documents];

function readPackageFile(path: string): string {
  const file = lstatSync(path, { throwIfNoEntry: false });
  if (!file?.isFile() || file.size === 0) {
    throw new Error(`Missing or invalid package file: ${path}`);
  }
  const text = readFileSync(path, 'utf8');
  if (!text.trim()) {
    throw new Error(`Empty package file: ${path}`);
  }
  return text;
}

function readNodeBundle(path: string): string {
  const body = readPackageFile(path).replace(/^#![^\r\n]*(?:\r\n|\r|\n|$)/, '');
  if (!body.trim()) {
    throw new Error(`Empty JavaScript bundle: ${path}`);
  }
  return NODE_SHEBANG + body;
}

if (existsSync(OUT)) {
  rmSync(OUT, { recursive: true });
}
mkdirSync(OUT, { recursive: true });

try {
  for (const { entry, outfile } of entries) {
    console.log(`  Bundling ${outfile.replace(ROOT + '/', '')}…`);
    const proc = Bun.spawnSync([
      'bun', 'build',
      entry,
      '--target=node',
      '--outfile', outfile,
      '--minify',
    ], {
      cwd: ROOT,
      stdout: 'inherit',
      stderr: 'inherit',
    });
    if (proc.exitCode !== 0) {
      throw new Error(`Failed: ${entry}`);
    }

    // Validate code before adding a shebang; writeFileSync does not chmod an existing file.
    writeFileSync(outfile, readNodeBundle(outfile));
    chmodSync(outfile, 0o755);
    console.log(`  ✓ ${outfile.replace(ROOT + '/', '')}`);
  }

  const pkg = JSON.parse(readPackageFile(join(ROOT, 'package.json'))) as Record<string, unknown>;
  const engines = pkg.engines as { node?: unknown } | undefined;
  if (typeof engines?.node !== 'string' || !engines.node.trim()) {
    throw new Error('The source package must declare its supported Node engine');
  }
  const publishPkg = {
    name: pkg.name,
    version: pkg.version,
    description: pkg.description,
    license: pkg.license,
    author: pkg.author,
    repository: pkg.repository,
    homepage: pkg.homepage,
    bugs: pkg.bugs,
    type: 'module',
    bin: Object.fromEntries(entries.map(({ command, outfile }) => [command, `./${basename(outfile)}`])),
    engines: { node: engines.node },
    keywords: [
      'crumbless',
      'cli',
      'social-media',
      'mcp',
      'content',
      'seo',
    ],
    files,
  };

  for (const name of documents) {
    writeFileSync(join(OUT, name), readPackageFile(join(ROOT, name)), { flag: 'wx' });
  }

  // A later compiler must not invalidate an earlier output or add undeclared files.
  for (const { outfile } of entries) {
    if (readPackageFile(outfile) !== readNodeBundle(outfile) || (lstatSync(outfile).mode & 0o777) !== 0o755) {
      throw new Error(`Invalid Node executable: ${outfile}`);
    }
  }
  const actual = readdirSync(OUT).sort();
  const expected = [...files].sort();
  if (actual.length !== expected.length || actual.some((name, index) => name !== expected[index])) {
    throw new Error('Unexpected npm package inventory');
  }

  // The manifest is the final write: failed builds are not publish-ready packages.
  writeFileSync(join(OUT, 'package.json'), JSON.stringify(publishPkg, null, 2) + '\n', { flag: 'wx' });
} catch (error) {
  rmSync(join(OUT, 'package.json'), { recursive: true, force: true });
  throw error;
}

console.log('\nDone. Validate the packed artifact before publishing.');
