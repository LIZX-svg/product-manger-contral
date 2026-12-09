const { days: lookbackDays } = require('./website-lookback.cjs');
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const cheerio = require('cheerio');
const base = 'https://www.snackandbakery.com';
const listUrl = base + '/articles/topic/6000';
const sourceName = 'Snack Food & Wholesale Bakery';
const timezone = 'America/New_York';
const auditDir = path.join(__dirname, '..', 'runtime', 'snackandbakery-rpa');
// Candy Industry uses the same host, so honor its existing host cooldown too.
const cooldownFile = path.join(__dirname, '..', 'runtime', 'candy-rpa', 'cooldown.json');
const format = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' });
const today = () => format.format(new Date());
function validateDate(day) {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(Date.parse(day + 'T00:00:00Z')) || new Date(day + 'T00:00:00Z').toISOString().slice(0, 10) !== day) throw new Error('采集日期须为有效 YYYY-MM-DD');
  return day;
}
const shiftDay = (day, offset) => new Date(Date.parse(validateDate(day) + 'T00:00:00Z') + offset * 86400000).toISOString().slice(0, 10);
function publishedDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value) || !Number.isFinite(Date.parse(value))) throw new Error('文章缺少可验证的发布日期');
  validateDate(value.slice(0, 10));
  return format.format(new Date(value));
}
function parsePage(html, page = 1) {
  const $ = cheerio.load(html);
  const topic = $('.article-topic').first();
  if (!/Snack Products/i.test(topic.find('h1').first().text())) throw new Error('返回页面不是指定的 Snack Products 栏目');
  const rows = topic.find('.records article.article-summary').toArray().map(el => {
    const item = $(el), title = item.find('.article-summary__headline a').text().replace(/\s+/g, ' ').trim();
    const href = item.find('.article-summary__headline a').attr('href');
    if (!title || !href) throw new Error('文章标题或链接缺失');
    const link = new URL(href, base);
    if (link.origin !== base || link.username || link.password || !/^\/articles\/\d+-[^/]+$/.test(link.pathname)) throw new Error('文章链接超出本站文章范围');
    link.hash = ''; link.search = '';
    const timestamp = item.find('time[datetime]').attr('datetime');
    const publishDate = publishedDay(timestamp);
    const printed = item.find('time[datetime]').text().trim();
    if (!printed || !Number.isFinite(Date.parse(printed + ' UTC')) || new Date(printed + ' UTC').toISOString().slice(0, 10) !== publishDate) throw new Error('可见发布日期与时间字段不一致');
    const summary = [item.find('.article-summary__sub-headline').text(), item.find('.article-summary__teaser').text()].map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
    return { id: link.pathname.match(/^\/articles\/(\d+)/)[1], timestamp, title, summary, link: link.href, publishDate, sourceName, rawFingerprint: link.href };
  });
  if (!rows.length || rows.length > 10) throw new Error('文章列表为空或结构已变化');
  const nextLinks = [...new Set(topic.find('a[href]').toArray().filter(el => $(el).text().trim().toLowerCase() === 'next').map(el => new URL($(el).attr('href'), base).href))];
  if (nextLinks.length > 1) throw new Error('下一页链接不唯一');
  let next = null;
  if (nextLinks.length) {
    const url = new URL(nextLinks[0]);
    if (url.origin !== base || url.pathname !== '/articles/topic/6000' || url.username || url.password || url.hash || [...url.searchParams.keys()].some(k => k !== 'page') || url.searchParams.getAll('page').length !== 1 || url.searchParams.get('page') !== String(page + 1)) throw new Error('下一页链接超出指定栏目或页码异常');
    if (rows.length !== 10) throw new Error('有下一页但当前页条目不足');
    next = url.href;
  }
  return { rows, next };
}
async function run(options = {}) {
  const to = validateDate(options.to || today()), from = validateDate(options.from || shiftDay(to, 1 - lookbackDays(options.lookbackDays)));
  if (from > to || to > today() || Date.parse(to) - Date.parse(from) > 31 * 86400000) throw new Error('采集日期范围须为过去或当天，且不超过 32 天');
  const request = options.fetch || fetch, pause = options.pause || (ms => new Promise(resolve => setTimeout(resolve, ms)));
  const coverage = { listUrl, pages: [], complete: false }, items = new Map(), seenIds = new Set(), seenLinks = new Set();
  try {
    if (options.audit !== false && fs.existsSync(cooldownFile)) {
      const cooldown = JSON.parse(fs.readFileSync(cooldownFile, 'utf8'));
      if (cooldown.until > Date.now()) throw new Error('HTTP 429 冷却中，请于 ' + new Date(cooldown.until).toISOString() + ' 后重试');
    }
    let url = listUrl, lastTimestamp = Infinity, reachedBoundary = false;
    for (let page = 1; page <= 200; page++) {
      await pause(6000);
      const response = await request(url, { signal: AbortSignal.timeout(45000), redirect: 'error', headers: { Accept: 'text/html', 'User-Agent': 'FMCG-Workbench/1.0' } });
      if (!response.ok) {
        if (response.status === 429 && options.audit !== false) {
          const retry = response.headers.get('retry-after') || '';
          const retryAt = /^\d+$/.test(retry) ? Date.now() + Number(retry) * 1000 : Date.parse(retry);
          fs.mkdirSync(path.dirname(cooldownFile), { recursive: true });
          fs.writeFileSync(cooldownFile, JSON.stringify({ until: Math.max(Date.now() + 300000, retryAt || 0) }));
        }
        throw new Error('Snack Food & Wholesale Bakery HTTP ' + response.status + '，本次停止采集');
      }
      const { rows, next } = parsePage(await response.text(), page);
      let matched = 0;
      for (const row of rows) {
        const timestamp = Date.parse(row.timestamp);
        if (timestamp > lastTimestamp) throw new Error('文章发布日期排序异常');
        lastTimestamp = timestamp;
        if (seenIds.has(row.id) || seenLinks.has(row.link)) throw new Error('分页文章重复，未正确切换下一页');
        seenIds.add(row.id); seenLinks.add(row.link);
        if (row.publishDate < from) reachedBoundary = true;
        if (row.publishDate < from || row.publishDate > to) continue;
        const { id, timestamp: ignored, ...item } = row;
        items.set(item.link, item); matched++;
      }
      const detail = { page, count: rows.length, matched, firstDate: rows[0].publishDate, lastDate: rows.at(-1).publishDate };
      coverage.pages.push(detail); options.onProgress?.(detail);
      if (!next || (reachedBoundary && (!options.verifyPagination || page >= 2))) { coverage.complete = true; break; }
      if (page === 200) throw new Error('超过分页上限，本次不入库');
      url = next;
    }
    const result = { from, to, timezone, complete: coverage.complete, items: [...items.values()], coverage, failures: [] };
    if (options.audit !== false) { fs.mkdirSync(auditDir, { recursive: true }); fs.writeFileSync(path.join(auditDir, `${from}_${to}${options.verifyPagination ? '-pagination' : ''}.json`), JSON.stringify(result, null, 2)); }
    return result;
  } catch (error) {
    const result = { from, to, timezone, complete: false, items: [], coverage, failures: [error.message] };
    if (options.audit !== false) { fs.mkdirSync(auditDir, { recursive: true }); fs.writeFileSync(path.join(auditDir, `${from}_${to}-failed.json`), JSON.stringify(result, null, 2)); }
    return result;
  }
}
if (require.main === module) {
  const arg = name => process.argv.find(v => v.startsWith(`--${name}=`))?.split('=')[1];
  run({ from: arg('from'), to: arg('to'), verifyPagination: process.argv.includes('--verify-pagination'), onProgress: p => console.error(JSON.stringify(p)) }).then(result => { console.log(JSON.stringify(result, null, 2)); if (!result.complete) process.exitCode = 2; }).catch(error => { console.error(error.message); process.exitCode = 1; });
}
module.exports = { run, today, validateDate, shiftDay, publishedDay, parsePage };
