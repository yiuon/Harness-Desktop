const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const projectRoot = path.join(__dirname, '..');
const source = path.join(projectRoot, 'resources', 'icon.svg');
const output = path.join(projectRoot, 'resources', 'icon-source.png');

app.commandLine.appendSwitch('force-device-scale-factor', '1');

app.whenReady().then(async () => {
  const window = new BrowserWindow({
    width: 1024,
    height: 1024,
    useContentSize: true,
    frame: false,
    show: false,
    transparent: true,
    backgroundColor: '#00000000',
    webPreferences: {
      offscreen: true,
    },
  });

  const rendered = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Icon render timed out')), 15_000);
    window.webContents.on('paint', (_event, _dirtyRect, image) => {
      const size = image.getSize();
      if (size.width !== 1024 || size.height !== 1024) return;
      clearTimeout(timeout);
      fs.writeFileSync(output, image.toPNG());
      resolve();
    });
  });

  await window.loadFile(source);
  window.webContents.invalidate();
  await rendered;
  window.destroy();
  app.quit();
}).catch((error) => {
  console.error(error);
  app.exit(1);
});
