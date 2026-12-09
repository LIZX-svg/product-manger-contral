'use strict';
const path = require('node:path');
process.loadEnvFile(path.join(__dirname, '..', '.env'));
const date = process.argv.find(arg => arg.startsWith('--date='))?.slice(7);
if (!date) throw new Error('请使用 --date=YYYY-MM-DD 指定网站发布日期');
require('./candy-industry-rpa.cjs').validateDate(date);
const url = new URL(process.env.DATABASE_URL);
if (url.hostname !== '127.0.0.1' || url.port !== '55432' || url.pathname !== '/fmcg_local') throw new Error('补采仅允许写入本地工作台');
const postgres = require('postgres');
const { drizzle } = require('drizzle-orm/postgres-js');
const { OpportunityItemsService } = require('../dist/server/server/modules/opportunity-items/opportunity-items.service.js');
const { CollectorService } = require('../dist/server/server/modules/intelligence/collector.service.js');
const sql = postgres(url.href);
(async () => {
  try {
    const [source] = await sql`select id from intelligence_sources where source_id='candyindustry_com' and status='active' and access_method='html_list'`;
    if (!source) throw new Error('Candy Industry 来源尚未启用浏览器采集');
    const db = drizzle(sql);
    const collector = new CollectorService(db, new OpportunityItemsService(db));
    const result = await collector.runCollection([source.id], undefined, 'manual_selected', date);
    console.log(JSON.stringify(result, null, 2));
    if (result.sourceResults?.some(source => source.status === 'failed') || result.status === 'failed' || result.status === 'partial_failure') process.exitCode = 2;
  } finally { await sql.end(); }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
