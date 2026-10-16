#!/usr/bin/env node
/** Pack once outside Git, then test those exact bytes on each supported Node platform. */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { constants, copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, delimiter, dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';

const FILES = ['LICENSE', 'README.md', 'cli.js', 'mcp-stdio.js', 'package.json'];
const MANIFEST_KEYS = ['author', 'bin', 'bugs', 'description', 'engines', 'files', 'homepage', 'keywords', 'license', 'name', 'repository', 'type', 'version'];
const NODE_SHEBANG = '#!/usr/bin/env node\n';
const COMMAND_TIMEOUT_MS = 30_000;
const INSTALL_TIMEOUT_MS = 90_000;
const SHUTDOWN_TIMEOUT_MS = 5_000;
const MAX_OUTPUT_BYTES = 16 * 1024 * 1024;
const EXPECTED_TOOL_COUNT = 64;
const PROTOCOL_VERSION = '2025-11-25';
const WINDOWS = process.platform === 'win32';

function baseEnvironment() {
  const keys = ['PATH', 'TEMP', 'TMP', 'TMPDIR'];
  const inherited = Object.fromEntries(keys.filter(key => process.env[key] !== undefined).map(key => [key, process.env[key]]));
  if (!WINDOWS) {
    return inherited;
  }
  const systemRoot = process.env.SystemRoot;
  assert.match(systemRoot ?? '', /^[A-Za-z]:\\[A-Za-z0-9_. \\-]+$/, 'Unsafe Windows system root');
  return {
    ...inherited, SystemRoot: systemRoot, WINDIR: systemRoot,
    COMSPEC: join(systemRoot, 'System32', 'cmd.exe'), PATHEXT: '.COM;.EXE;.BAT;.CMD',
  };
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    env: baseEnvironment(), encoding: 'utf8', timeout: COMMAND_TIMEOUT_MS,
    killSignal: 'SIGKILL', maxBuffer: MAX_OUTPUT_BYTES, ...options,
  });
  assert.ifError(result.error);
  assert.equal(result.signal, null, `${basename(command)} terminated by signal`);
  assert.equal(result.status, 0, result.stderr || `${basename(command)} failed`);
  return result.stdout;
}

export function validateManifest(pkg, version) {
  assert.deepEqual(Object.keys(pkg).sort(), MANIFEST_KEYS, 'Unexpected package metadata');
  assert.match(version, /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/);
  assert.equal(pkg.name, 'crumbless-cli');
  assert.equal(pkg.version, version);
  assert.equal(pkg.type, 'module');
  assert.equal(pkg.license, 'AGPL-3.0-or-later');
  assert.deepEqual(pkg.engines, { node: '>=22' });
  assert.deepEqual(pkg.repository, { type: 'git', url: 'git+https://github.com/crumblessai/crumbless-cli.git' });
  assert.deepEqual(pkg.bugs, { url: 'https://github.com/crumblessai/crumbless-cli/issues' });
  assert.deepEqual(pkg.bin, { crumbless: './cli.js', 'crumbless-mcp': './mcp-stdio.js' });
  assert.deepEqual(pkg.files, ['cli.js', 'mcp-stdio.js', 'README.md', 'LICENSE']);
}

export function validateListing(listing) {
  const names = listing.trim().split(/\r?\n/).map(line => {
    const match = line.match(/^(-[rwx-]{9})\s.*\s(package\/(?:LICENSE|README\.md|cli\.js|mcp-stdio\.js|package\.json))$/);
    assert.ok(match, 'Non-regular or unexpected tar entry');
    const name = match[2].slice('package/'.length);
    assert.equal(match[1], name.endsWith('.js') ? '-rwxr-xr-x' : '-rw-r--r--', `Wrong mode: ${name}`);
    return name;
  }).sort();
  assert.deepEqual(names, FILES, 'Package inventory differs');
  return names;
}

export function inspectPackage(archive, version) {
  const stat = lstatSync(archive);
  assert.ok(stat.isFile() && stat.size > 0 && stat.size < MAX_OUTPUT_BYTES, 'Invalid tarball');
  const tar = WINDOWS ? join(process.env.SystemRoot, 'System32', 'tar.exe') : 'tar';
  const files = validateListing(run(tar, ['-tvzf', archive]));
  const contents = Object.fromEntries(files.map(name => [name, run(tar, ['-xOzf', archive, `package/${name}`])]));
  validateManifest(JSON.parse(contents['package.json']), version);
  for (const name of files) {
    assert.ok(contents[name].trim(), `Empty package file: ${name}`);
    if (name.endsWith('.js')) {
      assert.ok(contents[name].startsWith(NODE_SHEBANG), `Not a Node executable: ${name}`);
      assert.ok(contents[name].slice(NODE_SHEBANG.length).trim(), `Empty JavaScript: ${name}`);
    }
  }
  const bytes = readFileSync(archive);
  return {
    name: 'crumbless-cli', version, files,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    integrity: `sha512-${createHash('sha512').update(bytes).digest('base64')}`,
  };
}

