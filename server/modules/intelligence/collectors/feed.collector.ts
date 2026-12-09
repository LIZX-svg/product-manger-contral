import { XMLParser } from 'fast-xml-parser';
import * as cheerio from 'cheerio';
import type { CheerioAPI } from 'cheerio';
import { Logger } from '@nestjs/common';
import { isFoodRelated, classifyFoodCategory } from './food-filter';
import { extractArticle, fetchArticleHtml } from './article-extractor';

export type {
  ArticleExtractionResult,
} from './article-extractor';
export { extractArticle, fetchArticleHtml };
export { isFoodRelated, classifyFoodCategory };

export interface CollectedItem {
  title: string;
  link: string;
  summary: string;
  publishDate: string | null;
  sourceName: string;
  rawFingerprint: string;
  bodyFetchFailed?: boolean;
  articleBody?: string;
}

const USER_AGENT = 'Miaoda-IntelligenceBot/1.0 (+https://miaoda.ai/bot)';
const DEFAULT_TIMEOUT = 15000;

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  trimValues: true,
});

export type FeedFormat = 'rss2' | 'atom' | 'rdf' | 'auto';

/**
 * 通用 RSS/Atom/RDF 解析函数
 * 内部自动识别格式，或按 feedFormat 强制使用指定格式
 */
export function parseFeed(
  xmlText: string,
  sourceName: string,
  feedFormat?: FeedFormat,
): CollectedItem[] {
  const parsed = xmlParser.parse(xmlText);
  const items: CollectedItem[] = [];

  const rssChannel = parsed?.rss?.channel;
  const atomFeed = parsed?.feed;
  const rdfRoot = parsed?.['rdf:RDF'];

  // 按格式优先级尝试解析
  let formatUsed: 'rss2' | 'atom' | 'rdf' | null = null;

  if (feedFormat === 'rss2' || (!feedFormat && rssChannel?.item)) {
    formatUsed = 'rss2';
  } else if (feedFormat === 'atom' || (!feedFormat && atomFeed?.entry)) {
    formatUsed = 'atom';
  } else if (feedFormat === 'rdf' || (!feedFormat && rdfRoot?.item)) {
    formatUsed = 'rdf';
  }

  if (formatUsed === 'rss2' && rssChannel?.item) {
    const rawItems = Array.isArray(rssChannel.item)
      ? rssChannel.item
      : [rssChannel.item];
    for (const item of rawItems) {
      const title = cleanText(item.title);
      const link = cleanText(item.link);
      if (!title || !link) continue;
      // 内容字段优先顺序：content:encoded > description
      const summary = cleanText(
        item['content:encoded'] || item.description || '',
      );
      // 日期字段：pubDate > dc:date > published > updated
      const pubDateStr =
        item.pubDate ||
        item['dc:date'] ||
        item.published ||
        item.updated;
      const publishDate = pubDateStr
        ? parseDate(String(pubDateStr))
        : null;
      // 作者（暂未纳入 CollectedItem，保留解析逻辑供扩展）
      void (item['dc:creator'] || item.author || '');
      items.push({
        title,
        link,
        summary,
        publishDate,
        sourceName,
        rawFingerprint: link,
      });
    }
  } else if (formatUsed === 'atom' && atomFeed?.entry) {
    const rawEntries = Array.isArray(atomFeed.entry)
      ? atomFeed.entry
      : [atomFeed.entry];
    for (const entry of rawEntries) {
      const title = cleanText(entry.title);
      let link = '';
      if (typeof entry.link === 'string') {
        link = entry.link;
      } else if (Array.isArray(entry.link)) {
        const alt = entry.link.find(
          (l: { '@_href'?: string; '@_rel'?: string }) =>
            l?.['@_rel'] === 'alternate' || l?.['@_href'],
        );
        link = alt?.['@_href'] || entry.link[0]?.['@_href'] || '';
      } else if (entry.link?.['@_href']) {
        link = entry.link['@_href'];
      }
      if (!title || !link) continue;
      // Atom：summary > content.#text > content
      const summary = cleanText(
        entry.summary || entry.content?.['#text'] || entry.content || '',
      );
      const pubDateStr = entry.updated || entry.published;
      const publishDate = pubDateStr
        ? parseDate(String(pubDateStr))
        : null;
      // 作者（暂未纳入 CollectedItem，保留解析逻辑供扩展）
      void (entry.author?.name ||
        (Array.isArray(entry.author)
          ? entry.author
              .map((a: { name?: string }) => a?.name)
              .filter(Boolean)
              .join(', ')
          : ''));
      items.push({
        title,
        link,
        summary,
        publishDate,
        sourceName,
        rawFingerprint: link,
      });
    }
  } else if (formatUsed === 'rdf' && rdfRoot?.item) {
    const rawItems = Array.isArray(rdfRoot.item)
      ? rdfRoot.item
      : [rdfRoot.item];
    for (const item of rawItems) {
      const title = cleanText(item.title);
      const link = cleanText(item.link);
      if (!title || !link) continue;
      // RDF：content:encoded > description
      const summary = cleanText(
        item['content:encoded'] || item.description || '',
      );
      // RDF 日期：dc:date
      const pubDateStr = item['dc:date'] || item.pubDate || '';
      const publishDate = pubDateStr
        ? parseDate(String(pubDateStr))
        : null;
      // 作者（暂未纳入 CollectedItem，保留解析逻辑供扩展）
      void (item['dc:creator'] || item.author || '');
      items.push({
        title,
        link,
        summary,
        publishDate,
        sourceName,
        rawFingerprint: link,
      });
    }
  } else {
    // 格式不支持或解析失败
    if (feedFormat === 'rdf') {
      throw new Error('RDF 解析失败：未找到 rdf:RDF/item');
    }
    if (feedFormat === 'rss2') {
      throw new Error('RSS2 解析失败：未找到 rss/channel/item');
    }
    if (feedFormat === 'atom') {
      throw new Error('Atom 解析失败：未找到 feed/entry');
    }
    // 自动检测但都没命中，返回空数组（调用方决定是否报错）
    return items;
  }

  return items;
}

