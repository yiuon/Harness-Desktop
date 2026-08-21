const { app, BrowserWindow, dialog, shell } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

let mainWindow;
let harnessProcess;
let isQuitting = false;
let localOrigin;
const isSmokeTest = process.argv.includes('--smoke-test');

function resourcePath(...parts) {
  const root = app.isPackaged
    ? process.resourcesPath
    : path.join(__dirname, '..', 'vendor');
  return path.join(root, ...parts);
}

function getRuntimePaths() {
  return {
    node: resourcePath('runtime', process.platform === 'win32' ? 'node.exe' : 'node'),
    dsh: resourcePath('harness', 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js'),
  };
}

function configureLegacyUserDataPath() {
  const currentPath = app.getPath('userData');
  const legacyPath = path.join(app.getPath('appData'), 'harness-desktop-test');
  if (!fs.existsSync(currentPath) && fs.existsSync(legacyPath)) {
    app.setPath('userData', legacyPath);
  }
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen({ host: '127.0.0.1', port: 0 }, () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      server.close((error) => (error ? reject(error) : resolve(port)));
    });
  });
}

function waitForServer(url, child, timeoutMs = 90_000) {
  const startedAt = Date.now();

  return new Promise((resolve, reject) => {
    const attempt = () => {
      if (!child || child.exitCode !== null) {
        reject(new Error('Harness 后端在网页就绪前已经退出。'));
        return;
      }

      const request = http.get(url, { timeout: 2_000 }, (response) => {
        response.resume();
        if (response.statusCode && response.statusCode < 500) {
          resolve();
          return;
        }
        retry();
      });

      request.on('timeout', () => request.destroy());
      request.on('error', retry);
    };

    const retry = () => {
      if (Date.now() - startedAt >= timeoutMs) {
        reject(new Error('等待 Harness 本地服务启动超时。'));
        return;
      }
      setTimeout(attempt, 500);
    };

    attempt();
  });
}

function createWindow() {
  const loadingUrl = pathToFileURL(path.join(__dirname, 'loading.html')).href;
  const windowIcon = path.join(__dirname, '..', 'resources', 'icon.png');
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 980,
    minHeight: 680,
    show: false,
    backgroundColor: '#0f1115',
    icon: windowIcon,
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });

  if (!isSmokeTest) {
    mainWindow.once('ready-to-show', () => mainWindow?.show());
  }
  mainWindow.loadURL(loadingUrl);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url !== loadingUrl && (!localOrigin || new URL(url).origin !== localOrigin)) {
      event.preventDefault();
      if (url.startsWith('https://') || url.startsWith('http://')) {
        shell.openExternal(url);
      }
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = undefined;
  });
}

async function startHarness() {
  const runtime = getRuntimePaths();
  for (const [label, file] of Object.entries(runtime)) {
    if (!fs.existsSync(file)) {
      throw new Error(`缺少 ${label} 文件：${file}`);
    }
  }

  const port = await getFreePort();
  localOrigin = `http://127.0.0.1:${port}`;
  const harnessHome = path.join(app.getPath('userData'), 'harness-home');
  fs.mkdirSync(harnessHome, { recursive: true });

  const platformPathEntries = process.platform === 'win32'
    ? [path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Git', 'cmd')]
    : ['/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin'];
  const pathEntries = [path.dirname(runtime.node), ...platformPathEntries, process.env.PATH || ''];
  const childEnv = { ...process.env, DSH_HOME: harnessHome };
  const pathKey = Object.keys(childEnv).find((key) => key.toLowerCase() === 'path') || 'Path';
  childEnv[pathKey] = pathEntries.join(path.delimiter);

  harnessProcess = spawn(
    runtime.node,
    [runtime.dsh, 'web', '--host', '127.0.0.1', '--port', String(port), '--no-open'],
    {
      cwd: app.getPath('documents'),
      windowsHide: process.platform === 'win32',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: childEnv,
    },
  );

  const logPath = path.join(app.getPath('userData'), 'harness-backend.log');
  const logStream = fs.createWriteStream(logPath, { flags: 'a' });
  logStream.write(`\n[${new Date().toISOString()}] Starting ${localOrigin}\n`);
  harnessProcess.stdout.pipe(logStream, { end: false });
  harnessProcess.stderr.pipe(logStream, { end: false });
  harnessProcess.once('exit', (code, signal) => {
    logStream.write(`\n[${new Date().toISOString()}] Exited code=${code} signal=${signal}\n`);
    logStream.end();
    harnessProcess = undefined;
    if (!isQuitting && mainWindow) {
      dialog.showErrorBox(
        'Harness 后端已停止',
        `后端进程意外退出（代码：${code ?? '未知'}）。\n日志：${logPath}`,
      );
    }
  });

  await waitForServer(localOrigin, harnessProcess);
  await mainWindow.loadURL(localOrigin);
  if (isSmokeTest) {
    app.quit();
  }
}

function stopHarness() {
  if (!harnessProcess || harnessProcess.exitCode !== null) return;
  harnessProcess.kill();
  harnessProcess = undefined;
}

configureLegacyUserDataPath();

const hasLock = app.requestSingleInstanceLock();
if (!hasLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    createWindow();
    try {
      await startHarness();
    } catch (error) {
      const message = error instanceof Error ? error.stack || error.message : String(error);
      if (!isSmokeTest) {
        dialog.showErrorBox('Harness Desktop 启动失败', message);
      }
      process.exitCode = 1;
      app.quit();
    }
  });

  app.on('before-quit', () => {
    isQuitting = true;
    stopHarness();
  });

  app.on('window-all-closed', () => app.quit());
}