function npmCliPath() {
  const directories = [dirname(process.execPath), ...(process.env.PATH ?? '').split(delimiter).filter(Boolean)];
  for (const directory of directories) {
    const candidates = [
      join(directory, 'node_modules/npm/bin/npm-cli.js'),
      join(directory, '../lib/node_modules/npm/bin/npm-cli.js'),
      join(directory, 'npm'),
    ];
    for (const candidate of candidates) {
      if (existsSync(candidate)) {
        const path = realpathSync(candidate);
        if (basename(path) === 'npm-cli.js' && lstatSync(path).isFile()) {
          return path;
        }
      }
    }
  }
  throw new Error('Cannot locate the installed npm CLI');
}

function temporaryDirectory() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'crumbless-npm-check-')));
  // Both npm gitHead discovery and Node dependency lookup must be outside the checkout.
  for (let directory = root; ; directory = dirname(directory)) {
    assert.equal(existsSync(join(directory, '.git')), false, 'Temporary directory is inside Git');
    assert.notEqual(basename(directory), 'node_modules', 'Temporary directory is inside node_modules');
    if (dirname(directory) === directory) {
      return root;
    }
  }
}

function npmEnvironment(root) {
  const userconfig = join(root, 'user.npmrc');
  const globalconfig = join(root, 'global.npmrc');
  for (const path of [userconfig, globalconfig]) {
    writeFileSync(path, '', { mode: 0o600, flag: 'wx' });
  }
  return {
    ...baseEnvironment(),
    npm_config_userconfig: userconfig, npm_config_globalconfig: globalconfig,
    npm_config_cache: join(root, 'cache'), npm_config_registry: 'https://registry.npmjs.org',
    npm_config_ignore_scripts: 'true', npm_config_audit: 'false', npm_config_fund: 'false',
    npm_config_update_notifier: 'false', npm_config_logs_max: '0', npm_config_offline: 'true',
  };
}

