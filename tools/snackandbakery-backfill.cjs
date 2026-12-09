'use strict';
const fs = require('node:fs');
const path = require('node:path');
process.loadEnvFile(path.join(__dirname, '..', '.env'));
const { validateDate, today, shiftDay } = require('./snackandbakery-collector.cjs');
const date = process.argv.find(v => v.startsWith('--date='))?.slice(7);
if (date && validateDate(date) > today()) throw new Error('不能采集未来日期');
const url = new URL(process.env.DATABASE_URL);
if (url.hostname !== '127.0.0.1' || url.port !== '55432' || url.pathname !== '/fmcg_local') throw new Error('仅允许配置和采集本地工作台');
const sql = require('postgres')(url.href);
const { drizzle } = require('drizzle-orm/postgres-js');
const { OpportunityItemsService } = require('../dist/server/server/modules/opportunity-items/opportunity-items.service.js');
const { CollectorService } = require('../dist/server/server/modules/intelligence/collector.service.js');
(async () => {
  try {
    const [source] = await sql`select * from intelligence_sources where source_id='snackandbakery_com'`;
    if (!source || source.source_name !== 'Snack Food & Wholesale Bakery') throw new Error('未找到原有 Snack Food & Wholesale Bakery 来源');
    const dir = path.join(__dirname, '..', 'runtime', 'snackandbakery-rpa');
    fs.mkdirSync(dir, { recursive: true });
    if (process.argv.includes('--configure')) {
      fs.writeFileSync(path.join(dir, `source-before-${Date.now()}.json`), JSON.stringify(source, null, 2));
      const page = 'https://www.snackandbakery.com/articles/topic/6000';
      const config = { collector: 'snackandbakery-topic-6000-v1', lookbackDays: 2, timezone: 'America/New_York', page_url: page, dateField: 'time.datetime' };
      await sql`update intelligence_sources set status='active', access_method='html_list', feed_url=null, page_url=${page}, list_url=${page},
        access_config=${sql.json(config)}, html_selector=null, parser_version='snackandbakery-topic-6000-v1', extraction_level='summary',
        language='en', technical_status='unknown', last_failure_reason=null,
        notes='仅采集 /articles/topic/6000（Snack Products）栏目公开标题、摘要及原文链接；按网站美东发布日期回查近两天，每小时整点及美东23:50检查，与Candy Industry共享站点限流冷却。',
        _updated_at=now() where id=${source.id}`;
      console.log('已启用本地 Snack Food & Wholesale Bakery 新闻采集；原配置已备份。');
    }
    const [ready] = await sql`select id from intelligence_sources where id=${source.id} and status='active' and access_method='html_list'`;
    if (!ready) throw new Error('请先使用 --configure 配置采集');
    const db = drizzle(sql);
    const result = await new CollectorService(db, new OpportunityItemsService(db)).runCollection([source.id], undefined, 'manual_selected', date);
    const report = { from: date || shiftDay(today(), -1), to: date || today(), ...result };
    fs.writeFileSync(path.join(dir, `import-${Date.now()}.json`), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
    if (['failed', 'partial_failure', 'no_auto_sources'].includes(result.status) || result.sourceResults?.some(s => s.status === 'failed')) process.exitCode = 2;
  } finally { await sql.end(); }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
