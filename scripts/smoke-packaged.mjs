import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const projectRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const distRoot = path.join(projectRoot, 'dist');

function findPackagedApplication() {
  if (process.platform === 'win32') {
    const applicationRoot = path.join(distRoot, 'win-unpacked');
    return {
      executable: path.join(applicationRoot, 'HarnessDesktop.exe'),
      resources: path.join(applicationRoot, 'resources'),
    };
  }

  if (process.platform === 'darwin') {
    const outputDirectory = readdirSync(distRoot, { withFileTypes: true })
      .find((entry) => entry.isDirectory() && entry.name.startsWith('mac'));
    if (!outputDirectory) return undefined;
    const contentsRoot = path.join(
      distRoot,
      outputDirectory.name,
      'Harness Desktop.app',
      'Contents',
    );
    return {
      executable: path.join(contentsRoot, 'MacOS', 'Harness Desktop'),
      resources: path.join(contentsRoot, 'Resources'),
    };
  }

  return undefined;
}

const application = findPackagedApplication();
if (!application || !existsSync(application.executable)) {
  throw new Error(
    `Packaged executable not found for ${process.platform}: ${application?.executable || 'unknown path'}`,
  );
}

const harnessRoot = path.join(application.resources, 'harness');
const bundleManifest = JSON.parse(readFileSync(path.join(harnessRoot, 'package.json'), 'utf8'));
const expectedHarnessVersion = bundleManifest.dependencies?.['@deepseek-ai/dsh'];
const installedHarness = JSON.parse(
  readFileSync(path.join(harnessRoot, 'node_modules', '@deepseek-ai', 'dsh', 'package.json'), 'utf8'),
);
if (!expectedHarnessVersion || installedHarness.version !== expectedHarnessVersion) {
  throw new Error(
    `Bundled Harness version mismatch: expected ${expectedHarnessVersion || 'unknown'}, got ${installedHarness.version}`,
  );
}

const deepSeekAdapter = readFileSync(
  path.join(harnessRoot, 'node_modules', '@deepseek-ai', 'dsh-llm-deepseek', 'lib', 'index.js'),
  'utf8',
);
if (
  !deepSeekAdapter.includes('deepseek-v4-flash-vision-exp')
  || !/inputModalities:\s*\["text",\s*"image"\]/u.test(deepSeekAdapter)
  || !deepSeekAdapter.includes('/files')
) {
  throw new Error('Bundled DeepSeek adapter is missing Vision model or Files API support.');
}
console.log(`Bundled Harness ${installedHarness.version} Vision support verified.`);

const child = spawn(application.executable, ['--smoke-test'], {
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
