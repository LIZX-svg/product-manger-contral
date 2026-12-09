'use strict';
const readline = require('readline');
const L = require('./lib');
const { log, run, findPsql, dockerAvailable, psql, dockerPsql, readFileRel, waitFor,
  parseConnection, PG_CONTAINER, PG_VOLUME, PG_IMAGE } = L;

// safe: returns true only when the table exists AND has rows; never errors on missing table
const INIT_SQL = "SELECT CASE WHEN to_regclass('public.opportunity_items') IS NULL THEN false ELSE (SELECT count(*) > 0 FROM opportunity_items) END";

function ask(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(question, (a) => { rl.close(); resolve(a.trim()); });
  });
}

async function importData(execSql, c) {
  log.info('首次初始化：写入表结构...');
  const schema = readFileRel('database/schema.sql');
  let r = await execSql(['-v', 'ON_ERROR_STOP=1', '-d', c.database], schema);
  if (r.code !== 0) throw new Error('schema 导入失败：' + r.stderr);
  log.info('导入真实业务数据（约需 10-30 秒）...');
  const data = readFileRel('database/data_dump.sql');
  r = await execSql(['-v', 'ON_ERROR_STOP=1', '--single-transaction', '-d', c.database], data);
  if (r.code !== 0) throw new Error('数据导入失败：' + r.stderr);
  log.info('执行 JSONB 归一化（兼容处理）...');
  const norm = readFileRel('database/normalize_jsonb.sql');
  await execSql(['-v', 'ON_ERROR_STOP=1', '-d', c.database], norm);
  log.ok('数据库初始化完成，真实数据已写入');
}

// ---------------- Docker path ----------------
async function provisionDocker(c) {
  log.step('使用 Docker 运行 PostgreSQL');
  let r = await run('docker', ['ps', '-a', '--filter', `name=^${PG_CONTAINER}$`, '--format', '{{.Names}}']);
  if (!r.stdout.trim()) {
    log.info(`未发现容器，正在创建 ${PG_IMAGE} 容器（首次会自动拉取镜像）...`);
    r = await run('docker', ['run', '-d', '--name', PG_CONTAINER,
      '-e', `POSTGRES_USER=${c.user}`, '-e', `POSTGRES_PASSWORD=${c.password}`, '-e', `POSTGRES_DB=${c.database}`,
      '-p', `${c.port}:5432`, '-v', `${PG_VOLUME}:/var/lib/postgresql/data`, PG_IMAGE]);
    if (r.code !== 0) throw new Error('创建容器失败：' + r.stderr);
  } else {
    await run('docker', ['start', PG_CONTAINER]);
  }
  const ready = await waitFor(async () => {
    const x = await run('docker', ['exec', PG_CONTAINER, 'pg_isready', '-U', c.user]);
    return x.code === 0;
  }, '数据库就绪', 40, 1000);
  if (!ready) throw new Error('数据库容器未能在预期时间内就绪');

  const chk = await dockerPsql(['-U', c.user, '-d', c.database, '-tAc', INIT_SQL]);
  if (chk.stdout.trim() === 't') { log.ok('数据库已存在且含数据，跳过导入'); return; }
  await importData((args, sql) => dockerPsql(args, sql), c);
}

// ---------------- Native path ----------------
async function provisionNative(c) {
  log.step('使用本机已安装的 PostgreSQL');
  const psqlBin = await findPsql();
  if (!psqlBin) {
    throw new Error('未检测到 Docker，也未找到 psql。请先安装 Docker Desktop 或 PostgreSQL 14+。');
  }
  log.info(`psql 路径：${psqlBin}`);

  const appEnv = { PGPASSWORD: c.password };
  const baseArgs = ['-U', c.user, '-h', c.host, '-p', String(c.port)];
  const appArgs = [...baseArgs, '-d', c.database, '-tAc', 'SELECT 1'];

  // 1) 优先尝试用应用账号直接连接（多数情况下无需超级用户密码）
  let app = await psql(psqlBin, appArgs, null, appEnv);
  if (app.code !== 0) {
    // 2) 应用账号/库尚不存在，回退到 postgres 超级用户创建
    let suEnv = { PGPASSWORD: '' };
    let test = await psql(psqlBin, ['-U', 'postgres', '-h', c.host, '-p', String(c.port), '-tAc', 'SELECT 1'], null, suEnv);
    if (test.code !== 0) {
      log.warn('需要 PostgreSQL 超级用户 postgres 的凭据来创建数据库（仅本次使用，不会写入文件）');
      for (let i = 0; i < 3; i++) {
        const pw = await ask('请输入 postgres 超级用户密码：');
        suEnv = { PGPASSWORD: pw };
        test = await psql(psqlBin, ['-U', 'postgres', '-h', c.host, '-p', String(c.port), '-tAc', 'SELECT 1'], null, suEnv);
        if (test.code === 0) break;
        log.err('连接失败，请检查密码后重试');
      }
      if (test.code !== 0) throw new Error('无法连接到 PostgreSQL 超级用户');
    }
    const provisionSql = `
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='${c.user}') THEN
    CREATE ROLE ${c.user} LOGIN SUPERUSER PASSWORD '${c.password}';
  END IF;
END $$;
SELECT 1;
`;
    let r = await psql(psqlBin, ['-U', 'postgres', '-h', c.host, '-p', String(c.port), '-v', 'ON_ERROR_STOP=1'], provisionSql, suEnv);
    if (r.code !== 0) throw new Error('创建数据库角色失败：' + r.stderr);
    const dbChk = await psql(psqlBin, ['-U', 'postgres', '-h', c.host, '-p', String(c.port), '-tAc',
      "SELECT 1 FROM pg_database WHERE datname='" + c.database + "'"], null, suEnv);
    if (!dbChk.stdout.trim()) {
      r = await psql(psqlBin, ['-U', 'postgres', '-h', c.host, '-p', String(c.port), '-c',
        `CREATE DATABASE ${c.database} OWNER ${c.user}`], null, suEnv);
      if (r.code !== 0) throw new Error('创建数据库失败：' + r.stderr);
    }
    const ready = await waitFor(async () => {
      const x = await psql(psqlBin, appArgs, null, appEnv);
      return x.code === 0;
    }, '数据库连接', 20, 500);
    if (!ready) throw new Error('无法连接到应用数据库');
  }

  // 3) 检查是否已初始化，未初始化则导入 schema + 数据
  const chk = await psql(psqlBin, [...baseArgs, '-d', c.database, '-tAc', INIT_SQL], null, appEnv);
  if (chk.stdout.trim() === 't') { log.ok('数据库已存在且含数据，跳过导入'); return; }
  await importData((args, sql) => psql(psqlBin, [...baseArgs, ...args], sql, appEnv), c);
}

async function provision(env) {
  const c = parseConnection(env.DATABASE_URL);
  if (await dockerAvailable()) {
    try { return await provisionDocker(c); }
    catch (e) { log.err('Docker 路径失败：' + e.message); log.warn('尝试改用本机 PostgreSQL...'); }
  }
  await provisionNative(c);
}

module.exports = { provision };
