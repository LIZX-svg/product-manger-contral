import { load } from 'cheerio';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium, type Browser, type Page } from 'playwright-core';
import type { CollectedItem } from './feed.collector';

export const NOSH_PRESS_ID = 'nosh_com';
export const NOSH_PRESS_NAME = 'NOSH 新闻稿';
export const NOSH_PRESS_URL = 'https://www.nosh.com/pr';
const base = new URL(NOSH_PRESS_URL);
const dateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
});
const maxArchiveMonths = 3;
const detailPattern = /^\/pr\/(\d{4})\/(\d{2})\/(\d{2})\/[a-z0-9-]+\/?$/i;

class AccessRestricted extends Error {}
const verificationTitle = /just a moment|请稍候/i;

async function openPage(page: Page, url: string): Promise<void> {
  const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 22000 });
  const status = response?.status();
  if (status === 403 || status === 429 || verificationTitle.test(await page.title())) {
    throw new AccessRestricted('NOSH 网站限制访问（HTTP ' + (status ?? '未知') + '）');
  }
  if (!response?.ok()) throw new Error('NOSH 页面访问失败：HTTP ' + (status ?? '无响应'));
  const final = new URL(page.url());
  if (final.origin !== base.origin || final.pathname.replace(/\/$/, '') !== new URL(url).pathname.replace(/\/$/, '')) {
    throw new Error('NOSH 页面跳转到所选范围之外');
  }
}

function parseListing(html: string) {
  const $ = load(html);
  const heading = $('h2').filter((_, el) => $(el).text().trim() === 'All Press Releases');
  const table = heading.next('table.table-listings:not(.table-featured-listings)');
  const rows = table.find('tbody tr');
  if (heading.length !== 1 || table.length !== 1 || !rows.length) {
    throw new Error('NOSH All Press Releases 主列表结构异常');
  }

  let lastDay = '9999-12-31';
  return rows.toArray().map(row => {
    const anchor = $(row).find('td.listing-content-col a.listing-title[href]');
    const url = new URL(anchor.attr('href') ?? '', base);
    const parts = url.pathname.match(detailPattern);
    const label = $(row).find('td.listing-info-col').text().trim().match(/^Posted\s+(\d{1,2})\/(\d{1,2})$/i);
    const title = anchor.text().replace(/\s+/g, ' ').trim();
    if (anchor.length !== 1 || url.origin !== base.origin || !parts || !label || !title) {
      throw new Error('NOSH 新闻稿的标题、链接或 Posted 日期异常');
    }
    // The URL date can differ from the Posted date. Use the displayed month/day
    // and infer its year from the nearest valid date around the URL date.
    const urlDate = Date.parse(parts.slice(1, 4).join('-') + 'T00:00:00Z');
    const year = Number(parts[1]);
    const monthDay = label[1].padStart(2, '0') + '-' + label[2].padStart(2, '0');
    const dates = [year, year - 1, year + 1].map(value => value + '-' + monthDay)
      .map(value => ({ value, date: new Date(value + 'T00:00:00Z') }))
      .filter(({ value, date }) => Number.isFinite(date.getTime()) && date.toISOString().startsWith(value))
      .sort((a, b) => Math.abs(a.date.getTime() - urlDate) - Math.abs(b.date.getTime() - urlDate));
    const publishDate = dates[0]?.value;
    if (!publishDate || !Number.isFinite(urlDate) || publishDate > lastDay) {
      throw new Error('NOSH 新闻稿列表未按有效 Posted 日期倒序排列');
    }
    lastDay = publishDate;
    const link = url.origin + url.pathname.replace(/\/$/, '');
    return { title, link, publishDate, sourceName: NOSH_PRESS_NAME, rawFingerprint: link, summary: '' };
  });
}

async function launchBrowser(): Promise<Browser> {
  // NOSH serves its public press wire in the normal desktop browser.
  const executablePath = process.env.SOCIAL_BROWSER_EXECUTABLE;
  if (executablePath) return chromium.launch({ executablePath, headless: false });
  for (const channel of ['msedge', 'chrome']) {
    try { return await chromium.launch({ channel, headless: false }); } catch { /* Try the next installed browser. */ }
  }
  throw new Error('NOSH 新闻稿采集需要可打开 Microsoft Edge 或 Chrome 的桌面环境');
}

