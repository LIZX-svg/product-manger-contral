import { load } from 'cheerio';
import { setTimeout as delay } from 'node:timers/promises';
import type { CollectedItem } from './feed.collector';

export const PRTIMES_GOURMET_ID = 'prtimes_gourmet';
export const PRTIMES_GOURMET_URL = 'https://prtimes.jp/gourmet/';
export const PRTIMES_GOURMET_NAME = 'PR TIMES 美食';
const origin = new URL(PRTIMES_GOURMET_URL).origin;
const tokyo = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit',
});
const pageSize = 40;
const maxPages = 250;

interface Release {
  title?: string;
  url?: string;
  provider?: { name?: string };
  updated_at?: { origin?: string; time_iso_8601?: string };
  text?: string;
}
interface ReleasePage {
  status?: { code?: number };
  type?: string;
  page?: number;
  articles?: Release[];
}

function releaseBody(html: string): string {
  const $ = load(html, {}, false);
  $('script, style, iframe, noscript').remove();
  $('br').replaceWith('\n');
  $('p, div, li, tr, h1, h2, h3, figcaption').after('\n');
  return $.root().text().split('\n').map(line => line.replace(/[\s\u00a0]+/g, ' ').trim()).filter(Boolean).join('\n');
}

export async function fetchPrTimesGourmet(
  lookbackDays = 2,
  range?: { from: string; to: string },
): Promise<CollectedItem[]> {
  const now = new Date();
  const to = range?.to ?? tokyo.format(now);
  const from = range?.from ?? tokyo.format(new Date(now.getTime() - (lookbackDays - 1) * 86400000));
  if (from > to) return [];

  const items: CollectedItem[] = [];
  const seen = new Set<string>();
  let lastTimestamp = Infinity;
  for (let page = 1; page <= maxPages; page++) {
    // The same public endpoint used by the Gourmet list's「もっと見る」button.
    const url = new URL('/api/search_release.php', origin);
    url.search = new URLSearchParams({
      page: String(page), type: 'main_category', v: 'gourmet', sub: '', lv2: '', locate: '', limit: String(pageSize),
    }).toString();
    const result = await fetch(url, { signal: AbortSignal.timeout(20000), redirect: 'error' });
    if (!result.ok) throw new Error('PR TIMES 美食 HTTP ' + result.status);
    const payload = await result.json() as ReleasePage;
    if (payload?.status?.code !== 200 || payload.type !== 'main_category' ||
        payload.page !== page || !Array.isArray(payload.articles)) {
      throw new Error('PR TIMES 美食列表分页响应结构异常');
    }

    let older = false;
    let newLinks = 0;
    for (const row of payload.articles) {
      const title = row?.title?.trim();
      const rawDate = row?.updated_at?.time_iso_8601 ?? row?.updated_at?.origin;
      const timestamp = rawDate && /T.*(?:Z|[+-]\d{2}:?\d{2})$/.test(rawDate) ? Date.parse(rawDate) : NaN;
      const link = new URL(row?.url ?? '', origin);
      if (!title || !Number.isFinite(timestamp) || link.origin !== origin ||
          !/^\/main\/html\/rd\/p\/\d+\.\d+\.html$/.test(link.pathname)) {
        throw new Error('PR TIMES 美食列表条目的标题、链接或发布日期无效');
      }
      const canonical = origin + link.pathname;
      if (seen.has(canonical)) continue;
      seen.add(canonical);
      newLinks++;
      if (timestamp > lastTimestamp) throw new Error('PR TIMES 美食列表未按发布时间倒序排列');
      lastTimestamp = timestamp;
      const publishDate = tokyo.format(timestamp);
      if (publishDate < from) { older = true; continue; }
      if (publishDate > to) continue;

      const articleBody = typeof row.text === 'string' ? releaseBody(row.text) : '';
      const publisher = row.provider?.name?.trim();
      const summary = [publisher && '発表企業：' + publisher, articleBody].filter(Boolean).join('\n').slice(0, 500);
      items.push({ title, link: canonical, summary, publishDate, sourceName: PRTIMES_GOURMET_NAME,
        rawFingerprint: canonical, articleBody: articleBody || undefined });
    }
    if (older || payload.articles.length < pageSize) return items;
    if (!newLinks) throw new Error('PR TIMES 美食列表重复返回同一页');
    if (page < maxPages) await delay(1000);
  }
  throw new Error('PR TIMES 美食列表达到网站可回查的分页上限，请缩短日期范围');
}
