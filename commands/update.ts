import { c } from '../lib/display.ts';
import { existsSync, writeFileSync, renameSync, chmodSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

function runningPath(): string {
  // Compiled Bun binary: execPath is the CLI itself.
  const exec = process.execPath.replace(/\\/g, '/');
  if (/(^|\/)crumbless(-|$)/.test(exec.split('/').pop() ?? '')) return exec;
  // Node/npm: argv[1] is the entry script under node_modules.
  if (process.argv[1]) return process.argv[1].replace(/\\/g, '/');
  return exec;
}

function detectInstallChannel(path: string): 'source' | 'homebrew' | 'npm' | 'binary' {
  const moduleUrl = import.meta.url;
  const modulePath = moduleUrl.startsWith('file:') ? fileURLToPath(moduleUrl).replace(/\\/g, '/') : '';

  // A global npm bin may be a symlink, including under a Homebrew Node prefix.
  if ([path, modulePath].some(location => location.includes('/node_modules/'))) {
    return 'npm';
  }
  if (path.includes('/Cellar/') || path.includes('/homebrew/')) {
    return 'homebrew';
  }
  if (modulePath && existsSync(join(dirname(modulePath), '..', '..', '.git'))) {
    return 'source';
  }
  return 'binary';
}

export async function cmdUpdate() {
  console.log(c.bold('\nAggiornamento Crumbless CLI…\n'));

  const selfPath = runningPath();
  const channel = detectInstallChannel(selfPath);

  if (channel === 'source') {
    console.log('  Installazione da sorgente rilevata');
    console.log(`\n  Per aggiornare:`);
    console.log(`  git pull && bun install\n`);
    return;
  }

  if (channel === 'homebrew') {
    console.log('  Installazione Homebrew rilevata');
    console.log(`\n  Per aggiornare:`);
    console.log(`  brew update && brew upgrade crumbless\n`);
    return;
  }

  if (channel === 'npm') {
    console.log('  Installazione npm rilevata');
    console.log(`\n  Per aggiornare:`);
    console.log(`  npm install -g crumbless-cli@latest\n`);
    return;
  }

  const platform = process.platform;
  const arch = process.arch;
  let platformName: string;

  if (platform === 'darwin') {
    platformName = arch === 'arm64' ? 'macos-arm64' : 'macos-x64';
  } else if (platform === 'linux') {
    platformName = arch === 'arm64' ? 'linux-arm64' : 'linux-x64';
  } else {
    console.error(`Piattaforma non supportata: ${platform}-${arch}`);
    process.exit(1);
  }

  console.log(`  Piattaforma: ${platformName}`);

  console.log('  Download in corso…');

  const url = `https://github.com/crumblessai/crumbless-cli/releases/latest/download/crumbless-${platformName}`;
  const binPath = selfPath;

  try {
    const res = await fetch(url);
    if (!res.ok) {
      if (res.status === 404) {
        console.error(`  ✗ Release non trovata per ${platformName}`);
        console.log(
          `  Scarica manualmente da: https://github.com/crumblessai/crumbless-cli/releases`,
        );
      } else {
        console.error(`  ✗ Errore download: ${res.status}`);
      }
      process.exit(1);
    }

    const tempPath = `${binPath}.tmp`;
    writeFileSync(tempPath, Buffer.from(await res.arrayBuffer()));
    chmodSync(tempPath, 0o755);
    renameSync(tempPath, binPath);

    console.log(`\n  ${c.green('✓')} Crumbless CLI aggiornato!`);
    console.log(`  Riavvia la CLI per usare la nuova versione.\n`);
  } catch (e) {
    console.error(`  ✗ Errore: ${String(e)}`);
    console.log(`\n  Aggiorna manualmente:`);
    console.log(
      `  curl -sSL https://raw.githubusercontent.com/crumblessai/crumbless-cli/main/scripts/install.sh | bash\n`,
    );
    process.exit(1);
  }
}
