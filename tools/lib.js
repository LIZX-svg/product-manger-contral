'use strict';
const fs = require('fs');
const path = require('path');
const cp = require('child_process');
const os = require('os');

const ROOT = path.resolve(__dirname, '..');
const PG_CONTAINER = 'fmcg-pg';
const PG_VOLUME = 'fmcg-pgdata';
const PG_IMAGE = 'postgres:14';
const DB_NAME = 'fmcg_run';
const DB_USER = 'fmcg';
const DB_PASS = 'fmcg_local';

const log = {
  info: (m) => console.log(`\x1b[36m[信息]\x1b[0m ${m}`),
  ok: (m) => console.log(`\x1b[32m[成功]\x1b[0m ${m}`),
  warn: (m) => console.log(`\x1b[33m[注意]\x1b[0m ${m}`),
  err: (m) => console.error(`\x1b[31m[错误]\x1b[0m ${m}`),
  step: (m) => console.log(`\n\x1b[35m==== ${m} ====\x1b[0m`),
};

function run(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    cp.execFile(cmd, args, { cwd: ROOT, windowsHide: true, ...opts }, (error, stdout, stderr) => {
      resolve({ code: error ? (error.code || 1) : 0, stdout: String(stdout || ''), stderr: String(stderr || '') });
    });
  });
}

function runShell(command, opts = {}) {
  return new Promise((resolve) => {
    cp.exec(command, { cwd: ROOT, windowsHide: true, ...opts }, (error, stdout, stderr) => {
      resolve({ code: error ? (error.code || 1) : 0, stdout: String(stdout || ''), stderr: String(stderr || '') });
    });
  });
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

// ---- minimal .env handling (works before npm install) ----
function parseEnv(text) {
  const out = {};
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf('=');
    if (i < 0) continue;
    out[t.slice(0, i).trim()] = t.slice(i + 1).trim();
  }
  return out;
}

function ensureEnvFile() {
  const envPath = path.join(ROOT, '.env');
  const examplePath = path.join(ROOT, '.env.example');
  if (!fs.existsSync(envPath)) {
    let text = fs.readFileSync(examplePath, 'utf8');
    const secret = require('crypto').randomBytes(24).toString('hex');
    text = text.replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${secret}`);
    fs.writeFileSync(envPath, text, 'utf8');
    log.ok('已根据模板创建 .env 并生成随机 JWT 密钥');
  }
  return parseEnv(fs.readFileSync(envPath, 'utf8'));
}

// ---- locate psql ----
async function findPsql() {
  const which = process.platform === 'win32' ? 'where' : 'which';
  const bin = process.platform === 'win32' ? 'psql.exe' : 'psql';
  const r = await run(which, [bin]);
  if (r.code === 0 && r.stdout.trim()) return r.stdout.split(/\r?\n/)[0].trim();
  if (process.platform === 'win32') {
    const base = 'C:\\Program Files\\PostgreSQL';
    if (fs.existsSync(base)) {
      for (const ver of fs.readdirSync(base).sort().reverse()) {
        const candidate = path.join(base, ver, 'bin', 'psql.exe');
        if (fs.existsSync(candidate)) return candidate;
      }
    }
  }
  return null;
}

async function dockerAvailable() {
  const r = await run('docker', ['info', '--format', '{{.ServerVersion}}']);
  return r.code === 0 && r.stdout.trim().length > 0;
}

// ---- run SQL via psql (native) ----
function psql(psqlBin, args, sqlText, extraEnv = {}) {
  return new Promise((resolve) => {
    const child = cp.execFile(psqlBin, args, {
      cwd: ROOT, windowsHide: true, env: { ...process.env, ...extraEnv },
    }, (error, stdout, stderr) => {
      resolve({ code: error ? (error.code || 1) : 0, stdout: String(stdout || ''), stderr: String(stderr || '') });
    });
    if (sqlText != null) child.stdin.write(sqlText);
    child.stdin.end();
  });
}

// ---- run SQL inside docker container ----
async function dockerPsql(args, sqlText) {
  const fullArgs = ['exec'];
  if (sqlText != null) fullArgs.push('-i');
  fullArgs.push(PG_CONTAINER, 'psql', ...args);
  return new Promise((resolve) => {
    const child = cp.execFile('docker', fullArgs, { cwd: ROOT, windowsHide: true }, (error, stdout, stderr) => {
      resolve({ code: error ? (error.code || 1) : 0, stdout: String(stdout || ''), stderr: String(stderr || '') });
    });
    if (sqlText != null) child.stdin.write(sqlText);
    child.stdin.end();
  });
}

function readFileRel(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

// parse a postgresql:// connection URL into discrete parts
function parseConnection(url) {
  const fallback = { host: '127.0.0.1', port: 5432, user: DB_USER, password: DB_PASS, database: DB_NAME };
  try {
    const u = new URL(url);
    return {
      host: u.hostname || fallback.host,
      port: u.port ? Number(u.port) : fallback.port,
      user: decodeURIComponent(u.username) || fallback.user,
      password: decodeURIComponent(u.password) || fallback.password,
      database: decodeURIComponent(u.pathname.replace(/^\//, '')) || fallback.database,
    };
  } catch (_) {
    return fallback;
  }
}

async function waitFor(check, label, tries = 30, gapMs = 1000) {
  for (let i = 0; i < tries; i++) {
    if (await check()) return true;
    if (i === 0) log.info(`等待${label}...`);
    await sleep(gapMs);
  }
  return false;
}

module.exports = {
  ROOT, PG_CONTAINER, PG_VOLUME, PG_IMAGE, DB_NAME, DB_USER, DB_PASS,
  log, run, runShell, sleep, ensureEnvFile, findPsql, dockerAvailable,
  psql, dockerPsql, readFileRel, waitFor, parseConnection,
};
