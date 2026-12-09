const { days: lookbackDays } = require('./website-lookback.cjs');
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const cheerio = require('cheerio');
const base = 'https://www.fooddive.com';
const timezone = 'America/New_York';
const auditDir = path.join(__dirname, '..', 'runtime', 'fooddive-rpa');
const cacheFile = path.join(auditDir, 'publication-dates.json');
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
function validateDate(day) {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(Date.parse(day + 'T00:00:00Z')) || new Date(day + 'T00:00:00Z').toISOString().slice(0, 10) !== day) throw new Error('Food Dive 日期须为有效 YYYY-MM-DD');
  return day;
}
const shiftDay = (day, n) => new Date(Date.parse(validateDate(day) + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
function articleUrl(value) {
  const url = new URL(value, base);
  if (url.origin !== base || url.username || url.password || !/^\/(?:news|spons)\/[^/]+\/\d+\/$/.test(url.pathname)) throw new Error('THE LATEST 文章链接不在本站文章范围内');
  url.hash = ''; url.search = '';
  return url;
}
function parseList(html, page = 1) {
  const $ = cheerio.load(html), sections = $('.dash-feed');
  if (sections.length !== 1 || (page === 1 && sections.find('h2').first().text().trim().toLowerCase() !== 'the latest')) throw new Error('Food Dive THE LATEST 栏目结构未匹配');
  const section = sections.first();
  const rows = [];
  for (const el of section.find('ul.feed > li.feed__item').toArray()) {
    const item = $(el), link = item.find('h3.feed__title a');
    if (!link.length) {
      if (item.hasClass('feed-item-ad')) continue;
      throw new Error('THE LATEST 出现无法识别的列表项');
    }
    if (link.length !== 1 || !link.attr('href')) throw new Error('文章标题或链接不唯一');
    const title = link.text().replace(/\s+/g, ' ').trim();
    if (!title) throw new Error('文章标题为空');
    const url = articleUrl(link.attr('href'));
    rows.push({ title, link: url.href, summary: item.find('.feed__description').text().replace(/\s+/g, ' ').trim(), sponsored: url.pathname.startsWith('/spons/'), id: url.pathname.match(/\/(\d+)\/$/)[1] });
  }
  if (!rows.length || rows.length > 50) throw new Error('THE LATEST 文章列表为空或格式变化');
  const links = [...new Set(section.find('a.button[href]').toArray().filter(el => /^(?:more stories|next)$/i.test($(el).text().trim())).map(el => new URL($(el).attr('href'), base + '/').href))];
  if (links.length > 1) throw new Error('更多文章分页链接不唯一');
  let next = null;
  if (links.length) {
    const url = new URL(links[0]);
    // _sp is the site's transient analytics parameter. It is not sent on pagination.
    if (url.origin !== base || url.pathname !== '/' || url.username || url.password || url.hash || url.searchParams.getAll('page').length !== 1 || url.searchParams.get('page') !== String(page + 1) || [...url.searchParams.keys()].some(k => !['page', '_sp'].includes(k))) throw new Error('更多文章链接超出首页分页范围');
    next = base + '/?page=' + (page + 1);
  }
  return { rows, next };
}
function parsePublication(html, expectedLink, expectedTitle) {
  const $ = cheerio.load(html);
  const url = articleUrl(expectedLink);
  const canonical = $('link[rel="canonical"]').attr('href');
  // Syndicated Dive articles may declare another Dive publication as canonical.
  // Keep and fetch only the link actually present inside Food Dive's feed.
  if (!canonical) throw new Error('详情页缺少原文链接信息');
  const canonicalUrl = new URL(canonical);
  const expectedId = url.pathname.match(/\/(\d+)\/$/)[1];
  const sameArticleId = canonicalUrl.origin === base && new RegExp('^/(?:news|spons)/[^/]+/' + expectedId + '/$').test(canonicalUrl.pathname);
  const syndicatedSlug = canonicalUrl.hostname.endsWith('dive.com') && /^\/(?:news|spons)\/[^/]+\/\d+\/$/.test(canonicalUrl.pathname) && canonicalUrl.pathname.split('/')[2].toLowerCase() === url.pathname.split('/')[2].toLowerCase();
  if (canonicalUrl.protocol !== 'https:' || canonicalUrl.username || canonicalUrl.password || (!sameArticleId && !syndicatedSlug)) throw new Error('详情页与列表原文不一致');
  if (expectedTitle && $('meta[property="og:title"]').attr('content')?.replace(/\s+/g, ' ').trim() !== expectedTitle) throw new Error('详情页与列表标题不一致');
  const published = validateDate($('meta[name="date"]').attr('content'));
  const sailthru = $('meta[name="sailthru.date"]').attr('content');
  if (!sailthru || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(sailthru) || sailthru.slice(0, 10) !== published) throw new Error('详情页发布日期字段不一致');
  const dates = [];
  const visit = value => {
    if (!value || typeof value !== 'object') return;
    if (value.datePublished && (value['@type'] === 'NewsArticle' || value['@type'] === 'Article')) dates.push(value.datePublished);
    if (Array.isArray(value)) value.forEach(visit);
    else if (value['@graph']) visit(value['@graph']);
  };
  for (const el of $('script[type="application/ld+json"]').toArray()) {
    try { visit(JSON.parse($(el).text())); } catch { throw new Error('详情页公开结构化元数据解析失败'); }
  }
  if (!dates.length || dates.some(d => typeof d !== 'string' || d.slice(0, 10) !== published)) throw new Error('详情页 JSON-LD 原始发布日期不一致');
  return published;
}
async function run(options = {}) {
  const to = validateDate(options.to || today()), from = validateDate(options.from || shiftDay(to, 1 - lookbackDays(options.lookbackDays)));
  if (from > to || to > today() || Date.parse(to) - Date.parse(from) > 31 * 86400000) throw new Error('Food Dive 采集范围须为过去或当天，且不超过 32 天');
  const request = options.fetch || fetch, pause = options.pause || (ms => new Promise(resolve => setTimeout(resolve, ms)));
  const items = new Map(), seenIds = new Set();
  const coverage = { listUrl: base + '/', section: 'THE LATEST', pages: [], checkedArticles: [], complete: false };
  let cache = {};
  if (options.audit !== false && fs.existsSync(cacheFile)) cache = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
  const get = async url => {
    await pause(1500);
    const response = await request(url, { signal: AbortSignal.timeout(45000), redirect: 'error', headers: { Accept: 'text/html', 'User-Agent': 'FMCG-Workbench/1.0' } });
    if (!response.ok) throw new Error('Food Dive HTTP ' + response.status + '，本次停止采集');
    return response.text();
  };
  try {
    let next = base + '/';
    for (let page = 1; page <= 100; page++) {
      const parsed = parseList(await get(next), page);
      let matched = 0, editorial = 0, recentEditorial = 0;
      const days = [];
      for (const row of parsed.rows) {
        if (seenIds.has(row.id)) {
          if (row.sponsored) continue; // Sponsored placements may repeat across pages.
          throw new Error('THE LATEST 普通文章分页重复');
        }
        seenIds.add(row.id);
        let day;
        const cached = cache[row.link];
        if (cached && typeof cached.checkedAt === 'number' && Date.now() - cached.checkedAt < 6 * 3600000) day = validateDate(cached.day);
        else {
          day = parsePublication(await get(row.link), row.link, row.title);
          cache[row.link] = { day, checkedAt: Date.now() };
        }
        days.push(day);
        if (!row.sponsored) { editorial++; if (day >= from) recentEditorial++; }
        coverage.checkedArticles.push({ title: row.title, link: row.link, publishDate: day, sponsored: row.sponsored });
        if (day < from || day > to) continue;
        matched++;
        items.set(row.link, { title: row.title, summary: row.summary, link: row.link, publishDate: day, sourceName: 'Food Dive', rawFingerprint: row.link });
      }
      const entry = { page, count: parsed.rows.length, matched, editorial, newestDate: days.length ? days.sort().at(-1) : null, oldestDate: days.length ? days[0] : null };
      coverage.pages.push(entry); options.onProgress?.(entry);
      if (!editorial) throw new Error('THE LATEST 未找到普通文章，无法确认日期覆盖');
      // Check the entire page: sponsored placements and updated stories need not
      // appear in strict publication-date order. Do not stop at the first old row.
      if (!parsed.next || (recentEditorial === 0 && (!options.verifyPagination || page >= 2))) { coverage.complete = true; break; }
      if (page === 100) throw new Error('Food Dive 超过分页上限，本次不入库');
      next = parsed.next;
    }
    const result = { from, to, timezone, complete: coverage.complete, items: [...items.values()], coverage, failures: [] };
    if (options.audit !== false) {
      fs.mkdirSync(auditDir, { recursive: true });
      fs.writeFileSync(cacheFile, JSON.stringify(cache));
      fs.writeFileSync(path.join(auditDir, `${from}_${to}${options.verifyPagination ? '-pagination' : ''}.json`), JSON.stringify(result, null, 2));
    }
    return result;
  } catch (error) {
    const result = { from, to, timezone, complete: false, items: [], coverage, failures: [error.message] };
    if (options.audit !== false) {
      fs.mkdirSync(auditDir, { recursive: true });
      fs.writeFileSync(cacheFile, JSON.stringify(cache));
      fs.writeFileSync(path.join(auditDir, `${from}_${to}-failed.json`), JSON.stringify(result, null, 2));
    }
    return result;
  }
}
if (require.main === module) {
  const arg = name => process.argv.find(v => v.startsWith(`--${name}=`))?.split('=')[1];
  run({ from: arg('from'), to: arg('to'), verifyPagination: process.argv.includes('--verify-pagination'), onProgress: p => console.error(JSON.stringify(p)) }).then(r => { console.log(JSON.stringify(r, null, 2)); if (!r.complete) process.exitCode = 2; }).catch(error => { console.error(error.message); process.exitCode = 1; });
}
module.exports = { run, today, validateDate, shiftDay, parseList, parsePublication };
