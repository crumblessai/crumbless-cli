import { describe, expect, test } from 'bun:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const DEPENDENCIES = new Set(['../lib/display.ts', 'fs', 'path', 'url']);
const FORBIDDEN_GLOBALS = new Set(['Bun', 'global', 'globalThis', 'eval', 'Function', '__dirname', '__filename']);

function compileUpdate(source: string): string {
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    fileName: 'update.fixture.ts',
    reportDiagnostics: true,
    transformers: { before: [context => {
      const visit: ts.Visitor = node => {
        if (ts.isPropertyAccessExpression(node) && ts.isMetaProperty(node.expression) && node.name.text === 'url') {
          return ts.factory.createIdentifier('fixtureModuleUrl');
        }
        return ts.visitEachChild(node, visit, context);
      };
      return root => ts.visitNode(root, visit) as ts.SourceFile;
    }] },
  });
  assert.equal(compiled.diagnostics?.some(item => item.category === ts.DiagnosticCategory.Error), false);
  const parsed = ts.createSourceFile('update.fixture.js', compiled.outputText, ts.ScriptTarget.ES2022, true);
  function validate(node: ts.Node) {
    assert.notEqual(node.kind, ts.SyntaxKind.ImportKeyword, 'Native imports are forbidden');
    assert.equal(ts.isImportDeclaration(node), false, 'Native imports are forbidden');
    if (ts.isIdentifier(node)) {
      assert.equal(FORBIDDEN_GLOBALS.has(node.text), false, `Forbidden capability: ${node.text}`);
      if (node.text === 'require') {
        const call = node.parent;
        assert.ok(ts.isCallExpression(call) && call.expression === node, 'Loader aliases are forbidden');
        assert.equal(call.arguments.length, 1);
        const dependency = call.arguments[0];
        assert.ok(ts.isStringLiteral(dependency), 'Computed dependencies are forbidden');
        assert.ok(DEPENDENCIES.has(dependency.text), `Unexpected dependency: ${dependency.text}`);
      }
    }
    ts.forEachChild(node, validate);
  }
  validate(parsed);
  return compiled.outputText;
}

// Reviewed source runs with synthetic process/fs/fetch, not a production import or builtin mock.
const UPDATE_SCRIPT = `
  import assert from 'node:assert/strict';
  import { Script } from 'node:vm';
  import { posix } from 'node:path';
  import { fileURLToPath } from 'node:url';

  const EXIT = Symbol('fixture exit');
  let result = { logs: [], errors: [], fetches: [], writes: [], modes: [], renames: [], exitCode: 0 };
  const dependencies = Object.freeze({
    '../lib/display.ts': Object.freeze({ c: Object.freeze({ bold: text => text, green: text => text }) }),
    fs: Object.freeze({
      existsSync: path => path === fixture.gitPath,
      writeFileSync: (path, bytes) => { result = { ...result, writes: [...result.writes, [path, bytes.toString()]] }; },
      chmodSync: (path, mode) => { result = { ...result, modes: [...result.modes, [path, mode]] }; },
      renameSync: (from, to) => { result = { ...result, renames: [...result.renames, [from, to]] }; },
    }),
    path: Object.freeze({ join: posix.join, dirname: posix.dirname }),
    url: Object.freeze({ fileURLToPath }),
  });
  const module = { exports: {} };
  const context = {
    module, exports: module.exports, Buffer, fixtureModuleUrl: fixture.moduleUrl,
    require: specifier => {
      assert.ok(Object.hasOwn(dependencies, specifier), 'Unknown fixture dependency');
      return dependencies[specifier];
    },
    process: Object.freeze({
      platform: fixture.platform, arch: 'x64', execPath: fixture.execPath,
      argv: Object.freeze([fixture.execPath, fixture.argvPath]),
      exit: code => { result = { ...result, exitCode: code }; throw EXIT; },
    }),
    console: Object.freeze({
      log: text => { result = { ...result, logs: [...result.logs, text] }; },
      error: text => { result = { ...result, errors: [...result.errors, text] }; },
    }),
    fetch: async url => {
      result = { ...result, fetches: [...result.fetches, url] };
      if (fixture.channel !== 'binary') {
        throw new Error('Unexpected standalone download');
      }
      return { ok: true, arrayBuffer: async () => Uint8Array.from(Buffer.from('fixture binary')).buffer };
    },
  };
  new Script(compiledSource, { filename: 'update.fixture.cjs' }).runInNewContext(context, {
    contextCodeGeneration: { strings: false, wasm: false },
  });
  try {
    await module.exports.cmdUpdate();
  } catch (error) {
    if (error !== EXIT) {
      throw error;
    }
  }
  console.log(JSON.stringify(result));
`;

