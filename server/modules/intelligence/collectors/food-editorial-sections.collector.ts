import { load, type CheerioAPI } from 'cheerio';
import { chromium } from 'playwright-core';
import { foodEditorialSection } from '@shared/food-editorial-sections';
import type { CollectedItem } from './feed.collector';

type DateRange = { from: string; to: string };
type Entry = CollectedItem & { dateNeedsConfirmation?: boolean };
type Section = NonNullable<ReturnType<typeof foodEditorialSection>>;
type Page = { items: Entry[]; dates: string[]; listings: number; next?: { url: URL; body?: URLSearchParams } };

const text = (value: string | undefined) => (value ?? '').replace(/\s+/g, ' ').trim();
const formatDate = (instant: Date, timeZone: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(instant);

function dateOnly(year: string, month: string, day: string) {
  const candidate = [year, month.padStart(2, '0'), day.padStart(2, '0')].join('-');
  const timestamp = Date.parse(candidate);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === candidate ? candidate : null;
}

function articleDate(raw: string, today: string): string | null {
  const iso = raw.match(/\b(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?=T|\b)/);
  if (iso) return dateOnly(iso[1], iso[2], iso[3]);

  // BHB's Portuguese archive uses day/month/year, confirmed on the article metadata.
  const numeric = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (numeric) return dateOnly(numeric[3], numeric[2], numeric[1]);
  const short = raw.match(/^(\d{1,2})\.(\d{1,2})\s+\d{2}:\d{2}/);
  if (short) {
    const yr = today.slice(0, 4);
    const candidate = dateOnly(yr, short[1], short[2]);
    return candidate && candidate > today ? dateOnly(String(Number(yr) - 1), short[1], short[2]) : candidate;
  }

  const english = raw.match(/\b(?:[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4}|\d{1,2}\s+[A-Za-z]{3,9},?\s+\d{4})\b/);
  if (!english) return null;
  const parsed = Date.parse(english[0] + ' UTC');
  return Number.isFinite(parsed) ? new Date(parsed).toISOString().slice(0, 10) : null;
}

function samePublisher(raw: string | undefined, base: URL): URL | undefined {
  if (!raw?.trim()) return undefined;
  try {
    const url = new URL(raw, base);
    if (url.protocol === 'https:' && !url.username && !url.password && !url.port
      && url.hostname.replace(/^www\./, '') === base.hostname.replace(/^www\./, '')) return url;
  } catch { /* Ignore malformed links. */ }
  return undefined;
}

function articleLink(raw: string | undefined, base: URL, path: RegExp): string | undefined {
  const url = samePublisher(raw, base);
  if (!url || !path.test(url.pathname)) return undefined;
  if (url.pathname === '/news/articleView.html') {
    const id = url.searchParams.get('idxno');
    if (!id || !/^\d+$/.test(id)) return undefined;
    url.search = '?idxno=' + id;
  } else {
    url.search = '';
  }
  url.hostname = base.hostname;
  url.hash = '';
  return url.href;
}

const patterns = {
  korea: /^\/news\/articleView\.html$/,
  newFood: /^\/(?:[^/]+\/){1,2}\d+\.article\/?$/i,
  candy: /^\/cst\/products\/(?!page\/)[^/]+\/?$/i,
  fdt: /^\/(?:news|feature|blog|product|products|product_profile|product-profiles|roundup)\/\d+\/[^/]+\/?$/i,
  bhb: /^\/lancamentos\/lancamentos-alimentos\/[^/]+\/?$/i,
  fnb: /^\/Snacks-Confectionery\/[^/]+-\d+\/?$/i,
};

function parseLatestNewFood($: CheerioAPI, base: URL, today: string, sourceName: string): Page {
  const heading = $('.gridLayout .sectionhead > h2').filter((_, el) => /^latest content$/i.test(text($(el).text())));
  const cards = heading.length === 1 ? heading.closest('.gridLayout').find('.subSleeve:has(h2 > a)') : $();
  const items = new Map<string, Entry>();
  cards.each((_, element) => {
    const card = $(element);
    const headline = card.find('h2 > a').first();
    const link = articleLink(headline.attr('href'), base, patterns.newFood);
    const title = text(headline.text());
    const date = card.find('p.meta .date').first();
    const machineDate = date.attr('data-date-timezone')?.match(/"publishdate"\s*:\s*"([^"]+)"/)?.[1];
    const publishDate = articleDate(machineDate || text(date.text()), today);
    if (link && title) items.set(link, { link, title, summary: text(card.find('p.intro').first().text()), publishDate, sourceName, rawFingerprint: link });
  });
  return { items: [...items.values()], dates: [...items.values()].flatMap(item => item.publishDate ?? []), listings: cards.length };
}

