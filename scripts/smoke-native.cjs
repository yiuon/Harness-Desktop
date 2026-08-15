const path = require('node:path');

const projectRoot = path.join(__dirname, '..');
const modulesRoot = path.join(projectRoot, 'vendor', 'harness', 'node_modules');
const pty = require(path.join(modulesRoot, 'node-pty'));
const koffi = require(path.join(modulesRoot, 'koffi'));

if (!koffi || typeof koffi.load !== 'function') {
  throw new Error('koffi native module did not load correctly');
}

const terminal = pty.spawn('cmd.exe', ['/d', '/q'], {
  cols: 80,
  rows: 24,
  cwd: projectRoot,
  env: process.env,
});

let output = '';
const timer = setTimeout(() => {
  terminal.kill();
  process.stderr.write('node-pty smoke test timed out\n');
  process.exit(1);
}, 10_000);

terminal.onData((data) => {
  output += data;
});

terminal.onExit(({ exitCode }) => {
  clearTimeout(timer);
  if (exitCode !== 0 || !output.includes('PTY_OK')) {
    throw new Error(`node-pty smoke test failed: exit=${exitCode}, output=${JSON.stringify(output)}`);
  }
  process.stdout.write(`NATIVE_OK koffi=${koffi.version ?? 'loaded'} pty=${output.trim()}\n`);
  process.exit(0);
});

terminal.write('echo PTY_OK\r');
terminal.write('exit\r');
