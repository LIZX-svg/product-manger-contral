import { load } from 'cheerio';
import { chromium, type Browser, type Page } from 'playwright-core';
import type { CollectedItem } from './feed.collector';

export const NUTRITION_INSIGHT_NPD_ID = 'nutritioninsight_npd';
export const NUTRITION_INSIGHT_NPD_NAME = 'Nutrition Insight 新品开发';
export const NUTRITION_INSIGHT_NPD_URL = 'https://www.nutritioninsight.com/new-product-development.html';
const base = new URL(NUTRITION_INSIGHT_NPD_URL);
const sectionHeading = 'New product development';
const maxPages = 100;

interface NewsRow {
  title?: string;
  summary?: string;
  issue_date?: string;
  TotalCount?: number;
  source?: { id: number }[];
  meta_details?: { sector?: string; meta_seourl?: string }[];
}

function parseNewsRows(stream: string): NewsRow[] {
  const key = '"newsData":';
  const offset = stream.indexOf(key);
  const start = offset + key.length;
  if (offset < 0 || stream[start] !== '[') throw new Error('Nutrition Insight 新品开发列表缺少文章数据');
  let depth = 0;
  let quoted = false;
  let escaped = false;
  for (let index = start; index < stream.length; index++) {
    const character = stream[index];
    if (quoted) {
      if (escaped) escaped = false;
      else if (character === '\\') escaped = true;
      else if (character === '"') quoted = false;
    } else if (character === '"') quoted = true;
    else if (character === '[' || character === '{') depth++;
    else if ((character === ']' || character === '}') && --depth === 0) {
      return JSON.parse(stream.slice(start, index + 1)) as NewsRow[];
    }
  }
  throw new Error('Nutrition Insight 新品开发列表数据不完整');
}

function parseListing(html: string, page: number) {
  const $ = load(html);
  const headings = $('h1').filter((_, el) => $(el).text().trim() === sectionHeading);
  const section = headings.closest('.industrynewsdiv');
  const anchors = section.find('.newsgridview a[href*="/news/"]');
  if (headings.length !== 1 || section.length !== 1 || !anchors.length ||
      (section.find('.activepagenumber').text().trim() || '1') !== String(page)) {
    throw new Error('Nutrition Insight 新品开发栏目的列表或页码异常');
  }
  const visibleLinks = new Set(anchors.toArray().map(anchor => new URL($(anchor).attr('href')!, base).href));

  // Unpack server-rendered public data without executing page scripts.
  const stream = $('script').toArray().map(script => {
    const record = $(script).text().trim().match(/^self\.__next_f\.push\(([\s\S]*)\);?$/);
    if (!record) return '';
    const value: unknown = JSON.parse(record[1]);
    return Array.isArray(value) && value[0] === 1 && typeof value[1] === 'string' ? value[1] : '';
  }).join('');
  const rows = parseNewsRows(stream);
  const total = rows[0]?.TotalCount;
  if (typeof total !== 'number' || !Number.isSafeInteger(total) || total < rows.length ||
      rows.length !== visibleLinks.size || rows.some(row => row.TotalCount !== total)) {
    throw new Error('Nutrition Insight 新品开发栏目的可见卡片与列表数据不一致');
  }

  const items = rows.map(row => {
    const slug = row.meta_details?.find(meta => meta.sector === 'NH')?.meta_seourl?.trim();
    const title = typeof row.title === 'string' ? load(row.title, {}, false).text().trim() : '';
    const rawDate = row.issue_date ?? '';
    const timestamp = Date.parse(rawDate);
    if (!title || !slug || !/^[a-z0-9][a-z0-9-]*$/i.test(slug) ||
        !/^\d{4}-\d{2}-\d{2}T.*Z$/.test(rawDate) || !Number.isFinite(timestamp) ||
        !row.source?.some(source => source.id === 2)) {
      throw new Error('Nutrition Insight 新品开发条目缺少有效标题、链接或发布日期');
    }
    const metadataLink = new URL('/news/' + slug + '.html', base).href;
    const link = visibleLinks.has(metadataLink) ? metadataLink : metadataLink.toLowerCase();
    if (!visibleLinks.delete(link)) throw new Error(`Nutrition Insight 新品开发第 ${page} 页有未匹配到可见卡片的条目：${slug}`);
    const summary = typeof row.summary === 'string' ? load(row.summary, {}, false).text().replace(/\s+/g, ' ').trim() : '';
    return { timestamp, item: { title, summary, link, publishDate: rawDate.slice(0, 10),
      sourceName: NUTRITION_INSIGHT_NPD_NAME, rawFingerprint: link } };
  });
  return { items, total };
}

