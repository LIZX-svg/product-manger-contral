'use strict';
const cheerio = require('cheerio');
const { days: lookbackDays } = require('./website-lookback.cjs');

const base = 'https://www.foodanddrinkbusiness.com.au';
const sourceName = 'Food & Drink Business';
const host = new URL(base).hostname;
const months = 'January February March April May June July August September October November December'.toLowerCase().split(' ');
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Sydney', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const shift = (day, offset) => new Date(Date.parse(day + 'T00:00:00Z') + offset * 86400000).toISOString().slice(0, 10);
const clean = value => (value || '').replace(/\s+/g, ' ').trim();

function publicationDay(value) {
  const text = clean(value);
  const iso = /^(\d{4}-\d{2}-\d{2})(?:T\d{2}:\d{2}.*)?$/.exec(text);
  const english = /^(\d{1,2}) ([a-z]+) (\d{4})$/i.exec(text);
  let day = iso?.[1];
  if (english) {
    const label = english[2].toLowerCase();
    const month = months.findIndex(name => name === label || name.slice(0, 3) === label);
    if (month >= 0) day = english[3] + '-' + String(month + 1).padStart(2, '0') + '-' + english[1].padStart(2, '0');
  }
  if (!day) return undefined;
  const date = new Date(day + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day ? day : undefined;
}

function readUrl(value) {
  try { return value?.trim() ? new URL(value, base) : null; } catch { return null; }
}

function newsLink(url) {
  if (url?.hostname !== host || url.port || !['https:', 'http:'].includes(url.protocol) || url.username || url.password || !/^\/news\/[^/]+\/?$/.test(url.pathname)) return;
  if (/^\/news\/(?:latestNews|page-\d+)\/?$/i.test(url.pathname) || /%2f|%5c/i.test(url.pathname)) return;
  return base + url.pathname.replace(/\/$/, '');
}

function listDate($, card) {
  for (const element of card.find('time, .landing-card-date-alt, .landing-card-footer .text-hint, small.text-hint').toArray()) {
    const date = publicationDay($(element).attr('datetime')) || publicationDay($(element).text());
    if (date) return date;
  }
}

function parse(html, page) {
  const $ = cheerio.load(html);
  if (!/\bnews\b/i.test(clean($('h1.landing-heading').text()))) throw new Error('新闻栏目结构异常');
  const cards = $('.landing-card');
  if (!cards.length) throw new Error('新闻列表为空');
  const rows = [];
  function add(element, feature) {
    const card = $(element);
    const heading = card.find(feature ? 'h1, h2, h3' : '.landing-card-title h3, .landing-card-title h2').first();
    const anchors = [...heading.find('a[href]').toArray(), ...card.find('a.gallery-link[href], .landing-card-footer a[href]').toArray(),
      ...card.find('p a[href]').filter((_, anchor) => /^read more$/i.test(clean($(anchor).text()))).toArray()];
    const urls = anchors.map(anchor => readUrl($(anchor).attr('href'))).filter(Boolean);
    // Cross-promotions link to another publisher or to a non-news section.
    const link = urls.map(newsLink).find(Boolean);
    if (!link) {
      if (urls.length && urls.every(url => ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password
        && (url.hostname !== host || !url.pathname.startsWith('/news/')))) return;
      throw new Error('新闻第 ' + page + ' 页有卡片缺少本站原文链接');
    }
    const title = clean(heading.text()) || clean(card.find('img[alt]').first().attr('alt'));
    const paragraph = card.find('.landing-card-inner p, p').first().clone();
    paragraph.find('a').filter((_, link) => /^read more$/i.test(clean($(link).text()))).remove();
    rows.push({ title, link, summary: clean(paragraph.text()), publishDate: listDate($, card), sourceName, rawFingerprint: link });
  }
  if (page === 1) $('.landing-top .gallery-feature').each((_, el) => add(el, true));
  cards.each((_, el) => add(el, false));
  if (!rows.length) throw new Error('新闻第 ' + page + ' 页未识别到本站文章');

  const more = $('a').filter((_, element) => clean($(element).text()) === 'Load More');
  if (more.length > 1) throw new Error('分页链接异常');
  const href = more.attr('href');
  let next;
  if (href) {
    const url = readUrl(href);
    if (url?.origin !== base || url.pathname !== '/news' || url.searchParams.get('page') !== String(page + 1)) throw new Error('分页地址异常');
    next = url.href;
  }
  return { rows, next };
}

function parseArticle(html) {
  const $ = cheerio.load(html);
  const info = $('article.article .article-header .article-info').first();
  info.find('script, style').remove();
  const title = clean(info.find('h1').first().text());
  // The publisher displays a byline followed by the publication date.
  const bylineDate = info.text().match(/\|\s*(\d{1,2}\s+[a-z]+\s+\d{4})\b/i)?.[1];
  return { title, publishDate: listDate($, info) || publicationDay(bylineDate) };
}

async function run(options = {}) {
  const to = options.to || today();
  const from = options.from || shift(to, 1 - lookbackDays(options.lookbackDays));
  const request = options.fetch || fetch;
  const pause = options.pause || (ms => new Promise(resolve => setTimeout(resolve, ms)));
  const items = new Map();
  const pages = [];
  const read = async url => {
    const response = await request(url, { signal: AbortSignal.timeout(25000), redirect: 'error' });
    if (!response.ok) throw new Error('新闻页面 HTTP ' + response.status);
    return response.text();
  };
  let url = base + '/news';
  for (let page = 1; page <= 100; page++) {
    const { rows, next } = parse(await read(url), page);
    for (const row of rows) {
      if (!row.title || !row.publishDate) {
        await pause(1200);
        const article = parseArticle(await read(row.link));
        row.title ||= article.title;
        row.publishDate ||= article.publishDate;
        if (!row.title || !row.publishDate) throw new Error('新闻第 ' + page + ' 页有文章缺少标题或发布日期：' + new URL(row.link).pathname);
      }
      if (row.publishDate >= from && row.publishDate <= to && !items.has(row.link)) items.set(row.link, row);
    }
    pages.push({ page, count: rows.length, oldest: rows.map(row => row.publishDate).sort()[0] });
    if (!next || rows.every(row => row.publishDate < from)) return { from, to, items: [...items.values()], pages };
    url = next;
    await pause(1200);
  }
  throw new Error('分页超过上限');
}

module.exports = { run, parse };
if (require.main === module) {
  run().then(result => console.log(JSON.stringify(result, null, 2))).catch(error => { console.error(error.message); process.exitCode = 1; });
}