function aspNext($: CheerioAPI, base: URL, page: number): Page['next'] {
  const button = $('a[id^="ContentPlaceHolder1_lb_"]').filter((_, a) => text($(a).text()) === String(page + 1)).first();
  const event = button.attr('href')?.match(/^javascript:__doPostBack\('(ctl00\$ContentPlaceHolder1\$lb_\d+)',\s*''\)$/)?.[1];
  const form = $('form').filter((_, el) => $(el).find('input[name="__VIEWSTATE"]').length > 0).first();
  const url = samePublisher(form.attr('action'), base);
  if (!event || !url || url.pathname !== base.pathname) return undefined;
  const body = new URLSearchParams({ __EVENTTARGET: event, __EVENTARGUMENT: '' });
  form.find('input[type="hidden"][name]').each((_, input) => {
    const field = $(input);
    const name = field.attr('name')!;
    if (/^__VIEWSTATE\d*$|^__(EVENTVALIDATION|VIEWSTATEGENERATOR|VIEWSTATEFIELDCOUNT)$/.test(name)) body.set(name, field.val() as string || '');
  });
  return { url, body };
}

export function parseFoodEditorialPage(id: string, html: string, page: number, today: string): Page {
  const section = foodEditorialSection(id);
  if (!section) throw new Error('未知食品采集栏目');
  const base = new URL(section.url);
  const $ = load(html);
  if (id === 'newfoodmagazine_ingredients') return parseLatestNewFood($, base, today, section.name);

  const items: Entry[] = [];
  const dates: string[] = [];
  let listings = 0;
  const selectors = {
    candyusa_products: ['main .loop-content article.type-cst-product', '.entry-header a:has(.entry-title)', '.entry-content p', 'time', patterns.candy],
    foodanddrinktechnology_new_products: ['section.main .facetwp-template article', '.articleExcerpt h3 a', '.articleExcerpt p', '.articleExcerpt .meta', patterns.fdt],
    foodnews_kr_new_products: ['#section-list > ul > li', '.titles a', '.lead', '.info.dated', patterns.korea],
    bhbfood_food_launches: ['.pfy-category-layout-three article.category-lancamentos-alimentos', '.pfy-post-title a', '.pfy-post-excerpt', '.pfy-post-gd-meta li:has(.fa-calendar-alt)', patterns.bhb],
    fnbnews_snacks_confectionery: ['tr[id^="ContentPlaceHolder1_lvPosts_Tr1_"]', 'a:has([id*="_lvPosts_lblTitle_"])', '[id*="_lvPosts_lblDescirption_"]', '.author', patterns.fnb],
    foodicon_new_products: ['.article-list .article-list-content .list-block', '.list-titles a', '.list-summary', '.list-dated', patterns.korea],
  } as const;
  const [rows, headline, excerpt, dateSelector, pattern] = selectors[id as keyof typeof selectors];
  $(rows).each((_, element) => {
    const row = $(element);
    const label = row.find(headline).first();
    if (!label.length) return;
    listings++;
    const date = row.find(dateSelector).first();
    const rawDate = text(date.attr('datetime')) || text(date.text());
    const publishDate = articleDate(rawDate, today);
    if (publishDate) dates.push(publishDate);
    if (id === 'foodnews_kr_new_products' && !/^(신상품|신제품)$/.test(text(row.find('.info.category').text()))) return;
    if (id === 'foodicon_new_products' && !/^(새상품|신상품|신제품)\s*\|/.test(rawDate)) return;

    const title = text(label.text()).replace(/^-\s*/, '');
    const link = articleLink(label.attr('href'), base, pattern);
    if (!title || !link) return;
    items.push({
      title, link, summary: text(row.find(excerpt).first().text()), publishDate,
      sourceName: section.name, rawFingerprint: link,
      dateNeedsConfirmation: id === 'foodnews_kr_new_products' && /^\d{1,2}\.\d{1,2}\s/.test(rawDate),
    });
  });
  if (id === 'fnbnews_snacks_confectionery') return { items, dates, listings, next: aspNext($, base, page) };

  let next: URL | undefined;
  if (id === 'candyusa_products' || id === 'foodanddrinktechnology_new_products') {
    // The two WordPress archives expose standard server-rendered /page/N/ URLs.
    if (listings >= (id === 'candyusa_products' ? 12 : 20)) next = new URL('page/' + (page + 1) + '/', base);
  } else if (id === 'bhbfood_food_launches') {
    next = samePublisher($('.pfy-pagination a.next').attr('href'), base);
    if (next?.pathname !== base.pathname + 'page/' + (page + 1) + '/') next = undefined;
  } else {
    const currentSection = base.searchParams.get('sc_sub_section_code');
    next = $('.pagination a, #section-list + * a').toArray().map(el => samePublisher($(el).attr('href'), base))
      .find(url => url?.pathname === base.pathname && url.searchParams.get('sc_sub_section_code') === currentSection
        && url.searchParams.get('page') === String(page + 1));
  }
  return { items, dates, listings, next: next ? { url: next } : undefined };
}