type Fixture = {
  platform: string;
  execPath: string;
  argvPath: string;
  moduleUrl: string;
  gitPath?: string;
  channel: 'npm' | 'homebrew' | 'source' | 'binary' | 'unsupported';
};

function updateResult(fixture: Fixture) {
  const compiledSource = compileUpdate(readFileSync(new URL('./update.ts', import.meta.url), 'utf8'));
  const script = `const fixture = ${JSON.stringify(fixture)}; const compiledSource = ${JSON.stringify(compiledSource)}; ${UPDATE_SCRIPT}`;
  const result = spawnSync('node', ['--input-type=module', '--eval', script], {
    env: { PATH: process.env.PATH ?? '' }, encoding: 'utf8', timeout: 5_000, killSignal: 'SIGKILL',
  });
  expect(result.error).toBeUndefined();
  expect(result.signal).toBeNull();
  expect(result.status).toBe(0);
  return JSON.parse(result.stdout);
}

const fixtures: Record<string, Fixture> = {
  'Windows npm': {
    platform: 'win32', execPath: 'C:\\Program Files\\nodejs\\node.exe',
    argvPath: 'C:\\Users\\fixture\\npm\\node_modules\\crumbless-cli\\cli.js',
    moduleUrl: 'file:///C:/Users/fixture/npm/node_modules/crumbless-cli/cli.js', channel: 'npm',
  },
  'Linux global npm symlink': {
    platform: 'linux', execPath: '/fixture/bin/node', argvPath: '/fixture-prefix/bin/crumbless',
    moduleUrl: 'file:///fixture-prefix/lib/node_modules/crumbless-cli/cli.js', channel: 'npm',
  },
  'npm under a Homebrew prefix': {
    platform: 'darwin', execPath: '/opt/homebrew/bin/node', argvPath: '/opt/homebrew/bin/crumbless',
    moduleUrl: 'file:///opt/homebrew/lib/node_modules/crumbless-cli/cli.js', channel: 'npm',
  },
  Homebrew: {
    platform: 'darwin', execPath: '/opt/homebrew/Cellar/crumbless/0.1.2/bin/crumbless',
    argvPath: '/opt/homebrew/bin/crumbless', moduleUrl: 'file:///bundle/cli.js', channel: 'homebrew',
  },
  source: {
    platform: 'linux', execPath: '/fixture/bin/bun', argvPath: '/fixture-repo/cli/cli.ts',
    moduleUrl: 'file:///fixture-repo/cli/commands/update.ts', gitPath: '/fixture-repo/.git', channel: 'source',
  },
  'unsupported standalone Windows': {
    platform: 'win32', execPath: 'C:\\Tools\\crumbless.exe', argvPath: 'C:\\Tools\\crumbless.exe',
    moduleUrl: 'bun:bundle', channel: 'unsupported',
  },
  'standalone Linux': {
    platform: 'linux', execPath: '/fixture/bin/crumbless', argvPath: '/fixture/bin/crumbless',
    moduleUrl: 'bun:bundle', channel: 'binary',
  },
};
const guidance = {
  npm: 'npm install -g crumbless-cli@latest',
  homebrew: 'brew update && brew upgrade crumbless',
  source: 'git pull && bun install',
};

describe('update install channels', () => {
  test.each(Object.entries(fixtures))('%s follows its own update channel', (_name, fixture) => {
    const result = updateResult(fixture);
    if (fixture.channel === 'binary') {
      expect(result.exitCode).toBe(0);
      expect(result.fetches).toEqual(['https://github.com/crumblessai/crumbless-cli/releases/latest/download/crumbless-linux-x64']);
      expect(result.writes).toEqual([['/fixture/bin/crumbless.tmp', 'fixture binary']]);
      expect(result.modes).toEqual([['/fixture/bin/crumbless.tmp', 0o755]]);
      expect(result.renames).toEqual([['/fixture/bin/crumbless.tmp', '/fixture/bin/crumbless']]);
      return;
    }
    expect(result.fetches).toEqual([]);
    expect(result.writes).toEqual([]);
    expect(result.modes).toEqual([]);
    expect(result.renames).toEqual([]);
    if (fixture.channel === 'unsupported') {
      expect(result.exitCode).toBe(1);
      expect(result.errors.join('\n')).toContain('win32-x64');
      return;
    }
    expect(result.exitCode).toBe(0);
    expect(result.errors).toEqual([]);
    expect(result.logs.join('\n')).toContain(guidance[fixture.channel]);
  });

  test.each([
    'import { readFileSync } from "node:fs"; export const value = readFileSync("secret");',
    'export const value = import("node:fs");',
    'export const value = Bun.file("secret");',
    'export const value = globalThis.process;',
    'const load = require; export const value = load("fs");',
  ])('the fixture rejects an uncontrolled dependency: %s', source => {
    expect(() => compileUpdate(source)).toThrow();
  });
});
