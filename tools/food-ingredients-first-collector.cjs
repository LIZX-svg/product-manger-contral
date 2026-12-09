const { days: lookbackDays } = require('./website-lookback.cjs');
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const cheerio = require('cheerio');
const base = 'https://www.foodingredientsfirst.com';
const listUrl = base + '/news.html';
const apiUrl = 'https://reportsapi.foodingredientsfirst.com/insights/Insights';
const sourceName = 'Food Ingredients First';
const timezone = 'Europe/Amsterdam';
const auditDir = path.join(__dirname, '..', 'runtime', 'food-ingredients-first-rpa');
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
function validateDate(day) {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(Date.parse(day + 'T00:00:00Z')) || new Date(day + 'T00:00:00Z').toISOString().slice(0, 10) !== day) throw new Error('Food Ingredients First 日期须为有效 YYYY-MM-DD');
  return day;
}
const shiftDay = (day, offset) => new Date(Date.parse(validateDate(day) + 'T00:00:00Z') + offset * 86400000).toISOString().slice(0, 10);
function publishedDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value) || !Number.isFinite(Date.parse(value))) throw new Error('文章缺少可核对的 issue_date 发布日期');
  return validateDate(value.slice(0, 10));
}
function jsonValue(text, key) {
  const at = text.indexOf(key);
  if (at < 0) throw new Error('列表数据缺失：' + key);
  const start = at + key.length;
  let depth = 0, quoted = false, escaped = false;
  for (let index = start; index < text.length; index++) {
    const c = text[index];
    if (quoted) { if (escaped) escaped = false; else if (c === '\\') escaped = true; else if (c === '"') quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === '{' || c === '[') depth++;
    else if (c === '}' || c === ']') { if (--depth === 0) return JSON.parse(text.slice(start, index + 1)); }
  }
  throw new Error('列表 JSON 不完整');
}
function clean(value) {
  if (typeof value !== 'string') throw new Error('文章标题或摘要格式异常');
  const $ = cheerio.load(value); $('script,style').remove();
  return $.root().text().replace(/\s+/g, ' ').trim();
}
function canonicalNewsLink(value) {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  try {
    const url = new URL(value.trim(), base);
    if (url.origin !== base || url.username || url.password) return undefined;
    const pathMatch = /^\/news\/([^/]+)\.html$/i.exec(url.pathname);
    if (!pathMatch) return undefined;
    const slug = decodeURIComponent(pathMatch[1]);
    if (!slug || /^\.+$/.test(slug) || /[\/\\?#%\s\u0000-\u001F]/.test(slug) || /^undefined|null$/i.test(slug)) return undefined;
    return base + url.pathname;
  } catch { return undefined; }
}
function metadataNewsLinks(row) {
  const meta = Array.isArray(row.meta_details) ? row.meta_details : [];
  // The site's grid uses the first populated slug. Prefer an explicitly FIF entry when one is available.
  const forSite = meta.filter(m => [m?.meta_sector, m?.sector].some(value => typeof value === 'string' && value.trim().toUpperCase() === 'FIF'));
  const links = new Map();
  for (const entry of [...forSite, ...meta.filter(m => !forSite.includes(m))]) {
    const slug = typeof entry?.meta_seourl === 'string' ? entry.meta_seourl.trim() : '';
    if (!slug) continue;
    const value = /^https?:\/\/|^\/news\//i.test(slug)
      ? slug : /^[\p{L}\p{N}][\p{L}\p{N}._'’%-]*$/u.test(slug)
        ? '/news/' + slug.toLowerCase().replace(/\.html$/i, '') + '.html' : '';
    const link = canonicalNewsLink(value);
    if (link && !links.has(link)) links.set(link, { url: link, forSite: forSite.includes(entry) });
  }
  return [...links.values()];
}
function validateRow(row) {
  if (!row || !Number.isSafeInteger(row.id) || row.id <= 0 || row.is_active !== true || !Array.isArray(row.source) || !row.source.some(s => s?.id === 3)) throw new Error('列表返回了无效或站外来源的文章');
  return publishedDay(row.issue_date);
}
function newsItem(row, link, day) {
  if (!link) throw new Error('文章缺少可验证的本站原文链接（编号 ' + row.id + '）');
  const title = clean(row.title);
  if (!title) throw new Error('文章标题为空（编号 ' + row.id + '）');
  return { title, summary: clean(row.summary || ''), link, publishDate: day, sourceName, rawFingerprint: link };
}
function normalizeItem(row) {
  const day = validateRow(row);
  return newsItem(row, metadataNewsLinks(row)[0]?.url, day);
}
function matchesVisibleTitle(full, visible) {
  const a = full.toLowerCase();
  const b = visible.toLowerCase();
  if (a === b) return Boolean(a);
  const prefix = b.replace(/(?:\.\.\.|…)\s*$/, '').trimEnd();
  return prefix.length >= 15 && prefix.length !== b.length && a.startsWith(prefix);
}
function parseInitial(html) {
  const $ = cheerio.load(html);
  let stream = '';
  for (const el of $('script').toArray()) {
    const script = $(el).text().trim();
    const match = script.match(/^self\.__next_f\.push\(([\s\S]*)\);?$/);
    if (!match) continue;
    const value = JSON.parse(match[1]); // Never evaluate publisher JavaScript.
    if (value[0] === 1 && typeof value[1] === 'string') stream += value[1];
  }
  const config = jsonValue(stream, '"initialData":');
  if (config.source !== 'fif' || config.SiteId !== 3 || config.device !== 'Desktop' || config.siteroot !== base || config.apiconnection !== apiUrl.slice(0, -9)) throw new Error('Food Ingredients First 列表配置已改变');
  if ($('.activepagenumber').text().trim() !== '1') throw new Error('列表初始页不是第一页');
  const rows = jsonValue(stream, '"newsData":');
  if (!Array.isArray(rows)) throw new Error('列表文章数据结构异常');
  const headings = $('.industrynewsdiv .newscontentdiv').toArray();
  if (headings.length !== rows.length) throw new Error('列表元数据与栏目中显示的文章数量不一致');
  const publishedLinks = headings.map((element, index) => {
    const heading = $(element);
    const href = heading.closest('a[href]').attr('href');
    return typeof rows[index].title === 'string' && matchesVisibleTitle(clean(rows[index].title), clean(heading.text()))
      ? canonicalNewsLink(href) : undefined;
  });
  return { rows, publishedLinks };
}
function requestBody(page) {
  return { Name: 'All News', sitename: 'FIF', insights: { PageName: 'News', Section: 'All News', Site: 'FIF', SiteId: 3, Source: '3', From: (page - 1) * 21, Size: 21, IsTestSite: 'false', ExcludeSubTypeList: ['61', '15', '79', '80', '81'], FreeText: '', PrimaryIds: [], industrytypeid: [] } };
}
async function run(options = {}) {
  const to = validateDate(options.to || today()), from = validateDate(options.from || shiftDay(to, 1 - lookbackDays(options.lookbackDays)));
  if (from > to || to > today() || Date.parse(to) - Date.parse(from) > 31 * 86400000) throw new Error('采集范围须为过去或当天，且不超过 32 天');
  const request = options.fetch || fetch, pause = options.pause || (ms => new Promise(resolve => setTimeout(resolve, ms)));
  const coverage = { listUrl, pages: [], dateField: 'issue_date', complete: false }, items = new Map(), seenIds = new Set(), seenUrls = new Set();
  let guestToken; // Anonymous visitor session issued by the website; never persisted or logged.
  const get = async (url, init = {}, allowMissing = false) => {
    await pause(2000);
    const response = await request(url, { signal: AbortSignal.timeout(45000), redirect: 'error', ...init });
    if (allowMissing && [404, 410].includes(response.status)) return undefined;
    if (!response.ok) throw new Error('Food Ingredients First HTTP ' + response.status + (response.status === 429 ? '，请稍后重试' : ''));
    return response;
  };
  async function resolveLink(row, visible, firstPage) {
    if (visible) return visible;
    const candidates = metadataNewsLinks(row);
    if (!firstPage && candidates.length === 1 && candidates[0].forSite) return candidates[0].url;
    const title = clean(row.title);
    for (const candidate of candidates) {
      const response = await get(candidate.url, {}, true);
      if (!response) continue;
      const $ = cheerio.load(await response.text());
      const canonical = canonicalNewsLink($('link[rel="canonical"]').first().attr('href'));
      const headline = clean($('h1').first().text());
      if (canonical && matchesVisibleTitle(title, headline)) return canonical;
    }
  }
  try {
    const response = await get(listUrl);
    const cookie = response.headers.getSetCookie().find(c => c.startsWith('jwtToken='));
    if (cookie) guestToken = decodeURIComponent(cookie.split(';')[0].slice('jwtToken='.length));
    const initial = parseInitial(await response.text());
    let expectedTotal, lastTimestamp = Infinity, reachedBoundary = false;
    for (let page = 1; page <= 200; page++) {
      let rows = initial.rows;
      if (page > 1) {
        if (!guestToken) throw new Error('网站未下发正常匿名会话，无法核对分页');
        rows = await (await get(apiUrl, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + guestToken }, body: JSON.stringify(requestBody(page)) })).json();
      }
      if (!Array.isArray(rows) || !rows.length) throw new Error('新闻列表意外为空，无法确认日期覆盖');
      const total = rows[0].TotalCount;
      if (!Number.isSafeInteger(total) || total < rows.length || (expectedTotal !== undefined && expectedTotal !== total) || rows.some(r => r.TotalCount !== total)) throw new Error('新闻列表数量不一致或采集期间发生变化');
      expectedTotal = total;
      if (rows.length !== Math.min(21, total - (page - 1) * 21)) throw new Error('新闻分页条目数量不完整');
      let matched = 0;
      for (const [index, row] of rows.entries()) {
        const day = validateRow(row), timestamp = Date.parse(row.issue_date);
        if (timestamp > lastTimestamp) throw new Error('新闻列表日期排序异常');
        lastTimestamp = timestamp;
        if (seenIds.has(row.id)) throw new Error('新闻分页重复，未正确切换下一页');
        seenIds.add(row.id);
        if (day < from) reachedBoundary = true;
        if (day < from || day > to) continue;
        const link = await resolveLink(row, page === 1 ? initial.publishedLinks[index] : undefined, page === 1);
        const item = newsItem(row, link, day);
        if (seenUrls.has(item.link)) throw new Error('新闻分页重复，未正确切换下一页');
        seenUrls.add(item.link);
        matched++;
        items.set(item.link, item);
      }
      const entry = { page, count: rows.length, matched, total, firstDate: publishedDay(rows[0].issue_date), lastDate: publishedDay(rows.at(-1).issue_date) };
      coverage.pages.push(entry); options.onProgress?.(entry);
      if (seenIds.size === total || (reachedBoundary && (!options.verifyPagination || page >= 2))) { coverage.complete = true; break; }
      if (page === 200) throw new Error('超过分页上限，本次不入库');
    }
    const result = { from, to, timezone, complete: coverage.complete, items: [...items.values()], coverage, failures: [] };
    if (options.audit !== false) { fs.mkdirSync(auditDir, { recursive: true }); fs.writeFileSync(path.join(auditDir, `${from}_${to}${options.verifyPagination ? '-pagination' : ''}.json`), JSON.stringify(result, null, 2)); }
    return result;
  } catch (error) {
    const result = { from, to, timezone, complete: false, items: [], coverage, failures: [error.message] };
    if (options.audit !== false) { fs.mkdirSync(auditDir, { recursive: true }); fs.writeFileSync(path.join(auditDir, `${from}_${to}-failed.json`), JSON.stringify(result, null, 2)); }
    return result;
  } finally { guestToken = undefined; }
}
if (require.main === module) {
  const arg = name => process.argv.find(v => v.startsWith(`--${name}=`))?.split('=')[1];
  run({ from: arg('from'), to: arg('to'), verifyPagination: process.argv.includes('--verify-pagination'), onProgress: p => console.error(JSON.stringify(p)) }).then(result => { console.log(JSON.stringify(result, null, 2)); if (!result.complete) process.exitCode = 2; }).catch(error => { console.error(error.message); process.exitCode = 1; });
}
module.exports = { run, today, validateDate, shiftDay, publishedDay, normalizeItem, parseInitial, requestBody };