async function readNewFood(section: Section): Promise<string> {
  const channels = process.platform === 'darwin' ? ['chrome', 'msedge'] : ['msedge', 'chrome'];
  let browser;
  for (const channel of channels) {
    browser = await chromium.launch({ channel, headless: true }).catch(() => undefined);
    if (browser) break;
  }
  if (!browser) return readPage(section, { url: new URL(section.url) });
  try {
    const page = await browser.newPage();
    const response = await page.goto(section.url, { waitUntil: 'domcontentloaded', timeout: 15_000 });
    if (!response?.ok()) throw new Error(section.name + ' HTTP ' + (response?.status() ?? 0));
    const target = new URL(page.url());
    const base = new URL(section.url);
    if (target.origin !== base.origin || target.pathname.replace(/\/$/, '') !== base.pathname) {
      throw new Error(section.name + ' 解析失败：官网未返回指定栏目');
    }
    return await page.content();
  } finally {
    await browser.close();
  }
}

async function readPage(section: Section, page: NonNullable<Page['next']>) {
  const response = await fetch(page.url, {
    redirect: 'manual', signal: AbortSignal.timeout(12_000),
    ...(page.body ? { method: 'POST', body: page.body } : {}),
  });
  if (!response.ok) throw new Error(section.name + ' HTTP ' + response.status + (response.status === 403 ? '：官网拒绝工作台访问' : ''));
  return response.text();
}

async function fillArticle(section: Section, item: Entry, today: string): Promise<Entry> {
  try {
    const $ = load(await readPage(section, { url: new URL(item.link) }));
    const date = articleDate($('meta[property="article:published_time"]').attr('content')
      || $('time[itemprop="datePublished"]').attr('datetime') || '', today);
    const summary = text(item.summary || $('meta[property="og:description"]').attr('content') || $('meta[name="description"]').attr('content'));
    return { ...item, summary, publishDate: item.dateNeedsConfirmation ? date : item.publishDate };
  } catch {
    return item.dateNeedsConfirmation ? { ...item, publishDate: null } : item;
  }
}

async function readKoreanDays(id: string, section: Section, range: DateRange, today: string) {
  const collected = new Map<string, Entry>();
  for (let day = Date.parse(range.to); day >= Date.parse(range.from); day -= 86_400_000) {
    const date = new Date(day).toISOString().slice(0, 10);
    const url = new URL(section.url);
    url.searchParams.set('sc_sdate', date);
    url.searchParams.set('sc_edate', date);
    const html = await readPage(section, { url });
    const listing = parseFoodEditorialPage(id, html, 1, today);
    if (!listing.listings) {
      const $ = load(html);
      const empty = /(?:총\s*:\s*0\s*건|기사\s*\(\s*0\s*건\s*\))/.test(text($('body').text()));
      if (empty) continue;
      throw new Error(section.name + ' 解析失败：未识别到日期筛选列表');
    }
    if (listing.next || listing.dates.length !== listing.listings || listing.dates.some(value => value !== date)) {
      throw new Error(section.name + ' 解析失败：官网未完整返回 ' + date + ' 的日列表');
    }
    for (const item of listing.items) collected.set(item.link, item);
  }
  return [...collected.values()];
}

