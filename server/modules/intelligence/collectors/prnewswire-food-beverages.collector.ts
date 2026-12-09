import { load } from 'cheerio';
import { setTimeout as delay } from 'node:timers/promises';
import type { CollectedItem } from './feed.collector';

export const PRNEWSWIRE_FOOD_ID = 'prnewswire_food_beverages';
export const PRNEWSWIRE_FOOD_URL = 'https://www.prnewswire.com/news-releases/consumer-products-retail-latest-news/food-beverages-list/';
export const PRNEWSWIRE_FOOD_NAME = 'PR Newswire 食品饮料';
const listing = new URL(PRNEWSWIRE_FOOD_URL);
const easternTime = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
});
const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const maxPages = 200;

function isoDate(year: string, month: number, day: string): string | null {
  const date = `${year}-${String(month).padStart(2, '0')}-${day.padStart(2, '0')}`;
  const utc = new Date(date + 'T00:00:00Z');
  return Number.isFinite(utc.getTime()) && utc.toISOString().startsWith(date) ? date : null;
}

function releaseDate(label: string, calendarDate: string): string | null {
  const fullDate = label.match(/^([a-z]{3}) (\d{1,2}), (\d{4}), \d{1,2}:\d{2} ET$/i);
  if (fullDate) {
    return isoDate(fullDate[3], months.indexOf(fullDate[1].toLowerCase()) + 1, fullDate[2]);
  }

  // The list omits the date for today's releases, and its date picker displays
  // the site's current Eastern date, including on a cached copy of the page.
  const selected = calendarDate.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (selected && /^\d{1,2}:\d{2} ET$/.test(label)) {
    return isoDate(selected[3], Number(selected[1]), selected[2]);
  }
  return null;
}

export async function fetchPrNewswireFoodBeverages(
  lookbackDays = 2,
  range?: { from: string; to: string },
): Promise<CollectedItem[]> {
  const now = new Date();
  const to = range?.to ?? easternTime.format(now);
  const from = range?.from ?? new Date(Date.parse(to + 'T00:00:00Z') -
    (lookbackDays - 1) * 86400000).toISOString().slice(0, 10);
  if (from > to) return [];

  const items: CollectedItem[] = [];
  const seen = new Set<string>();
  let latestAllowedDate = '9999-12-31';
  let pageUrl = listing;
  for (let page = 1; page <= maxPages; page++) {
    const response = await fetch(pageUrl, { signal: AbortSignal.timeout(20000), redirect: 'error' });
    if (!response.ok) throw new Error('PR Newswire 食品饮料 HTTP ' + response.status);

    const $ = load(await response.text());
    const heading = $('h2.section-header').filter((_, el) => $(el).text().trim() === 'Latest');
    const latest = heading.parent('.card-list');
    const cards = latest.find('a.newsreleaseconsolidatelink');
    if (heading.length !== 1 || latest.length !== 1 || !cards.length) {
      throw new Error('PR Newswire 食品饮料 Latest 列表结构异常');
    }

    const calendarDate = $('input#date').attr('value') ?? '';
    let older = false;
    let newLinks = 0;
    for (const card of cards.toArray()) {
      const anchor = $(card);
      const link = new URL(anchor.attr('href') ?? '', listing);
      const header = anchor.find('h3').first().clone();
      const dateLabel = header.find('small').text().replace(/\s+/g, ' ').trim();
      header.find('small').remove();
      const title = header.text().replace(/\s+/g, ' ').trim();
      const publishDate = releaseDate(dateLabel, calendarDate);
      if (link.origin !== listing.origin || !/^\/news-releases\/[a-z0-9-]+-\d+\.html$/i.test(link.pathname) ||
          !title || !publishDate) {
        throw new Error('PR Newswire 食品饮料条目的链接、标题或发布日期无效');
      }

      const canonical = listing.origin + link.pathname;
      if (seen.has(canonical)) continue;
      seen.add(canonical);
      newLinks++;
      if (publishDate > latestAllowedDate) throw new Error('PR Newswire 食品饮料列表未按日期倒序排列');
      latestAllowedDate = publishDate;
      if (publishDate < from) { older = true; continue; }
      if (publishDate > to) continue;
      const summary = anchor.find('p').first().text().replace(/\s+/g, ' ').trim();
      items.push({ title, summary, link: canonical, publishDate, sourceName: PRNEWSWIRE_FOOD_NAME, rawFingerprint: canonical });
    }

    if (older) return items;
    if (!newLinks) throw new Error('PR Newswire 食品饮料列表重复返回同一页');
    const href = $('a[aria-label="Next"][href*="page="]').attr('href');
    if (!href) return items;
    const next = new URL(href, listing);
    if (next.origin !== listing.origin || next.pathname !== listing.pathname || next.searchParams.get('page') !== String(page + 1)) {
      throw new Error('PR Newswire 食品饮料列表的下一页链接异常');
    }
    pageUrl = next;
    if (page < maxPages) await delay(1250);
  }

  throw new Error('PR Newswire 食品饮料列表达到回查分页上限，请缩短日期范围');
}
