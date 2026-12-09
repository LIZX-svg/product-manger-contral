const { days: lookbackDays } = require('./website-lookback.cjs');
'use strict';
const { chromium } = require('playwright-core');
const fs = require('node:fs');
const path = require('node:path');
const auditDir = path.join(__dirname, '..', 'runtime', 'candy-rpa');
const cooldownFile = path.join(auditDir, 'cooldown.json');
const base = 'https://www.snackandbakery.com';
const zone = 'America/New_York';
const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' });
const today = () => dayFormat.format(new Date());
function validateDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || new Date(date + 'T00:00:00Z').toISOString().slice(0, 10) !== date || date > today()) {
    throw new Error('采集日期必须为有效且不晚于网站当天的 YYYY-MM-DD 日期');
  }
  return date;
}
function publishedDay(value) {
  if (!/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value || '') || !Number.isFinite(Date.parse(value))) {
    throw new Error('文章缺少可验证的发布日期');
  }
  // Keep the publisher's calendar date; do not shift US dates into the next day.
  return dayFormat.format(new Date(value));
}
async function run(options = {}) {
  const date = validateDate(options.date || options.to || today());
  const from = options.from || (options.date ? date : new Date(Date.parse(date + 'T00:00:00Z') - (lookbackDays(options.lookbackDays) - 1) * 86400000).toISOString().slice(0, 10));
  fs.mkdirSync(auditDir, { recursive: true });
  if (fs.existsSync(cooldownFile)) {
    const cooldown = JSON.parse(fs.readFileSync(cooldownFile, 'utf8'));
    if (Date.now() < cooldown.until) throw new Error('HTTP 429 冷却中，请于 ' + new Date(cooldown.until).toISOString() + ' 后重试');
  }
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const items = new Map(), coverage = { categories: [], pages: {}, paginationVerified: false };
  const failures = [];
  let blocked = false;
  try {
    const page = await browser.newPage({ locale: 'en-US', timezoneId: zone });
    page.on('response', response => {
      if (new URL(response.url()).hostname === 'www.snackandbakery.com' && [403, 429].includes(response.status())) {
        blocked = true;
        if (response.status() === 429) {
          const header = response.headers()['retry-after'];
          const waitUntil = /^\d+$/.test(header || '') ? Date.now() + Number(header) * 1000 : Date.parse(header || '');
          fs.writeFileSync(cooldownFile, JSON.stringify({ until: Math.max(Date.now() + 300_000, waitUntil || 0) }));
        }
      }
    });
    const visit = async url => {
      if (blocked) throw new Error('网站返回 403/429，停止本次自动采集');
      const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
      if (!response?.ok()) throw new Error('网站返回 HTTP ' + response?.status());
      if (new URL(page.url()).hostname !== 'www.snackandbakery.com') throw new Error('页面被重定向到站外');
      if (blocked) throw new Error('网站返回 403/429，停止本次自动采集');
    };
    await visit(base + '/candy-industry/');
    await page.locator('nav a[href^="/topics/"]').first().waitFor({ timeout: 20000 });
    const categories = await page.locator('nav a[href^="/topics/"]').evaluateAll(links =>
      [...new Map(links.map(a => [a.getAttribute('href'), { name: a.textContent.trim(), href: a.getAttribute('href') }])).values()]);
    if (categories.length < 5 || !categories.some(c => /13419/.test(c.href))) throw new Error('Candy Industry 栏目导航未完整加载');
    for (const [index, category] of categories.entries()) {
      coverage.categories.push(category.name);
      const seenPages = new Set();
      let url = base + category.href.replace('/topics/', '/articles/topic/');
      try {
        for (let n = 1; n <= 50; n++) {
          if (seenPages.has(url)) throw new Error('分页链接重复');
          seenPages.add(url);
          await visit(url);
          await page.locator('h1').first().waitFor({ timeout: 15000 });
          const list = page.locator('article.article-summary');
          await list.first().waitFor({ timeout: 15000 });
          const rows = await list.evaluateAll(els => els.map(el => ({
            title: el.querySelector('.article-summary__headline a')?.textContent.trim() || '',
            link: el.querySelector('.article-summary__headline a')?.href || '',
            summary: [el.querySelector('.article-summary__sub-headline')?.textContent.trim(), el.querySelector('.article-summary__teaser')?.textContent.trim()].filter(Boolean).join('\n'),
            timestamp: el.querySelector('time[datetime]')?.getAttribute('datetime') || '',
          })));
          if (!rows.length) throw new Error('文章列表为空');
          coverage.pages[category.name] = n;
          options.onProgress?.({ category: category.name, page: n });
          if (n > 1) coverage.paginationVerified = true;
          let olderPage = true;
          for (const row of rows) {
            const link = new URL(row.link);
            if (link.hostname !== 'www.snackandbakery.com' || !/^(?:\/articles\/\d+-|\/blogs\/17-candy-industry-blog\/post\/\d+-)/.test(link.pathname) || !row.title) throw new Error('文章标题或链接异常');
            const day = publishedDay(row.timestamp);
            if (day >= from) olderPage = false;
            if (day < from || day > date) continue;
            const previous = items.get(link.pathname);
            if (previous) { if (!previous.categories.includes(category.name)) previous.categories.push(category.name); }
            else items.set(link.pathname, {
              title: row.title, summary: row.summary, link: link.origin + link.pathname,
              publishDate: day, sourceName: 'Candy Industry', rawFingerprint: link.origin + link.pathname,
              categories: [category.name],
            });
          }
          const next = await page.locator('a').evaluateAll(links => links.find(a => a.textContent.trim() === 'Next')?.href || null);
          if (!next || (olderPage && (index !== 0 || n >= 2))) break;
          const nextUrl = new URL(next);
          if (nextUrl.origin !== base || nextUrl.pathname !== new URL(url).pathname || Number(nextUrl.searchParams.get('page')) !== n + 1) throw new Error('下一页链接异常');
          if (n === 50) throw new Error('超过 50 页，不能确认完整覆盖');
          url = nextUrl.href;
          await new Promise(resolve => setTimeout(resolve, 6000));
        }
      } catch (error) { failures.push(category.name + '：' + error.message); }
      if (blocked) break;
      await new Promise(resolve => setTimeout(resolve, 6000));
    }
    if (coverage.categories.length !== categories.length) failures.push('部分栏目未检查');
    const result = { date, from, timezone: zone, complete: failures.length === 0, items: [...items.values()], coverage, failures };
    fs.writeFileSync(path.join(auditDir, date + '.json'), JSON.stringify(result, null, 2));
    return result;
  } finally { await browser.close(); }
}
if (require.main === module) {
  const date = process.argv.find(arg => arg.startsWith('--date='))?.slice(7);
  run({ date }).then(result => { console.log(JSON.stringify(result, null, 2)); if (!result.complete) process.exitCode = 2; })
    .catch(error => { console.error(error.message); process.exitCode = 1; });
}
module.exports = { run, publishedDay, validateDate, today };