export async function fetchRssFeed(
  feedUrl: string,
  sourceName: string,
  feedFormat?: FeedFormat,
): Promise<CollectedItem[]> {
  const logger = new Logger('RssCollector');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT);

  try {
    const res = await fetch(feedUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        'X-From': 'miaoda-intelligence',
        Accept:
          'application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.8',
      },
    });
    clearTimeout(timeout);

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const xmlText = await res.text();
    const items = parseFeed(xmlText, sourceName, feedFormat);

    logger.log(
      `RSS ${sourceName}: fetched ${items.length} items from ${feedUrl}`,
    );
    return items;
  } catch (err) {
    clearTimeout(timeout);
    const message = err instanceof Error ? err.message : String(err);
    logger.warn(`RSS ${sourceName} fetch failed: ${message}`);
    throw new Error(`RSS 抓取失败: ${message}`);
  }
}

export interface HtmlListSelector {
  itemSelector: string;
  titleSelector: string;
  linkSelector: string;
  summarySelector?: string;
  dateSelector?: string;
  dateFormat?: 'iso' | 'relative' | 'text';
  baseUrl?: string;
}

export async function fetchHtmlList(
  pageUrl: string,
  selector: HtmlListSelector,
  sourceName: string,
): Promise<CollectedItem[]> {
  const logger = new Logger('HtmlCollector');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT);

  try {
    const res = await fetch(pageUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        'X-From': 'miaoda-intelligence',
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
      },
    });
    clearTimeout(timeout);

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const html = await res.text();
    const $: CheerioAPI = cheerio.load(html);
    const items: CollectedItem[] = [];
    const base = selector.baseUrl || new URL(pageUrl).origin;

    $(selector.itemSelector).each((_idx: number, el) => {
      const $el = $(el);
      const $titleEl = $el.find(selector.titleSelector);
      const $linkEl = $el.find(selector.linkSelector);
      const title = cleanText($titleEl.text() || $linkEl.text());
      let href = $linkEl.attr('href') || $titleEl.attr('href') || '';
      if (href && !href.startsWith('http')) {
        href =
          base.replace(/\/$/, '') +
          (href.startsWith('/') ? href : '/' + href);
      }
      if (!title || !href) return;
      if (!isValidTitle(title)) return;

      let summary = '';
      if (selector.summarySelector) {
        summary = cleanText($el.find(selector.summarySelector).text());
      }

      let publishDate: string | null = null;
      if (selector.dateSelector) {
        const dateText = cleanText($el.find(selector.dateSelector).text());
        if (dateText) {
          publishDate = parseDate(dateText);
        }
      }

      items.push({
        title,
        link: href,
        summary,
        publishDate,
        sourceName,
        rawFingerprint: href,
      });
    });

    logger.log(
      `HTML ${sourceName}: fetched ${items.length} items from ${pageUrl}`,
    );
    return items;
  } catch (err) {
    clearTimeout(timeout);
    const message = err instanceof Error ? err.message : String(err);
    logger.warn(`HTML ${sourceName} fetch failed: ${message}`);
    throw new Error(`HTML 抓取失败: ${message}`);
  }
}

function cleanText(input: unknown): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function isValidTitle(title: string): boolean {
  if (!title || title.length < 5) return false;
  if (/^[\d\s\-—_.,;:!?()（）【】\[\]<>«»‹›|/\\]+$/.test(title)) return false;
  const navKeywords = [
    '首页',
    '快讯',
    '资讯',
    '专题',
    '视频',
    '学院',
    '关于我们',
    '联系我们',
    '更多',
    '下一页',
    '上一页',
    '›',
    '‹',
    '»',
    '«',
  ];
  for (const kw of navKeywords) {
    if (title === kw || title.trim() === kw) return false;
  }
  return true;
}

function parseDate(raw: string): string | null {
  if (!raw) return null;
  const d = new Date(raw.trim());
  if (isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}
