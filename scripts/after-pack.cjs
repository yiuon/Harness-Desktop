const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

module.exports = async function embedWindowsIcon(context) {
  if (context.electronPlatformName !== 'win32') return;

  const projectRoot = path.join(__dirname, '..');
  const executableName =
    context.packager.platformSpecificBuildOptions.executableName ||
    context.packager.appInfo.productFilename;
  const executablePath = path.join(context.appOutDir, `${executableName}.exe`);
  const iconPath = path.join(projectRoot, 'resources', 'icon.ico');
  const rceditPath = path.join(
    projectRoot,
    'node_modules',
    'electron-winstaller',
    'vendor',
    'rcedit.exe',
  );

  for (const file of [executablePath, iconPath, rceditPath]) {
    if (!fs.existsSync(file)) {
      throw new Error(`Cannot embed Windows icon; missing file: ${file}`);
    }
  }

  const result = spawnSync(rceditPath, [executablePath, '--set-icon', iconPath], {
    encoding: 'utf8',
    windowsHide: true,
  });

  if (result.error || result.status !== 0) {
    throw result.error || new Error(result.stderr || result.stdout || 'rcedit failed');
  }
};
