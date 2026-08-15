import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const projectRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const distRoot = path.join(projectRoot, 'dist');

function findPackagedExecutable() {
  if (process.platform === 'win32') {
    return path.join(distRoot, 'win-unpacked', 'HarnessDesktop.exe');
  }

  if (process.platform === 'darwin') {
    const outputDirectory = readdirSync(distRoot, { withFileTypes: true })
      .find((entry) => entry.isDirectory() && entry.name.startsWith('mac'));
    if (!outputDirectory) return undefined;
    return path.join(
      distRoot,
      outputDirectory.name,
      'Harness Desktop.app',
      'Contents',
      'MacOS',
      'Harness Desktop',
    );
  }

  return undefined;
}

const executable = findPackagedExecutable();
if (!executable || !existsSync(executable)) {
  throw new Error(`Packaged executable not found for ${process.platform}: ${executable || 'unknown path'}`);
}

const child = spawn(executable, ['--smoke-test'], {
  cwd: projectRoot,
  env: process.env,
  stdio: 'inherit',
  windowsHide: process.platform === 'win32',
});

const timeout = setTimeout(() => {
  child.kill('SIGTERM');
  console.error('Packaged smoke test timed out after 120 seconds.');
}, 120_000);

child.on('error', (error) => {
  clearTimeout(timeout);
  throw error;
});

child.on('exit', (code, signal) => {
  clearTimeout(timeout);
  if (code !== 0) {
    console.error(`Packaged smoke test failed: code=${code}, signal=${signal || 'none'}`);
    process.exitCode = code || 1;
    return;
  }
  console.log('Packaged smoke test passed.');
});
