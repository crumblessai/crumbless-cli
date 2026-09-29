import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dir, '..');
const INSTALL_GUIDES = [
  'README.md',
  'docs/distribute.md',
  'docs/mcp.md',
  'skills/crumbless/references/cli.md',
  'skills/crumbless/references/mcp.md',
];

function source(path: string) {
  return readFileSync(join(ROOT, path), 'utf8');
}

describe('npm installation guidance', () => {
  test.each(INSTALL_GUIDES)('%s explains the published npm install', path => {
    expect(source(path)).toContain('npm install -g crumbless-cli');
  });

  test('the packaged README links omitted files to the public repository', () => {
    const targets = [...source('README.md').matchAll(/\]\(([^)]+)\)/g)].map(match => match[1]);
    const missing = targets.filter(target => !/^(https?:|#|mailto:)/.test(target) && target !== 'LICENSE');
    expect(missing).toEqual([]);
  });
});
