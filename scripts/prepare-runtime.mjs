import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import {
  chmod,
  copyFile,
  mkdir,
  readFile,
  rename,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const NODE_VERSION = 'v24.19.0';
const HARNESS_VERSION = '0.1.0-rc.8';
const PNPM_VERSION = '11.7.0';

// Harness rc.8 publishes shared runtime interfaces as peer dependencies. npm's
// peer solver expands this highly connected graph very slowly, so install the
// required peers explicitly and use the legacy solver for a deterministic tree.
const HARNESS_REQUIRED_PEERS = [
  '@deepseek-ai/dsh-anonymous-user-id',
  '@deepseek-ai/dsh-atomic-write',
  '@deepseek-ai/dsh-bash-local',
  '@deepseek-ai/dsh-code-runtime',
  '@deepseek-ai/dsh-compaction',
  '@deepseek-ai/dsh-fs',
  '@deepseek-ai/dsh-invariants',
  '@deepseek-ai/dsh-output-retention',
  '@deepseek-ai/dsh-sandbox',
  '@deepseek-ai/dsh-scope',
  '@deepseek-ai/dsh-session-telemetry',
  '@deepseek-ai/dsh-session-title-llm',
  '@deepseek-ai/dsh-shell',
  '@deepseek-ai/dsh-spill',
  '@deepseek-ai/dsh-subagent-in-process-driver',
  '@deepseek-ai/dsh-timeout',
  '@deepseek-ai/dsh-workflow',
];

const scriptRoot = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.dirname(scriptRoot);
const cacheRoot = path.join(projectRoot, '.cache');
const vendorRoot = path.join(projectRoot, 'vendor');
const runtimeRoot = path.join(vendorRoot, 'runtime');
const harnessRoot = path.join(vendorRoot, 'harness');
const licensesRoot = path.join(projectRoot, 'resources', 'licenses');

const platformNames = { win32: 'win', darwin: 'darwin' };
const architectureNames = { x64: 'x64', arm64: 'arm64' };
const platformName = platformNames[process.platform];
const architectureName = architectureNames[process.arch];

if (!platformName || !architectureName) {
  throw new Error(`Unsupported runtime target: ${process.platform}-${process.arch}`);
}

const archiveExtension = process.platform === 'win32' ? 'zip' : 'tar.gz';
const archiveName = `node-${NODE_VERSION}-${platformName}-${architectureName}.${archiveExtension}`;
const archivePath = path.join(cacheRoot, archiveName);
const checksumPath = path.join(cacheRoot, `SHASUMS256-${NODE_VERSION}.txt`);
const expandedRoot = path.join(cacheRoot, `node-${NODE_VERSION}-${platformName}-${architectureName}`);
const expandedNode = path.join(expandedRoot, process.platform === 'win32' ? 'node.exe' : 'bin/node');
const npmCli = path.join(
  expandedRoot,
  process.platform === 'win32' ? 'node_modules' : 'lib/node_modules',
  'npm',
  'bin',
  'npm-cli.js',
);

async function exists(file) {
  try {
    await stat(file);
    return true;
  } catch {
    return false;
  }
}

async function download(url, destination) {
  const partial = `${destination}.part-${process.pid}`;
  await rm(partial, { force: true });

  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(url, { redirect: 'follow' });
      if (!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText}`);
      await writeFile(partial, Buffer.from(await response.arrayBuffer()));
      await rm(destination, { force: true });
      await rename(partial, destination);
      return;
    } catch (error) {
      lastError = error;
      await rm(partial, { force: true });
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
    }
  }
  throw new Error(`Download failed: ${url}`, { cause: lastError });
}

function hashFile(file) {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    const stream = createReadStream(file);
    stream.on('error', reject);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex').toUpperCase()));
  });
}

function run(executable, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, {
      cwd: options.cwd || projectRoot,
      env: options.env || process.env,
      stdio: 'inherit',
      windowsHide: process.platform === 'win32',
    });
    child.on('error', reject);
    child.on('exit', (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`${executable} exited with code ${code ?? 'null'} and signal ${signal ?? 'none'}`));
    });
  });
}

async function installWithPrivateNode(cwd, args) {
  const binaryDirectory = path.dirname(expandedNode);
  const pathKey = Object.keys(process.env).find((key) => key.toLowerCase() === 'path') || 'PATH';
  const environment = { ...process.env };
  environment[pathKey] = [binaryDirectory, process.env[pathKey] || ''].join(path.delimiter);
  await run(expandedNode, [npmCli, ...args], { cwd, env: environment });
}

await mkdir(cacheRoot, { recursive: true });
await mkdir(runtimeRoot, { recursive: true });
await mkdir(harnessRoot, { recursive: true });
await mkdir(licensesRoot, { recursive: true });

if (!(await exists(checksumPath))) {
  console.log(`Downloading Node.js ${NODE_VERSION} checksums...`);
  await download(`https://nodejs.org/dist/${NODE_VERSION}/SHASUMS256.txt`, checksumPath);
}

const checksumText = await readFile(checksumPath, 'utf8');
const checksumLine = checksumText
  .split(/\r?\n/)
  .find((line) => line.trimEnd().endsWith(archiveName));
if (!checksumLine) throw new Error(`Checksum not found for ${archiveName}`);
const expectedHash = checksumLine.trim().split(/\s+/)[0].toUpperCase();

if (!(await exists(archivePath)) || (await hashFile(archivePath)) !== expectedHash) {
  console.log(`Downloading Node.js ${NODE_VERSION} for ${platformName}-${architectureName}...`);
  await download(`https://nodejs.org/dist/${NODE_VERSION}/${archiveName}`, archivePath);
}

const actualHash = await hashFile(archivePath);
if (actualHash !== expectedHash) {
  throw new Error(`Node.js checksum mismatch. Expected ${expectedHash}, got ${actualHash}`);
}

if (!(await exists(expandedNode))) {
  console.log('Extracting Node.js...');
  await run('tar', ['-xf', archivePath, '-C', cacheRoot]);
}
if (!(await exists(expandedNode)) || !(await exists(npmCli))) {
  throw new Error(`Extracted Node.js runtime is incomplete: ${expandedRoot}`);
}

const runtimeNode = path.join(runtimeRoot, process.platform === 'win32' ? 'node.exe' : 'node');
await copyFile(expandedNode, runtimeNode);
if (process.platform !== 'win32') await chmod(runtimeNode, 0o755);
await copyFile(path.join(expandedRoot, 'LICENSE'), path.join(runtimeRoot, 'LICENSE-node.txt'));

const pnpmRoot = path.join(runtimeRoot, 'pnpm-package');
await mkdir(pnpmRoot, { recursive: true });
await writeFile(
  path.join(pnpmRoot, 'package.json'),
  `${JSON.stringify({ private: true, dependencies: { pnpm: PNPM_VERSION } }, null, 2)}\n`,
);
console.log(`Installing private pnpm ${PNPM_VERSION}...`);
const pnpmInstallCommand = (await exists(path.join(pnpmRoot, 'package-lock.json'))) ? 'ci' : 'install';
await installWithPrivateNode(pnpmRoot, [pnpmInstallCommand, '--omit=dev', '--no-audit', '--no-fund']);

if (process.platform === 'win32') {
  await writeFile(
    path.join(runtimeRoot, 'pnpm.cmd'),
    '@echo off\r\n"%~dp0node.exe" "%~dp0pnpm-package\\node_modules\\pnpm\\bin\\pnpm.cjs" %*\r\n',
    'ascii',
  );
} else {
  const launcherPath = path.join(runtimeRoot, 'pnpm');
  await writeFile(
    launcherPath,
    '#!/bin/sh\nSCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"\nexec "$SCRIPT_DIR/node" "$SCRIPT_DIR/pnpm-package/node_modules/pnpm/bin/pnpm.cjs" "$@"\n',
    'utf8',
  );
  await chmod(launcherPath, 0o755);
}

const allowScripts = {
  [`@deepseek-ai/dsh-subprocess-local@${HARNESS_VERSION}`]: true,
  '@google/genai@1.52.0': true,
  'koffi@3.1.6': true,
  'node-pty@1.2.0-beta.15': true,
  'protobufjs@7.6.5': true,
};
const harnessDependencies = Object.fromEntries([
  ['@deepseek-ai/dsh', HARNESS_VERSION],
  ['@deepseek-ai/cordis-plugin-group', '1.0.1'],
  ...HARNESS_REQUIRED_PEERS.map((packageName) => [packageName, HARNESS_VERSION]),
  ['react', '18.3.1'],
  ['react-dom', '18.3.1'],
]);
await writeFile(
  path.join(harnessRoot, 'package.json'),
  `${JSON.stringify({
    private: true,
    dependencies: harnessDependencies,
    allowScripts,
  }, null, 2)}\n`,
);
console.log(`Installing DeepSeek Harness ${HARNESS_VERSION} for ${platformName}-${architectureName}...`);
const harnessInstallCommand = (await exists(path.join(harnessRoot, 'package-lock.json'))) ? 'ci' : 'install';
await installWithPrivateNode(harnessRoot, [
  harnessInstallCommand,
  '--omit=dev',
  '--no-audit',
  '--no-fund',
  '--legacy-peer-deps',
]);
await installWithPrivateNode(harnessRoot, ['rebuild', '--foreground-scripts']);

console.log('Downloading upstream license notices...');
await download(
  'https://raw.githubusercontent.com/deepseek-ai/deepseek-harness/master/LICENSE',
  path.join(licensesRoot, 'DeepSeek-Harness-MIT.txt'),
);
await download(
  'https://raw.githubusercontent.com/deepseek-ai/deepseek-harness/master/THIRD_PARTY_NOTICES.md',
  path.join(licensesRoot, 'THIRD_PARTY_NOTICES.md'),
);

console.log(`Runtime preparation complete for ${platformName}-${architectureName}.`);
