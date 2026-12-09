const { days: lookbackDays } = require('./website-lookback.cjs');
'use strict';
// Public William Reed article listings. Configuration comes from local adapters.
const fs = require('node:fs');
const cheerio = require('cheerio');
const path = require('node:path');
function createCollector({ base, website, sourceName, timezone, groups, auditDir }) {
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
function validateDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value + 'T00:00:00Z')) || new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) !== value) throw new Error(sourceName + " 日期须为有效 YYYY-MM-DD");
  return value;
}
const shiftDay = (value, days) => new Date(Date.parse(validateDate(value) + 'T00:00:00Z') + days * 86400000).toISOString().slice(0, 10);
function publishedDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value) || !Number.isFinite(Date.parse(value))) throw new Error(sourceName + " 文章缺少可验证的发布日期");
  validateDate(value.slice(0, 10));
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(value));
}
function clean(value) {
  if (typeof value !== 'string') throw new Error(sourceName + " 标题或摘要格式异常");
  const $ = cheerio.load(value); $('script,style').remove();
  return $.root().text().replace(/\s+/g, ' ').trim();
}
function assignedJson(script, key) {
  // Parse an embedded JSON value, never evaluate executable publisher scripts.
  const at = script.indexOf(key);
  if (at < 0) throw new Error(sourceName + " 缺少列表分页数据");
  const start = at + key.length;
  let depth = 0, quoted = false, escaped = false;
  for (let index = start; index < script.length; index++) {
    const c = script[index];
    if (quoted) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === '{' || c === '[') depth++;
    else if (c === '}' || c === ']') { if (--depth === 0) return JSON.parse(script.slice(start, index + 1)); }
  }
  throw new Error(sourceName + " 分页数据不完整");
}
function getFeed(html, group) {
  const $ = cheerio.load(html);
  const cache = assignedJson($('#fusion-metadata').text(), 'Fusion.contentCache=');
  const source = group.region ? 'stories-feed-sections-region-subtypes' : 'story-feed-sections-subtypes';
  const section = group.section || group.path.replace(/\/$/, '');
  const records = Object.entries(cache[source] || {}).map(([q, value]) => ({ query: JSON.parse(q), data: value.data }));
  const initial = records.filter(({ query }) => query.feedOffset === 0 && query.feedSize === 50 && query.includeSections === section && (group.region ? query.includeRegion === group.region : !query.includeRegion));
  if (initial.length !== 1) throw new Error(sourceName + " 栏目或地区配置未匹配：" + group.name);
  const query = { ...initial[0].query, sort: 'first_publish_date:desc' };
  const required = group.region ? ['promo_feature', 'promo_feature_sh', 'promo_feature_longread', 'promo_feature_video'] : ['news_text', 'news_video', 'news_audio', 'news_gallery', 'news_slider'];
  if (query.includeSubtypes !== required.join(',')) throw new Error(sourceName + " 栏目内容类型已变化");
  const pages = new Map(records.filter(r => Object.entries(query).every(([k, v]) => k === 'feedOffset' || r.query[k] === v)).map(r => [r.query.feedOffset, r.data]));
  return { source, query, pages };
}
function normalizeItem(row) {
  const title = clean(row.headlines?.basic);
  const href = row.websites?.[website]?.website_url || row.website_url;
  if (typeof href !== 'string') throw new Error(sourceName + " 缺少文章链接");
  const url = new URL(href, base);
  if (!title || !row._id || url.origin !== base || url.username || url.password || !/^\/(?:Article\/\d{4}\/\d{2}\/\d{2}\/[^/]+|News\/Promotional-features\/[^/]+)\/$/.test(url.pathname)) throw new Error(sourceName + " 文章链接或标题异常");
  url.search = ''; url.hash = '';
  return { title, summary: clean(row.subheadlines?.basic || ''), link: url.href, publishDate: publishedDay(row.first_publish_date), sourceName: sourceName, rawFingerprint: url.href };
}
async function run(options = {}) {
  const to = validateDate(options.to || today()), from = validateDate(options.from || shiftDay(to, 1 - lookbackDays(options.lookbackDays)));
  if (from > to || to > today() || Date.parse(to) - Date.parse(from) > 31 * 86400000) throw new Error(sourceName + " 日期范围须为过去或当天，且不超过 32 天");
  const request = options.fetch || fetch, pause = options.pause || (ms => new Promise(resolve => setTimeout(resolve, ms)));
  const coverage = [], items = new Map();
  const get = async url => {
    await pause(2000);
    const response = await request(url, { signal: AbortSignal.timeout(45000), redirect: 'error', headers: { Accept: 'text/html,application/json', 'User-Agent': 'FMCG-Workbench/1.0' } });
    if (!response.ok) throw new Error(sourceName + " HTTP " + response.status + (response.status === 429 ? '，停止本次采集，请稍后重试' : ''));
    return response;
  };
  try {
    for (const group of groups) {
      const html = await (await get(base + group.path)).text();
      const feed = getFeed(html, group);
      const seen = new Set(), seenIds = new Set(), offsets = new Set();
      const detail = { name: group.name, listUrl: base + group.path, pages: [], matchedCount: 0, complete: false };
      coverage.push(detail);
      let offset = 0, lastDate = Infinity, reachedDateBoundary = false;
      for (let page = 1; page <= 200; page++) {
        if (offsets.has(offset)) throw new Error(sourceName + " 分页偏移重复");
        offsets.add(offset);
        let data = feed.pages.get(offset);
        if (!data) {
          const url = new URL('/pf/api/v3/content/fetch/' + feed.source, base);
          url.searchParams.set('query', JSON.stringify({ ...feed.query, feedOffset: offset }));
          url.searchParams.set('_website', website);
          data = await (await get(url.href)).json();
        }
        if (!Array.isArray(data?.content_elements) || !Number.isSafeInteger(data.count) || data.count < 0 || data.content_elements.length > 50) throw new Error(sourceName + " 分页接口结构异常");
        const rows = data.content_elements;
        if (!rows.length && offset < data.count) throw new Error(sourceName + " 文章列表意外为空");
        if (rows.length !== Math.min(50, Math.max(0, data.count - offset))) throw new Error(sourceName + " 分页条目数量不完整");
        let matched = 0;
        for (const row of rows) {
          if (!feed.query.includeSubtypes.split(',').includes(row.subtype)) throw new Error(sourceName + " 返回了范围外的内容类型");
          const item = normalizeItem(row), timestamp = Date.parse(row.first_publish_date);
          if (timestamp > lastDate) throw new Error(sourceName + " 日期排序异常，不能确认近两天覆盖完整");
          lastDate = timestamp;
          if (seen.has(item.link) || seenIds.has(row._id)) throw new Error(sourceName + " 分页文章重复");
          seen.add(item.link); seenIds.add(row._id);
          if (item.publishDate < from) reachedDateBoundary = true;
          if (item.publishDate < from || item.publishDate > to) continue;
          matched++; detail.matchedCount++;
          const existing = items.get(item.link);
          if (existing) { if (existing.title !== item.title || existing.publishDate !== item.publishDate) throw new Error(sourceName + " 栏目间文章数据不一致"); existing.categories.push(group.name); }
          else items.set(item.link, { ...item, categories: [group.name] });
        }
        detail.pages.push({ page, offset, count: rows.length, matched, firstDate: rows.length ? publishedDay(rows[0].first_publish_date) : null, lastDate: rows.length ? publishedDay(rows.at(-1).first_publish_date) : null });
        options.onProgress?.({ name: group.name, ...detail.pages.at(-1) });
        const next = data.next;
        if (next !== false && next !== null && next !== undefined && next !== 0 && (!Number.isSafeInteger(next) || next !== offset + rows.length)) throw new Error(sourceName + " 下一页偏移异常");
        const exhausted = next === false || next === null || next === undefined || next === 0 || seen.size >= data.count;
        // Optional full second-page check uses the publisher's prefetched next page.
        if (exhausted || (reachedDateBoundary && (!options.verifyPagination || page >= 2))) { detail.complete = true; break; }
        if (page === 200) throw new Error(sourceName + " 超过分页上限，本次不入库");
        offset = next;
      }
    }
    const result = { from, to, timezone, complete: coverage.length === groups.length && coverage.every(g => g.complete), items: [...items.values()], coverage, failures: [] };
    if (options.audit !== false) { fs.mkdirSync(auditDir, { recursive: true }); fs.writeFileSync(path.join(auditDir, `${from}_${to}.json`), JSON.stringify(result, null, 2)); }
    return result;
  } catch (error) {
    const result = { from, to, timezone, complete: false, items: [], coverage, failures: [error.message] };
    if (options.audit !== false) { fs.mkdirSync(auditDir, { recursive: true }); fs.writeFileSync(path.join(auditDir, `${from}_${to}.json`), JSON.stringify(result, null, 2)); }
    return result;
  }
}

return { run, today, validateDate, shiftDay, publishedDay, normalizeItem, assignedJson, getFeed, groups };
}
module.exports = { createCollector };
