// Serve the packaged game on loopback. This launcher only needs built-in Node modules.
import { createServer } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { extname } from 'node:path';
import { spawn } from 'node:child_process';

const base = new URL('../dist/', import.meta.url);
const url = 'http://127.0.0.1:4175/';
const types = {
  '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml',
  '.css': 'text/css', '.js': 'text/javascript', '.woff': 'font/woff', '.woff2': 'font/woff2',
};
const files = new Map();
for (const name of ['index.html', 'favicon.svg', ...readdirSync(new URL('assets/', base)).map(n => 'assets/' + n)]) {
  const type = types[extname(name)];
  if (type) files.set('/' + name, { type, data: readFileSync(new URL(name, base)) });
}
files.set('/', files.get('/index.html'));

function openGame() {
  console.log('游戏地址', url);
  if (process.platform === 'win32' && process.env.DINGLING_NO_OPEN !== '1') {
    spawn('explorer.exe', [url], { windowsHide: true }).on('error', () => console.log('请手动打开上面的地址。'));
  }
}
const server = createServer((req, res) => {
  const file = files.get(req.url.split('?')[0]);
  if (!file || !['GET', 'HEAD'].includes(req.method)) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': file.type, 'Cache-Control': 'no-store' });
  res.end(file.data);
});
server.on('error', async error => {
  if (error.code === 'EADDRINUSE') {
    const existing = await fetch(url, { signal: AbortSignal.timeout(2000), redirect: 'error' })
      .then(r => r.text()).catch(() => '');
    if (existing === files.get('/').data.toString()) return openGame();
  }
  console.error('无法启动，请检查本机 4175 端口，或关闭旧版启动窗口再试。', error.message);
  process.exitCode = 1;
});
server.listen(4175, '127.0.0.1', () => {
  console.log('叮铃小店已启动。游戏期间请保留此窗口，关闭窗口即可停服。');
  openGame();
});
