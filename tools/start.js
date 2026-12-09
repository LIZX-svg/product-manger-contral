'use strict';
const fs = require('fs');
const path = require('path');
const cp = require('child_process');
const L = require('./lib');
const { log, run, sleep, ensureEnvFile, ROOT } = L;
const { provision } = require('./db');

async function ensureDependencies() {
  const marker = path.join(ROOT, 'node_modules', 'express');
  if (fs.existsSync(marker)) { log.ok('运行依赖已就绪'); return; }
  log.step('首次运行需要安装运行依赖（仅一次，需要联网）');
  await new Promise((resolve) => {
    const child = cp.spawn(process.platform === 'win32' ? 'npm.cmd' : 'npm',
      ['install', '--omit=dev', '--no-audit', '--no-fund'],
      { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32' });
    child.on('close', (code) => {
      if (code !== 0) throw new Error('依赖安装失败，请检查网络后重试');
      resolve();
    });
  });
}

async function waitForHttp(port) {
  for (let i = 0; i < 60; i++) {
    const r = await run(process.platform === 'win32' ? 'curl.exe' : 'curl',
      ['-s', '-o', path.join(ROOT, 'runtime', 'probe.txt'), '-w', '%{http_code}', `http://127.0.0.1:${port}/api/concepts`]);
    const code = r.stdout.trim();
    if (code === '401' || code === '200') return true;
    await sleep(1000);
  }
  return false;
}

function openBrowser(url) {
  try {
    if (process.platform === 'win32') cp.exec(`cmd /c start "" "${url}"`);
    else if (process.platform === 'darwin') cp.exec(`open "${url}"`);
    else cp.exec(`xdg-open "${url}"`);
  } catch (_) { /* ignore */ }
}

(async () => {
  fs.mkdirSync(path.join(ROOT, 'runtime'), { recursive: true });
  log.step('快消新品产品经理工作台 启动中');
  const env = ensureEnvFile();
  const port = env.PORT || '3000';

  await provision(env);
  await ensureDependencies();

  log.step('启动应用服务');
  const server = cp.spawn(process.execPath, ['dist/server/server/main.js'], {
    cwd: ROOT, stdio: 'inherit', env: { ...process.env, ...env },
  });
  fs.writeFileSync(path.join(ROOT, 'runtime', 'server.pid'), String(server.pid));

  const up = await waitForHttp(port);
  const url = `http://127.0.0.1:${port}`;
  if (up) {
    log.ok(`服务已就绪，正在打开浏览器：${url}`);
    openBrowser(url);
  } else {
    log.warn('服务启动超时，可稍后手动访问 ' + url);
  }
  log.info('窗口保持开启即服务运行中；关闭窗口或按 Ctrl+C 可停止服务。');

  const shutdown = () => {
    if (!server.killed) {
      if (process.platform === 'win32') cp.exec(`taskkill /PID ${server.pid} /T /F`);
      else server.kill('SIGTERM');
    }
    try { fs.unlinkSync(path.join(ROOT, 'runtime', 'server.pid')); } catch (_) {}
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  server.on('close', shutdown);
})().catch((e) => {
  log.err(e.message);
  log.info('可参考「README_先读我.md」中的常见问题排查。');
  process.exit(1);
});
