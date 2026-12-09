'use strict';
const fs = require('node:fs');
const path = require('node:path');
process.loadEnvFile(path.join(__dirname, '..', '.env'));
const { validateDate, shiftDay, today } = require('./ift-collector.cjs');
const arg = name => process.argv.find(value => value.startsWith(`--${name}=`))?.split('=')[1];
const to = validateDate(arg('to') || today());
const from = validateDate(arg('from') || shiftDay(to, -2));
if (from > to || to > today() || Date.parse(to) - Date.parse(from) > 31 * 86400000) throw new Error('请指定最多 32 天的有效过去日期范围');
const url = new URL(process.env.DATABASE_URL);
if (url.hostname !== '127.0.0.1' || url.port !== '55432' || url.pathname !== '/fmcg_local') throw new Error('仅允许配置和采集本地工作台');
const sql = require('postgres')(url.href);
const { drizzle } = require('drizzle-orm/postgres-js');
const { OpportunityItemsService } = require('../dist/server/server/modules/opportunity-items/opportunity-items.service.js');
const { CollectorService } = require('../dist/server/server/modules/intelligence/collector.service.js');
(async () => {
  try {
    const [source] = await sql`select * from intelligence_sources where source_id='ift_org'`;
    if (!source || source.source_name !== 'IFT Food Technology') throw new Error('未找到原有 IFT 来源');
    if (process.argv.includes('--configure')) {
      const dir = path.join(__dirname, '..', 'runtime', 'ift-rpa');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, `source-before-${Date.now()}.json`), JSON.stringify(source, null, 2));
      const list = 'https://www.ift.org/trends-and-learning/search-trends-learning/';
      const config = { collector: 'ift-list-api-v1', endpoint: '/api/articlelistingapi/content', lookbackDays: 3, timezone: 'America/Chicago' };
      await sql`update intelligence_sources set status='active', access_method='html_list', page_url=${list}, list_url=${list}, feed_url=null,
        website=${list}, access_config=${sql.json(config)}, html_selector=null, parser_version='ift-list-api-v1',
        language='en', technical_status='unknown', last_failure_reason=null,
        notes='采集指定 IFT Trends & Learning 列表公开标题与摘要，含列表内期刊摘要；每小时 25 分及美国中部时间 23:59 检查，回查近三天，按原文链接去重。',
        _updated_at=now() where id=${source.id}`;
      console.log('已配置并启用本地 IFT 来源；原配置已备份。');
    }
    const [ready] = await sql`select id from intelligence_sources where id=${source.id} and status='active' and access_method='html_list'`;
    if (!ready) throw new Error('请先使用 --configure 启用 IFT 来源');
    const db = drizzle(sql);
    const collector = new CollectorService(db, new OpportunityItemsService(db));
    const results = [];
    for (let day = from; day <= to; day = shiftDay(day, 1)) {
      const result = await collector.runCollection([source.id], undefined, 'manual_selected', day);
      results.push({ day, ...result });
      if (['failed', 'partial_failure', 'no_auto_sources'].includes(result.status) || result.sourceResults?.some(row => row.status === 'failed')) { process.exitCode = 2; break; }
    }
    const dir = path.join(__dirname, '..', 'runtime', 'ift-rpa');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `import-${from}_${to}-${Date.now()}.json`), JSON.stringify(results, null, 2));
    console.log(JSON.stringify(results, null, 2));
  } finally { await sql.end(); }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
