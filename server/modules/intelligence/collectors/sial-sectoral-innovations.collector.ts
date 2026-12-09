import { load } from 'cheerio';
import type { Cheerio, CheerioAPI } from 'cheerio';
import type { AnyNode } from 'domhandler';
import { chromium } from 'playwright-core';
import type { CollectedItem } from './feed.collector';

export const SIAL_SECTORAL_ID = 'sialparis_sectoral_innovations';
export const SIAL_SECTORAL_NAME = 'SIAL Paris 行业创新';
export const SIAL_SECTORAL_URL = 'https://www.sialparis.com/en/trends/sectoral-innovations';
const base = new URL(SIAL_SECTORAL_URL);
const parisDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });
const articlePattern = /^\/(?:en\/)?trends\/sectoral-innovations\/([a-z0-9][a-z0-9-]*)\/?$/i;
const normalize = (text: string) => text.replace(/\s+/g, ' ').trim();

function articleLink(raw: string) {
  try {
    const url = new URL(raw, base);
    const slug = articlePattern.exec(url.pathname)?.[1];
    if (!['https:', 'http:'].includes(url.protocol) || !['www.sialparis.com', 'sialparis.com'].includes(url.hostname)
      || url.port || url.username || url.password || !slug) return null;
    return SIAL_SECTORAL_URL + '/' + slug;
  } catch { return null; }
}

function cardDate(source: string): string | null {
  const raw = normalize(source);
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
  // The English listings use month/day/year. The photographed June 5 date is written 06/05/2026.
  const us = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const date = iso ? iso.slice(1).join('-') : us ? [us[3], us[1].padStart(2, '0'), us[2].padStart(2, '0')].join('-') : '';
  const instant = Date.parse(date);
  return date && Number.isFinite(instant) && new Date(instant).toISOString().slice(0, 10) === date ? date : null;
}

function readCard($: CheerioAPI, node: Cheerio<AnyNode>) {
  const heading = node.find('h2, h3, h4, [itemprop="headline"]').first();
  const title = normalize(heading.text());
  const explicitDates = node.find('time, [itemprop="datePublished"], [class*="date"]').toArray().flatMap(el =>
    [$(el).attr('datetime'), $(el).attr('content'), $(el).text()].filter((text): text is string => Boolean(text)));
  const dateLabels = node.find('div, span, small').add(node).contents().filter((_, el) => el.type === 'text')
    .map((_, el) => $(el).text()).get();
  const publishDate = [...explicitDates, ...dateLabels].map(cardDate).find(Boolean) ?? null;
  const summary = node.find('p, [itemprop="description"]').map((_, p) => normalize($(p).text())).get()
    .find(value => value && value !== title && !cardDate(value)) ?? '';
  return { title, publishDate, summary };
}

/** Match public article cards in the selected column, excluding menus and links to other sections. */
export function parseSialSectoralInnovations(html: string): CollectedItem[] {
  const $ = load(html);
  const main = $('main, [role="main"]').first();
  const content = main.length ? main : $('body');
  const items = new Map<string, CollectedItem>();
  for (const element of content.find('a[href]').toArray()) {
    const anchor = $(element);
    if (anchor.closest('nav, header, footer, aside, [role="navigation"]').length) continue;
    const link = articleLink(anchor.attr('href') ?? '');
    if (!link) continue;
    let best: ReturnType<typeof readCard> | undefined;
    for (const node of [anchor, ...anchor.parents().slice(0, 5).toArray().map(parent => $(parent))]) {
      if (node.is('main, body, nav, header, footer, aside, [role="main"]')) break;
      if (node.find('a[href]').toArray().some(child => {
        const other = articleLink($(child).attr('href') ?? '');
        return other && other.toLowerCase() !== link.toLowerCase();
      })) break;
      const card = readCard($, node);
      if (card.title && (card.summary || card.publishDate)) {
        best = card;
        if (card.summary && card.publishDate) break;
      }
    }
    if (!best) continue;
    const key = link.toLowerCase();
    const old = items.get(key);
    if (!old || (!old.publishDate && best.publishDate) || (!old.summary && best.summary)) {
      items.set(key, { ...best, link, sourceName: SIAL_SECTORAL_NAME, rawFingerprint: key });
    }
  }
  return [...items.values()];
}

function httpError(status: number, cloudflareRay?: string | null) {
  const label = `${SIAL_SECTORAL_NAME} HTTP ${status}`;
  if (status !== 403) return new Error(label);
  const rayId = cloudflareRay && /^[a-f0-9]+-[a-z]{3}$/i.test(cloudflareRay) ? cloudflareRay : null;
  return new Error(rayId
    ? `${label}：官网 Cloudflare 拒绝工作台访问。可将 Ray ID ${rayId} 提供给 SIAL Paris 排查。`
    : `${label}：官网拒绝工作台访问。`);
}

async function renderPublicList(): Promise<CollectedItem[]> {
  const channel = process.platform === 'darwin' ? 'chrome' : 'msedge';
  const browser = await chromium.launch({ channel, headless: true }).catch(() => null);
  if (!browser) return [];
  try {
    const page = await browser.newPage();
    const response = await page.goto(SIAL_SECTORAL_URL, { waitUntil: 'domcontentloaded', timeout: 15_000 });
    if (!response?.ok()) throw httpError(response?.status() ?? 0, response?.headers()['cf-ray']);
    const current = new URL(page.url());
    if (current.origin !== base.origin || current.pathname.replace(/\/$/, '') !== base.pathname) {
      throw new Error(SIAL_SECTORAL_NAME + ' 未返回指定栏目页面');
    }
    await page.locator('a[href*="/trends/sectoral-innovations/"]:not([href$="/sectoral-innovations/"]):not(header a, nav a, footer a, aside a)')
      .first().waitFor({ state: 'attached', timeout: 6500 }).catch(() => undefined);
    return parseSialSectoralInnovations(await page.content());
  } finally {
    await browser.close();
  }
}

export async function fetchSialSectoralInnovations(
  lookbackDays = 2, range?: { from: string; to: string }, probe = false,
): Promise<CollectedItem[]> {
  const to = range?.to ?? parisDate.format(new Date());
  const start = new Date(to + 'T00:00:00Z');
  start.setUTCDate(start.getUTCDate() - (lookbackDays - 1));
  const from = range?.from ?? start.toISOString().slice(0, 10);
  if (from > to) return [];

  const options = { signal: AbortSignal.timeout(15_000), redirect: 'manual' } as const;
  let response = await fetch(SIAL_SECTORAL_URL, options);
  if ([301, 302, 307, 308].includes(response.status)) {
    const target = new URL(response.headers.get('location') || '/', base);
    if (target.href !== SIAL_SECTORAL_URL + '/') throw httpError(response.status);
    response = await fetch(target, options);
  }
  if (!response.ok) throw httpError(response.status, response.headers.get('cf-ray'));
  let items = parseSialSectoralInnovations(await response.text());
  if (!items.length) items = await renderPublicList();
  if (!items.length) throw new Error(SIAL_SECTORAL_NAME + ' 解析失败：栏目中未识别到可核对的文章卡片');
  return probe ? items : items.filter(item => item.publishDate && item.publishDate >= from && item.publishDate <= to);
}