async function packPackage(dist, output, source) {
  assert.ok(source === 'working-tree' || /^[a-f0-9]{40}$/.test(source), 'Invalid source revision');
  assert.deepEqual(readdirSync(dist).sort(), FILES, 'Build output inventory differs');
  const pkg = JSON.parse(readFileSync(join(dist, 'package.json'), 'utf8'));
  validateManifest(pkg, pkg.version);
  const root = temporaryDirectory();
  let record;
  try {
    const env = npmEnvironment(root);
    const stage = join(root, 'package');
    mkdirSync(stage);
    for (const name of FILES) {
      assert.ok(lstatSync(join(dist, name)).isFile(), `Non-regular build output: ${name}`);
      copyFileSync(join(dist, name), join(stage, name), constants.COPYFILE_EXCL);
    }
    const packed = JSON.parse(await runBin(process.execPath, [npmCliPath(), 'pack', '--json', '--ignore-scripts'], env, stage, undefined, INSTALL_TIMEOUT_MS));
    assert.equal(packed.length, 1);
    const filename = `crumbless-cli-${pkg.version}.tgz`;
    assert.equal(packed[0].filename, filename);
    const archive = join(stage, filename);
    record = { schema: 1, filename, source, ...inspectPackage(archive, pkg.version) };
    assert.equal(packed[0].integrity, record.integrity);
    mkdirSync(output);
    copyFileSync(archive, join(output, filename), constants.COPYFILE_EXCL);
    writeFileSync(join(output, 'record.json'), JSON.stringify(record, null, 2) + '\n', { flag: 'wx' });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
  console.log(JSON.stringify({ state: 'npm-packed', ...record }));
}

function runtimeEnvironment(root, prefix) {
  const runtime = join(root, 'runtime');
  mkdirSync(runtime);
  const node = join(runtime, WINDOWS ? 'node.exe' : 'node');
  if (WINDOWS) {
    copyFileSync(process.execPath, node, constants.COPYFILE_EXCL);
  } else {
    symlinkSync(process.execPath, node);
  }
  const preload = join(runtime, 'owner.mjs');
  if (WINDOWS) {
    writeFileSync(preload, `import { writeFileSync } from 'node:fs';
writeFileSync(process.env.NPM_SMOKE_PID_FILE, JSON.stringify({ pid: process.pid, execPath: process.execPath, nonce: process.env.NPM_SMOKE_NONCE }), { flag: 'wx', mode: 0o600 });
`, { flag: 'wx' });
  }
  const bins = WINDOWS ? prefix : join(prefix, 'bin');
  return {
    ...baseEnvironment(), PATH: [runtime, bins].join(delimiter), NO_COLOR: '1',
    PUBLIC_APP_URL: 'https://app.example.invalid', PUBLIC_SUPABASE_URL: 'https://auth.example.invalid',
    PUBLIC_SUPABASE_ANON_KEY: 'fixture-anon-key',
    ...(WINDOWS ? { NPM_SMOKE_DIR: runtime } : {}),
    NODE_OPTIONS: `--permission --no-global-search-paths --allow-fs-read=${JSON.stringify(root.replace(/\\/g, '/'))}${WINDOWS ? ` --allow-fs-write=${JSON.stringify(runtime.replace(/\\/g, '/'))} --import=${pathToFileURL(preload).href}` : ''}`,
  };
}

function binCommand(path, args) {
  if (!WINDOWS) {
    return { command: path, args };
  }
  const words = [path, ...args];
  assert.ok(words.every(word => !/["%!&|<>^\r\n]/.test(word)), 'Unsupported Windows command character');
  return {
    command: join(process.env.SystemRoot, 'System32', 'cmd.exe'),
    args: ['/d', '/s', '/c', `"${words.map(word => `"${word}"`).join(' ')}"`],
  };
}

function readOwner(file, nonce, runtime) {
  const owner = JSON.parse(readFileSync(file, 'utf8'));
  assert.equal(owner.nonce, nonce, 'Unexpected Node owner nonce');
  assert.ok(Number.isSafeInteger(owner.pid) && owner.pid > 0, 'Invalid Node owner PID');
  assert.equal(realpathSync(owner.execPath).toLowerCase(), realpathSync(join(runtime, 'node.exe')).toLowerCase(),
    'Unexpected Node owner executable');
  return owner.pid;
}

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    if (error?.code === 'ESRCH') {
      return false;
    }
    throw error;
  }
}

function stopWindows(pid) {
  if (!alive(pid)) {
    return;
  }
  try {
    run(join(process.env.SystemRoot, 'System32', 'taskkill.exe'), ['/pid', String(pid), '/t', '/f'],
      { timeout: SHUTDOWN_TIMEOUT_MS, windowsHide: true });
  } catch (error) {
    if (alive(pid)) {
      throw error;
    }
  }
}

async function runBin(path, args, env, cwd, interact, timeoutMs = COMMAND_TIMEOUT_MS) {
  const invocation = binCommand(path, args);
  const ownerFile = WINDOWS && env.NPM_SMOKE_DIR ? join(env.NPM_SMOKE_DIR, `owner-${randomUUID()}.json`) : null;
  const ownerEnv = ownerFile ? { ...env, NPM_SMOKE_PID_FILE: ownerFile, NPM_SMOKE_NONCE: randomUUID() } : env;
  const child = spawn(invocation.command, invocation.args, {
    cwd, env: ownerEnv, stdio: ['pipe', 'pipe', 'pipe'], detached: !WINDOWS, windowsHide: true,
    windowsVerbatimArguments: WINDOWS,
  });
  let stdout = '';
  let stderr = '';
  let exited = false;
  let timer;
  const completed = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', () => { exited = true; });
    child.once('close', (code, signal) => resolve({ code, signal }));
  });
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Runtime deadline: ${basename(path)}`)), timeoutMs);
    child.stdout.on('data', chunk => {
      stdout += chunk;
      if (Buffer.byteLength(stdout) > MAX_OUTPUT_BYTES) {
        reject(new Error('Runtime output limit exceeded'));
      }
    });
    child.stderr.on('data', chunk => {
      stderr += chunk;
      if (Buffer.byteLength(stderr) > MAX_OUTPUT_BYTES) {
        reject(new Error('Runtime error output limit exceeded'));
      }
    });
  });
  try {
    const execution = (async () => {
      if (interact) {
        await interact(child);
      }
      child.stdin.end();
      const result = await completed;
      assert.equal(result.signal, null, 'Runtime terminated by signal');
      assert.equal(result.code, 0, stderr || 'Runtime failed');
    })();
    await Promise.race([execution, deadline]);
    if (ownerFile) {
      assert.ok(existsSync(ownerFile), 'Windows shim did not launch its Node executable');
      if (alive(readOwner(ownerFile, ownerEnv.NPM_SMOKE_NONCE, env.NPM_SMOKE_DIR))) {
        throw new Error('Windows shim left a Node process running');
      }
    }
    return stdout;
  } finally {
    clearTimeout(timer);
    child.stdin.end();
    const needsShutdown = Boolean(child.pid && !exited);
    if (needsShutdown) {
      if (WINDOWS) {
        stopWindows(child.pid);
      } else {
        process.kill(-child.pid, 'SIGKILL');
      }
    }
    if (ownerFile && existsSync(ownerFile)) {
      stopWindows(readOwner(ownerFile, ownerEnv.NPM_SMOKE_NONCE, env.NPM_SMOKE_DIR));
      rmSync(ownerFile, { force: true });
    }
    if (needsShutdown) {
      let shutdown;
      try {
        await Promise.race([completed, new Promise((_, reject) => {
          shutdown = setTimeout(() => reject(new Error('Runtime cleanup timed out')), SHUTDOWN_TIMEOUT_MS);
        })]);
      } finally {
        clearTimeout(shutdown);
      }
    }
  }
}

async function checkMcp(child, version) {
  const lines = createInterface({ input: child.stdout });
  const reader = lines[Symbol.asyncIterator]();
  const request = (id, method, params) => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  async function response(id) {
    const line = await reader.next();
    assert.equal(line.done, false, 'MCP exited before responding');
    const message = JSON.parse(line.value);
    assert.equal(message.jsonrpc, '2.0');
    assert.equal(message.id, id);
    assert.equal(message.error, undefined, 'MCP returned an error');
    return message.result;
  }
  try {
    request(1, 'initialize', { protocolVersion: PROTOCOL_VERSION, capabilities: {}, clientInfo: { name: 'npm-package-check', version: '1.0.0' } });
    const initialized = await response(1);
    assert.equal(initialized.protocolVersion, PROTOCOL_VERSION);
    assert.equal(initialized.serverInfo.name, 'crumbless');
    assert.equal(initialized.serverInfo.version, version);
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
    request(2, 'tools/list', {});
    const catalog = await response(2);
    assert.equal(catalog.tools.length, EXPECTED_TOOL_COUNT);
    const names = new Set(catalog.tools.map(tool => tool.name));
    assert.equal(names.size, EXPECTED_TOOL_COUNT);
    for (const name of ['whoami', 'list_brands', 'get_dashboard']) {
      assert.ok(names.has(name), `Missing MCP tool: ${name}`);
    }
  } finally {
    lines.close();
  }
}

async function testPackage(archive, recordPath) {
  const record = JSON.parse(readFileSync(recordPath, 'utf8'));
  assert.equal(record.schema, 1);
  assert.equal(basename(archive), record.filename);
  const artifact = inspectPackage(archive, record.version);
  assert.equal(artifact.sha256, record.sha256, 'Tarball SHA-256 changed');
  assert.equal(artifact.integrity, record.integrity, 'Tarball integrity changed');
  const root = temporaryDirectory();
  let result;
  try {
    const prefix = join(root, 'prefix');
    const env = npmEnvironment(root);
    await runBin(process.execPath, [npmCliPath(), 'install', '--global', '--prefix', prefix, '--ignore-scripts', '--no-audit', '--no-fund', archive], env, root, undefined, INSTALL_TIMEOUT_MS);
    const installed = join(prefix, WINDOWS ? 'node_modules' : 'lib/node_modules', 'crumbless-cli');
    assert.deepEqual(readdirSync(installed).sort(), FILES);
    for (const name of FILES) {
      assert.ok(lstatSync(join(installed, name)).isFile(), `Installed file is not regular: ${name}`);
    }
    validateManifest(JSON.parse(readFileSync(join(installed, 'package.json'), 'utf8')), record.version);
    const runtime = runtimeEnvironment(root, prefix);
    const bins = WINDOWS ? prefix : join(prefix, 'bin');
    const cli = join(bins, WINDOWS ? 'crumbless.cmd' : 'crumbless');
    const mcp = join(bins, WINDOWS ? 'crumbless-mcp.cmd' : 'crumbless-mcp');
    assert.equal((await runBin(cli, ['--version'], runtime, root)).trim(), record.version);
    assert.match(await runBin(cli, ['--help'], runtime, root), /Usage: crumbless/);
    assert.match(await runBin(cli, ['update'], runtime, root), /npm install -g crumbless-cli@latest/);
    await runBin(mcp, [], runtime, root, child => checkMcp(child, record.version));
    assert.equal(inspectPackage(archive, record.version).integrity, record.integrity);
    result = { state: 'npm-runtime-verified', ...artifact, source: record.source,
      node: process.version, platform: process.platform, tools: EXPECTED_TOOL_COUNT, authenticatedToolsCalled: false,
      runtimePath: 'Node and installed npm bins only', profileAccess: 'denied by Node permissions', lifecycleScripts: false };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
  console.log(JSON.stringify(result));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [mode, first, second, source] = process.argv.slice(2);
  assert.ok(first && second, 'Usage: test-npm.mjs pack <dist> <output> <source> | test <tarball> <record>');
  if (mode === 'pack') {
    await packPackage(resolve(first), resolve(second), source);
  } else if (mode === 'test') {
    await testPackage(resolve(first), resolve(second));
  } else {
    throw new Error('Expected pack or test mode');
  }
}
