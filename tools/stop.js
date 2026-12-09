'use strict';
const fs = require('fs');
const path = require('path');
const cp = require('child_process');
const L = require('./lib');
const { log, ROOT } = L;

const pidFile = path.join(ROOT, 'runtime', 'server.pid');
if (!fs.existsSync(pidFile)) {
  log.warn('未找到运行中的服务记录（可能已停止）。');
  process.exit(0);
}
const pid = Number(fs.readFileSync(pidFile, 'utf8').trim());
try {
  if (process.platform === 'win32') cp.execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' });
  else process.kill(pid, 'SIGTERM');
  log.ok('应用服务已停止。');
} catch (e) {
  log.warn('服务进程可能已结束。');
}
try { fs.unlinkSync(pidFile); } catch (_) {}
log.info('数据库（Docker 容器或本机 PostgreSQL）保留运行，数据不丢失；下次双击「启动工作台」即可继续。');