export async function fetchFoodEditorialSection(
  id: string, lookbackDays = 2, range?: DateRange, probe = false, now = new Date(),
): Promise<CollectedItem[]> {
  const section = foodEditorialSection(id);
  if (!section) throw new Error('未知食品采集栏目');
  const today = formatDate(now, section.timeZone);
  const to = range?.to ?? today;
  const from = range?.from ?? new Date(Date.parse(to + 'T00:00:00Z') - (lookbackDays - 1) * 86_400_000).toISOString().slice(0, 10);
  if (from > to) return [];

  if (id === 'newfoodmagazine_ingredients') {
    const listing = parseFoodEditorialPage(id, await readNewFood(section), 1, today);
    if (!listing.items.length || listing.items.length !== listing.listings || listing.items.some(item => !item.publishDate)) {
      throw new Error(section.name + ' 解析失败：Latest content 未识别到完整文章卡片');
    }
    return listing.items.filter(item => probe || (item.publishDate! >= from && item.publishDate! <= to));
  }
  if (!probe && (id === 'foodnews_kr_new_products' || id === 'foodicon_new_products')) {
    const found = await readKoreanDays(id, section, { from, to }, today);
    if (id === 'foodicon_new_products') return found;
    return fillArticleBatch(section, found, today, { from, to });
  }

  const items = new Map<string, Entry>();
  let next: Page['next'] = { url: new URL(section.url) };
  let previousPage = '';
  let scanned = 0;
  for (let page = 1; next && page <= 20; page++) {
    let html: string;
    try {
      html = await readPage(section, next);
    } catch (error) {
      if (page > 1 && error instanceof Error && /HTTP 404/.test(error.message)) { next = undefined; break; }
      throw error;
    }
    const data = parseFoodEditorialPage(id, html, page, today);
    if (!data.listings || !data.dates.length) {
      throw new Error(section.name + ' 解析失败：栏目文章或发布日期未识别');
    }
    // Unfiltered Korean lists can share the lead headlines across adjacent pages.
    const signature = data.dates.join(',') + '|' + data.items.map(item => item.link).join(',');
    if (page > 1 && signature === previousPage) {
      throw new Error(section.name + ' 解析失败：官网分页重复，所选日期范围检查未完成');
    }
    previousPage = signature;
    scanned += data.listings;
    for (const item of data.items) if (item.publishDate && (probe || (item.publishDate >= from && item.publishDate <= to))) {
      items.set(item.link, item);
    }
    const oldest = data.dates.reduce((a, b) => a < b ? a : b);
    next = probe || oldest < from ? undefined : data.next;
  }
  if (next) throw new Error(section.name + ' 解析失败：所选范围超过单次可检查的栏目分页');
  if (!scanned) throw new Error(section.name + ' 解析失败：未识别到文章列表');

  const found = [...items.values()];
  if (probe || id !== 'foodanddrinktechnology_new_products') return found;
  return fillArticleBatch(section, found, today, { from, to });
}

async function fillArticleBatch(section: Section, found: Entry[], today: string, { from, to }: DateRange) {
  const enriched: Entry[] = [];
  for (let offset = 0; offset < found.length; offset += 4) {
    enriched.push(...await Promise.all(found.slice(offset, offset + 4).map(item => fillArticle(section, item, today))));
  }
  if (enriched.some(item => item.dateNeedsConfirmation && !item.publishDate)) {
    throw new Error(section.name + ' 解析失败：部分新品原文未能确认完整发布日期');
  }
  return enriched.filter(item => item.publishDate && item.publishDate >= from && item.publishDate <= to);
}
