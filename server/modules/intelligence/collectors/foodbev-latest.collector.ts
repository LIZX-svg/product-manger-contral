import { load } from 'cheerio';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium, type Browser, type Page } from 'playwright-core';
import type { CollectedItem } from './feed.collector';

export const FOODBEV_SOURCE_ID = 'foodbev_com';
export const FOODBEV_SOURCE_NAME = 'FoodBev';
export const FOODBEV_LATEST_URL = 'https://www.foodbev.com/latest-news';
const base = new URL(FOODBEV_LATEST_URL);
const london = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit',
});
const pager = '[data-hook="pagination.root"]';
const currentPageLabel = '[data-hook="pagination.current-page.aria-label"]';
const nextButton = '[data-hook="pagination.navigation-button.next"]';
const articleCards = '.wixui-repeater__item:has(a[href*="/news/"])';
const firstArticleLink = 'main ' + articleCards + ' a[href*="/news/"]';
const maxPages = 100;
const months = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

function articleDate(label: string): string | null {
  const match = label.match(/^(\d{1,2}) ([A-Za-z]+) (\d{4})$/);
  if (!match) return null;
  const month = months.indexOf(match[2]) + 1;
  if (!month) return null;
  const date = `${match[3]}-${String(month).padStart(2, '0')}-${match[1].padStart(2, '0')}`;
  const stamp = new Date(date + 'T00:00:00Z');
  return Number.isFinite(stamp.getTime()) && stamp.toISOString().startsWith(date) ? date : null;
}

function parseListing(html: string, expectedPage: number) {
  const $ = load(html);
  const main = $('main').has(pager);
  const cards = main.find(articleCards);
  const next = main.find(nextButton);
  if (main.length !== 1 || main.find(pager).length !== 1 || next.length !== 1 || cards.length === 0 ||
      main.find(currentPageLabel).text().trim() !== 'Page ' + expectedPage) {
    throw new Error('FoodBev Latest news 主列表或分页结构异常');
  }
  const items = cards.toArray().map(card => {
    const block = $(card);
    const links = new Set(block.find('a[href*="/news/"]').toArray().map(link => {
      const url = new URL($(link).attr('href')!, base);
      if (url.origin !== base.origin || !/^\/news\/[^/]+\/?$/.test(url.pathname)) {
        throw new Error('FoodBev Latest news 列表出现无效文章链接');
      }
      return url.origin + url.pathname.replace(/\/$/, '');
    }));
    const heading = block.find('.wixui-rich-text h5');
    const title = heading.text().replace(/\s+/g, ' ').trim();
    const paragraphs = block.find('.wixui-rich-text p').toArray().map(el => $(el).text().replace(/\s+/g, ' ').trim());
    const dates = paragraphs.map(articleDate).filter((value): value is string => value !== null);
    if (links.size !== 1 || heading.length !== 1 || !title || dates.length !== 1) {
      throw new Error('FoodBev Latest news 条目的标题、链接或发布日期异常');
    }
    const link = [...links][0];
    const summary = paragraphs.filter(paragraph => paragraph && !articleDate(paragraph)).join(' ');
    return { title, link, summary, publishDate: dates[0], sourceName: FOODBEV_SOURCE_NAME, rawFingerprint: link };
  });
  return { items, hasNext: !next.is('[disabled], [aria-disabled="true"]') };
}

async function launchBrowser(): Promise<Browser> {
  const executablePath = process.env.SOCIAL_BROWSER_EXECUTABLE;
  if (executablePath) return chromium.launch({ executablePath, headless: true });
  for (const channel of ['msedge', 'chrome']) {
    try { return await chromium.launch({ channel, headless: true }); } catch { /* Try the next installed browser. */ }
  }
  throw new Error('FoodBev 分页需要本机 Microsoft Edge 或 Chrome');
}

export async function fetchFoodBevLatest(
  lookbackDays = 2,
  range?: { from: string; to: string },
): Promise<CollectedItem[]> {
  const today = london.format(new Date());
  const to = range?.to ?? today;
  const from = range?.from ?? new Date(Date.parse(today + 'T00:00:00Z') -
    (lookbackDays - 1) * 86400000).toISOString().slice(0, 10);
  if (from > to) return [];

  const response = await fetch(base, { signal: AbortSignal.timeout(20000), redirect: 'error' });
  if (!response.ok) throw new Error('FoodBev Latest news HTTP ' + response.status);
  let parsed = parseListing(await response.text(), 1);

  let browser: Browser | undefined;
  let page: Page | undefined;
  const items: CollectedItem[] = [];
  const seen = new Set<string>();
  let lastDate = '9999-12-31';
  try {
    for (let number = 1; number <= maxPages; number++) {
      let older = false;
      for (const item of parsed.items) {
        if (seen.has(item.link) || item.publishDate > lastDate) {
          throw new Error('FoodBev Latest news 分页重复或未按发布日期倒序排列');
        }
        lastDate = item.publishDate;
        seen.add(item.link);
        if (lastDate < from) older = true;
        else if (lastDate <= to) items.push(item);
      }
      if (older || !parsed.hasNext) return items;
      if (number === maxPages) break;

      if (!page) {
        browser = await launchBrowser();
        page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
        await page.route('**/*', route => ['image', 'media', 'font'].includes(route.request().resourceType()) ?
          route.abort() : route.continue());
        const first = await page.goto(base.href, { waitUntil: 'load', timeout: 25000 });
        if (!first?.ok() || page.url() !== base.href) throw new Error('FoodBev Latest news 分页无法打开');
        // The static Next button is rendered before the site's paginator attaches its handlers.
        await delay(6500);
        const browserFirst = parseListing(await page.content(), 1);
        if (browserFirst.items.length !== parsed.items.length ||
            browserFirst.items.some((item, index) => item.link !== parsed.items[index]?.link)) {
          throw new Error('FoodBev Latest news 列表在采集中更新，请重试');
        }
      }

      const firstArticle = page.locator(firstArticleLink).first();
      const firstLink = await firstArticle.getAttribute('href');
      if (!firstLink) throw new Error('FoodBev 当前页缺少文章链接');
      await page.locator('main ' + nextButton).click({ timeout: 12000 });
      await page.locator(currentPageLabel).filter({ hasText: new RegExp('^Page ' + (number + 1) + '$') })
        .waitFor({ state: 'attached', timeout: 20000 });
      await firstArticle.and(page.locator('a:not([href=' + JSON.stringify(firstLink) + '])'))
        .waitFor({ state: 'attached', timeout: 20000 });
      if (page.url() !== base.href) throw new Error('FoodBev 分页已离开 Latest news 栏目');
      parsed = parseListing(await page.content(), number + 1);
    }
    throw new Error('FoodBev Latest news 达到回查分页上限，请缩短日期范围');
  } finally {
    await browser?.close();
  }
}