export async function fetchNoshPressReleases(
  lookbackDays = 2,
  range?: { from: string; to: string },
  includeBody = true,
): Promise<CollectedItem[]> {
  const today = dateFormatter.format(new Date());
  const to = range?.to ?? today;
  const from = range?.from ?? new Date(Date.parse(today + 'T00:00:00Z') -
    (lookbackDays - 1) * 86400000).toISOString().slice(0, 10);
  if (from > to) return [];

  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();
    await openPage(page, NOSH_PRESS_URL);
    const latest = parseListing(await page.content());
    const items = new Map<string, { item: CollectedItem; listingUrl: string }>();
    const addMatches = (rows: typeof latest, listingUrl: string) => {
      for (const item of rows) {
        if (item.publishDate >= from && item.publishDate <= to && !items.has(item.link)) {
          items.set(item.link, { item, listingUrl });
        }
      }
    };
    addMatches(latest, NOSH_PRESS_URL);

    const oldest = latest[latest.length - 1].publishDate;
    if (oldest >= from) {
      const month = new Date(oldest.slice(0, 7) + '-01T00:00:00Z');
      for (let count = 0; count < maxArchiveMonths; count++) {
        const monthKey = month.toISOString().slice(0, 7);
        if (monthKey < from.slice(0, 7)) break;
        await delay(1250);
        const listingUrl = NOSH_PRESS_URL + '/' + monthKey.replace('-', '/');
        await openPage(page, listingUrl);
        const rows = parseListing(await page.content());
        if (rows.some(item => !item.publishDate.startsWith(monthKey))) {
          throw new Error('NOSH 月份归档返回了所选月份以外的新闻稿');
        }
        addMatches(rows, listingUrl);
        month.setUTCMonth(month.getUTCMonth() - 1);
        if (count === maxArchiveMonths - 1 && month.toISOString().slice(0, 7) >= from.slice(0, 7)) {
          throw new Error('NOSH 新闻稿达到月归档回查上限，请缩短日期范围');
        }
      }
    }

    const ordered = [...items.values()].sort((a, b) => (b.item.publishDate ?? '').localeCompare(a.item.publishDate ?? ''));
    if (!includeBody) return ordered.map(({ item }) => item);

    let detailAccessRestricted = false;
    for (const { item, listingUrl } of ordered) {
      if (detailAccessRestricted) {
        item.bodyFetchFailed = true;
        continue;
      }
      try {
        await delay(1250);
        if (page.url() !== listingUrl) {
          await page.goBack({ waitUntil: 'domcontentloaded', timeout: 15000 });
          if (page.url() !== listingUrl) await openPage(page, listingUrl);
        }
        const articleUrl = new URL(item.link);
        const selector = 'h2 + table.table-listings:not(.table-featured-listings) a.listing-title';
        const link = page.locator(selector).and(page.locator(
          'a[href=' + JSON.stringify(articleUrl.pathname) + '], a[href=' + JSON.stringify(item.link) + ']',
        ));
        await link.click({ timeout: 10000 });
        await page.waitForURL(url => url.origin === articleUrl.origin && url.pathname === articleUrl.pathname,
          { waitUntil: 'domcontentloaded', timeout: 12000 });
        const article = page.locator('article.content');
        await article.waitFor({ state: 'visible', timeout: 8000 });
        const paragraphs = await article.locator('p:visible').allTextContents();
        const text = paragraphs.map(line => line.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
        if (!text || /subscribe to continue reading|sign in to continue reading/i.test(text)) {
          item.bodyFetchFailed = true;
          continue;
        }
        item.articleBody = text;
        item.summary = text.slice(0, 500);
      } catch (error) {
        item.bodyFetchFailed = true;
        detailAccessRestricted = error instanceof AccessRestricted || verificationTitle.test(await page.title().catch(() => ''));
      }
    }
    return ordered.map(({ item }) => item);
  } finally {
    await browser.close();
  }
}
