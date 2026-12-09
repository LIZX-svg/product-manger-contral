const { days: lookbackDays } = require('./website-lookback.cjs');
'use strict';
// Uses the same public listing endpoint as the requested IFT search page.
// Read-only scanner; imports go through CollectorService and the existing tag policy.
const fs = require('node:fs');
const path = require('node:path');
const cheerio = require('cheerio');
const base = 'https://www.ift.org';
const listUrl = base + '/trends-and-learning/search-trends-learning/';
const timezone = 'America/Chicago';
const auditDir = path.join(__dirname, '..', 'runtime', 'ift-rpa');
const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' });
const today = () => dayFormat.format(new Date());
function validateDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value + 'T00:00:00Z')) || new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) !== value) throw new Error('IFT 日期必须为有效的 YYYY-MM-DD');
  return value;
}
const shiftDay = (value, days) => new Date(Date.parse(validateDate(value) + 'T00:00:00Z') + days * 86400000).toISOString().slice(0, 10);
function publishedDay(value) {
  // IFT mixes offset timestamps with timezone-less journal publication dates.
  // Preserve the publisher's printed calendar day in both cases.
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?)?$/.test(value) || !Number.isFinite(Date.parse(value))) throw new Error('IFT 文章缺少可验证的发布日期');
  return validateDate(value.slice(0, 10));
}
function clean(value) {
  if (typeof value !== 'string') throw new Error('IFT 标题或摘要格式异常');
  const $ = cheerio.load(value);
  $('script,style').remove();
  return $.root().text().replace(/\s+/g, ' ').trim();
}
function normalizeItem(row) {
  const title = clean(row.title);
  const url = new URL(row.url, base);
  // IFT's own public listing contains articles, press releases and podcasts in evolving paths.
  // Trust the listing's same-origin entries, but never accept the listing page itself.
  const localArticle = url.origin === base && url.pathname !== '/' && url.pathname.replace(/\/+$/, '') !== new URL(listUrl).pathname.replace(/\/+$/, '');
  // The requested IFT listing also links to its journals on Wiley. Keep those
  // public abstracts, without requesting subscription-only article bodies.
  const journalArticle = url.origin === 'https://ift.onlinelibrary.wiley.com' && /^\/doi\/10\./.test(url.pathname);
  if (!title || url.protocol !== 'https:' || (!localArticle && !journalArticle) || url.username || url.password) throw new Error('IFT 文章标题或链接异常');
  url.hash = ''; url.search = '';
  return { title, summary: clean(row.description || ''), link: url.href, publishDate: publishedDay(row.publishDate), sourceName: 'IFT Food Technology', rawFingerprint: url.href };
}
async function run(options = {}) {
  const to = validateDate(options.to || today());
  const from = validateDate(options.from || shiftDay(to, 1 - lookbackDays(options.lookbackDays)));
  if (from > to || to > today() || Date.parse(to) - Date.parse(from) > 31 * 86400000) throw new Error('IFT 日期范围须为过去或当天，且不超过 32 天');
  const request = options.fetch || fetch;
  const pause = options.pause || (ms => new Promise(resolve => setTimeout(resolve, ms)));
  const coverage = { listUrl, endpoint: '', months: [], pages: [], rawItemCount: 0 };
  const items = new Map();
  const get = async url => {
    const location = new URL(url).pathname === '/api/articlelistingapi/content' ? '文章列表接口' : '资讯页面';
    const retryableCodes = new Set(['EAI_AGAIN', 'ENOTFOUND', 'ECONNRESET', 'ETIMEDOUT', 'ECONNREFUSED', 'ENETUNREACH', 'EHOSTUNREACH', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_SOCKET']);
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const response = await request(url, { signal: AbortSignal.timeout(30000), redirect: 'error', headers: { Accept: 'application/json,text/html', 'User-Agent': 'FMCG-Workbench/1.0' } });
        if (response.ok) return response;
        if ([500, 502, 503, 504].includes(response.status) && attempt < 2) { await response.body?.cancel(); await pause((attempt + 1) * 3000); continue; }
        throw new Error(`IFT ${location} HTTP ${response.status}${response.status === 429 ? '，网站限流，请稍后重试' : ''}`);
      } catch (error) {
        const code = error?.cause?.code || error?.code || (error?.name === 'TimeoutError' ? 'TIMEOUT' : '');
        const transient = retryableCodes.has(code) || code === 'TIMEOUT';
        if (transient && attempt < 2) { await pause((attempt + 1) * 3000); continue; }
        if (code === 'EAI_AGAIN' || code === 'ENOTFOUND') throw new Error(`IFT ${location}域名解析失败（${code}），请检查本机 DNS 或网络；已重试 2 次`);
        if (transient) throw new Error(`IFT ${location}网络连接失败（${code}），请检查网络；已重试 2 次`);
        if (error?.message === 'fetch failed') throw new Error(`IFT ${location}网络请求失败，原因未明，请检查本机网络`);
        throw error;
      }
    }
    throw new Error(`IFT ${location}网络请求失败`);
  };
  try {
    const html = await (await get(listUrl)).text();
    const $ = cheerio.load(html);
    const configs = $('script').toArray().map(el => {
      try { return JSON.parse($(el).text()); } catch { return null; }
    }).filter(value => value && typeof value.apiEndpoint === 'string');
    if (configs.length !== 1) throw new Error('IFT 列表配置未完整加载');
    const endpoint = new URL(configs[0].apiEndpoint, base);
    if (endpoint.origin !== base || endpoint.pathname !== '/api/articlelistingapi/content' || endpoint.search || endpoint.hash) throw new Error('IFT 公开列表接口已变更，请检查适配');
    coverage.endpoint = endpoint.href;
    const months = new Set();
    for (let day = from; day <= to; day = shiftDay(day, 1)) months.add(day.slice(0, 7));
    for (const month of months) {
      coverage.months.push(month);
      const seen = new Set();
      let expectedTotal;
      for (let page = 1; page <= 200; page++) {
        const url = new URL(endpoint);
        url.search = new URLSearchParams({ page: String(page), sort: '0', publishedYear: month.slice(0, 4), publishedMonth: month.slice(5) }).toString();
        await pause(1500);
        const data = await (await get(url.href)).json();
        if (data.success !== true || !Array.isArray(data.items) || !Number.isSafeInteger(data.totalCount) || data.totalCount < 0 || data.items.length > 10) throw new Error('IFT 列表接口结构异常');
        if (expectedTotal !== undefined && expectedTotal !== data.totalCount) throw new Error('IFT 分页期间文章数量变化，请重新采集');
        expectedTotal = data.totalCount;
        const expectedLength = Math.min(10, Math.max(0, expectedTotal - (page - 1) * 10));
        if (data.items.length !== expectedLength) throw new Error('IFT 分页条目数量不完整');
        for (const row of data.items) {
          const item = normalizeItem(row);
          if (item.publishDate.slice(0, 7) !== month) throw new Error('IFT 月份筛选未生效');
          if (seen.has(item.link)) throw new Error('IFT 分页重复，不能确认覆盖完整');
          seen.add(item.link);
          if (item.publishDate >= from && item.publishDate <= to) items.set(item.link, item);
        }
        coverage.pages.push({ month, page, count: data.items.length, total: expectedTotal });
        coverage.rawItemCount += data.items.length;
        options.onProgress?.(coverage.pages.at(-1));
        if (seen.size === expectedTotal) break;
        if (page === 200) throw new Error('IFT 超过分页上限，本次不入库');
      }
    }
    const result = { from, to, timezone, complete: true, items: [...items.values()], coverage, failures: [] };
    if (options.audit !== false) { fs.mkdirSync(auditDir, { recursive: true }); fs.writeFileSync(path.join(auditDir, `${from}_${to}.json`), JSON.stringify(result, null, 2)); }
    return result;
  } catch (error) {
    // Do not return partial items as a successful scan.
    const result = { from, to, timezone, complete: false, items: [], coverage, failures: [error.message] };
    if (options.audit !== false) { fs.mkdirSync(auditDir, { recursive: true }); fs.writeFileSync(path.join(auditDir, `${from}_${to}.json`), JSON.stringify(result, null, 2)); }
    return result;
  }
}
if (require.main === module) {
  const arg = name => process.argv.find(value => value.startsWith(`--${name}=`))?.split('=')[1];
  run({ from: arg('from'), to: arg('to') }).then(result => { console.log(JSON.stringify(result, null, 2)); if (!result.complete) process.exitCode = 2; }).catch(error => { console.error(error.message); process.exitCode = 1; });
}
module.exports = { run, today, validateDate, publishedDay, normalizeItem, shiftDay };