async function launchBrowser(): Promise<Browser> {
  const executablePath = process.env.SOCIAL_BROWSER_EXECUTABLE;
  if (executablePath) return chromium.launch({ executablePath, headless: true });
  for (const channel of ['msedge', 'chrome']) {
    try { return await chromium.launch({ channel, headless: true }); } catch { /* Try the next installed browser. */ }
  }
  throw new Error('Nutrition Insight 历史分页需要本机 Microsoft Edge 或 Chrome');
}

export async function fetchNutritionInsightNpd(
  lookbackDays = 2,
  range?: { from: string; to: string },
): Promise<CollectedItem[]> {
  const now = Date.now();
  const to = range?.to ?? new Date(now).toISOString().slice(0, 10);
  const from = range?.from ?? new Date(now - (lookbackDays - 1) * 86400000).toISOString().slice(0, 10);
  if (from > to) return [];

  const response = await fetch(base, { signal: AbortSignal.timeout(20000), redirect: 'error' });
  if (!response.ok) throw new Error('Nutrition Insight 新品开发 HTTP ' + response.status);
  let parsed = parseListing(await response.text(), 1);

  let browser: Browser | undefined;
  let page: Page | undefined;
  const items: CollectedItem[] = [];
  const seen = new Set<string>();
  let latest = Infinity;
  try {
    for (let number = 1; number <= maxPages; number++) {
      let older = false;
      for (const { item, timestamp } of parsed.items) {
        if (timestamp > latest || seen.has(item.link)) {
          throw new Error('Nutrition Insight 新品开发列表排序异常或分页重复');
        }
        latest = timestamp;
        seen.add(item.link);
        if (item.publishDate < from) older = true;
        else if (item.publishDate <= to) items.push(item);
      }
      if (older || seen.size === parsed.total) return items;
      if (number === maxPages) break;

      if (!page) {
        browser = await launchBrowser();
        page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
        await page.route('**/*', route => ['image', 'media', 'font'].includes(route.request().resourceType()) ?
          route.abort() : route.continue());
        const first = await page.goto(base.href, { waitUntil: 'load', timeout: 25000 });
        if (!first?.ok() || page.url() !== base.href) throw new Error('Nutrition Insight 新品开发分页无法打开');
        const browserFirst = parseListing(await page.content(), 1);
        if (browserFirst.total !== parsed.total || browserFirst.items.some((row, index) => row.item.link !== parsed.items[index]?.item.link)) {
          throw new Error('Nutrition Insight 新品开发列表在采集中更新，请重试');
        }
      }

      const nav = page.locator('.industrynewsdiv').filter({ has: page.getByRole('heading', { name: sectionHeading, exact: true }) })
        .locator('.pagination_list_container');
      const next = nav.locator('.pagination-arrow:not(.lastPaginationArrow)').last();
      await next.click({ timeout: 12000 });
      await nav.locator('.activepagenumber').filter({ hasText: new RegExp('^' + (number + 1) + '$') })
        .waitFor({ timeout: 25000 });
      if (page.url() !== base.href) throw new Error('Nutrition Insight 新品开发的下一页已离开原栏目');
      const nextPage = parseListing(await page.content(), number + 1);
      if (nextPage.total !== parsed.total) throw new Error('Nutrition Insight 新品开发分页数量在采集中变化，请重试');
      parsed = nextPage;
    }
    throw new Error('Nutrition Insight 新品开发达到回查分页上限，请缩短日期范围');
  } finally {
    await browser?.close();
  }
}
