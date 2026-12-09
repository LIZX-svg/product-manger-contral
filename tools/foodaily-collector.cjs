const { days: lookbackDays } = require('./website-lookback.cjs');
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const cheerio = require('cheerio');
const base = 'https://www.foodaily.com';
const listUrl = base + '/articles';
const timezone = 'Asia/Shanghai';
const auditDir = path.join(__dirname, '..', 'runtime', 'foodaily-rpa');
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
function validateDate(day) {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(Date.parse(day + 'T00:00:00Z')) || new Date(day + 'T00:00:00Z').toISOString().slice(0, 10) !== day) throw new Error('Foodaily 日期须为有效 YYYY-MM-DD');
  return day;
}
const shiftDay = (day, n) => new Date(Date.parse(validateDate(day) + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
function parsePage(html, page = 1) {
  const $ = cheerio.load(html);
  if (!/Foodaily/i.test($('title').text()) || $('#load-list.news-list').length !== 1) throw new Error('Foodaily 资讯列表结构未匹配');
  const rows = $('#load-list.news-list > .news-wrapper').toArray().map(el => {
    const item = $(el), a = item.find('.news-title a.search-content');
    if (a.length !== 1 || !a.attr('href')) throw new Error('Foodaily 标题或链接缺失');
    const url = new URL(a.attr('href'), base);
    if (url.origin !== base || url.username || url.password || !/^\/articles\/\d+$/.test(url.pathname)) throw new Error('Foodaily 原文地址超出指定文章范围');
    url.search = ''; url.hash = '';
    const title = a.text().replace(/\s+/g, ' ').trim();
    const date = item.find('.news-user-time .float-right').text().trim();
    if (!title || !/^\d{4}\.\d{2}\.\d{2}$/.test(date)) throw new Error('Foodaily 标题或发布日期无法识别');
    return { title, summary: item.find('.news-text').text().replace(/\s+/g, ' ').trim(), link: url.href, publishDate: validateDate(date.replaceAll('.', '-')), sourceName: 'Foodaily每日食品', rawFingerprint: url.href };
  });
  if (!rows.length || rows.length > 15) throw new Error('Foodaily 列表为空或页容量已改变');
  const links = [...new Set($('.pagination a[rel="next"]').toArray().map(el => new URL($(el).attr('href'), base).href))];
  if (links.length > 1) throw new Error('Foodaily 下一页链接不唯一');
  let next = null;
  if (links.length) {
    const url = new URL(links[0]);
    if (url.origin !== base || url.pathname !== '/articles' || url.username || url.password || url.hash || url.searchParams.getAll('page').length !== 1 || url.searchParams.get('page') !== String(page + 1) || [...url.searchParams.keys()].some(k => k !== 'page')) throw new Error('Foodaily 分页超出指定资讯范围');
    if (rows.length !== 15) throw new Error('Foodaily 有下一页但当前页条目不完整');
    next = url.href;
  }
  return { rows, next };
}
function parseArticle(html) {
  const $ = cheerio.load(html); const content = $('.article-content');
  if (content.length !== 1) throw new Error('Foodaily 正文结构未识别');
  content.find('script,style,nav,aside').remove();
  const text = content.text().replace(/\s+/g, ' ').trim();
  if (text.length < 80) throw new Error('Foodaily 正文过短或不可用');
  return text.slice(0, 20000);
}
async function run(options = {}) {
  const to = validateDate(options.to || today()), from = validateDate(options.from || shiftDay(to, 1 - lookbackDays(options.lookbackDays)));
  if (from > to || to > today() || Date.parse(to) - Date.parse(from) > 31 * 86400000) throw new Error('Foodaily 采集范围须为过去或当天，且不超过 32 天');
  const request = options.fetch || fetch, pause = options.pause || (ms => new Promise(resolve => setTimeout(resolve, ms)));
  const coverage = { listUrl, pages: [], complete: false }, items = new Map(), seen = new Set();
  try {
    let url = listUrl, lastDate = '9999-12-31', reachedBoundary = false;
    for (let page = 1; page <= 200; page++) {
      await pause(1500);
      const response = await request(url, { signal: AbortSignal.timeout(45000), redirect: 'error', headers: { Accept: 'text/html', 'User-Agent': 'FMCG-Workbench/1.0' } });
      if (!response.ok) throw new Error('Foodaily HTTP ' + response.status + '，停止本次采集');
      const parsed = parsePage(await response.text(), page);
      let matched = 0;
      for (const row of parsed.rows) {
        if (row.publishDate > lastDate) throw new Error('Foodaily 发布日期顺序异常');
        lastDate = row.publishDate;
        if (seen.has(row.link)) throw new Error('Foodaily 分页文章重复');
        seen.add(row.link);
        if (row.publishDate < from) reachedBoundary = true;
        if (row.publishDate < from || row.publishDate > to) continue;
        items.set(row.link, row); matched++;
      }
      const entry = { page, count: parsed.rows.length, matched, firstDate: parsed.rows[0].publishDate, lastDate: parsed.rows.at(-1).publishDate };
      coverage.pages.push(entry); options.onProgress?.(entry);
      if (!parsed.next || (reachedBoundary && (!options.verifyPagination || page >= 2))) { coverage.complete = true; break; }
      if (page === 200) throw new Error('Foodaily 超过分页上限，本次不入库');
      url = parsed.next;
    }
    const articleFailures = [];
    for (const item of options.includeFullText ? items.values() : []) {
      try {
        await pause(1500);
        const response = await request(item.link, { signal: AbortSignal.timeout(30000), redirect: 'error', headers: { Accept: 'text/html', 'User-Agent': 'FMCG-Workbench/1.0' } });
        if (!response.ok) throw new Error('HTTP ' + response.status);
        item.summary = parseArticle(await response.text());
      } catch (error) {
        item.bodyFetchFailed = true;
        articleFailures.push({ link: item.link, error: error.message });
      }
    }
    coverage.articleFailures = articleFailures;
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
  run({ from: arg('from'), to: arg('to'), verifyPagination: process.argv.includes('--verify-pagination'), onProgress: p => console.error(JSON.stringify(p)) }).then(r => { console.log(JSON.stringify(r, null, 2)); if (!r.complete) process.exitCode = 2; }).catch(error => { console.error(error.message); process.exitCode = 1; });
}
module.exports = { run, today, validateDate, shiftDay, parsePage, parseArticle };
