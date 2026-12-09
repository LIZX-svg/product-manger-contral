/**
 * 来源专属正文提取器
 * 三级提取策略：JSON-LD articleBody > 来源专属选择器 > 通用正文提取
 */

import * as cheerio from 'cheerio';
import type { CheerioAPI } from 'cheerio';
import { Logger } from '@nestjs/common';
import type { ParserHints } from '@shared/api.interface';

const USER_AGENT = 'Miaoda-IntelligenceBot/1.0 (+https://miaoda.ai/bot)';
const DEFAULT_TIMEOUT = 15000;
const MAX_CONTENT_LENGTH = 5000;

export interface ArticleExtractionResult {
  content: string;
  textContent: string;
  publishedAt: string | null;
  author: string | null;
  extractionSource: 'json-ld' | 'selector' | 'generic' | 'none';
  error?: string;
}

interface JsonLdArticle {
  '@type'?: string | string[];
  articleBody?: string;
  datePublished?: string;
  dateModified?: string;
  author?:
    | string
    | { name?: string }
    | (string | { name?: string })[];
  headline?: string;
}

/**
 * 获取文章 HTML
 */
export async function fetchArticleHtml(
  url: string,
  rateLimitSeconds = 3,
): Promise<string> {
  const logger = new Logger('ArticleExtractor');
  logger.debug(
    `Fetching article: ${url} (rate limit: ${rateLimitSeconds}s)`,
  );

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        'X-From': 'miaoda-intelligence',
        Accept:
          'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
      },
    });
    clearTimeout(timeout);

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    return await res.text();
  } catch (err) {
    clearTimeout(timeout);
    const message = err instanceof Error ? err.message : String(err);
    logger.warn(`Article fetch failed [${url}]: ${message}`);
    throw new Error(`文章抓取失败: ${message}`);
  }
}

/**
 * 提取文章正文
 * 三级策略：JSON-LD > 来源专属选择器 > 通用兜底
 */
export function extractArticle(
  url: string,
  html: string,
  parserHints?: ParserHints,
): ArticleExtractionResult {
  const logger = new Logger('ArticleExtractor');
  const $: CheerioAPI = cheerio.load(html);

  let content = '';
  let textContent = '';
  let publishedAt: string | null = null;
  let author: string | null = null;
  let extractionSource: ArticleExtractionResult['extractionSource'] = 'none';

  // 第 1 级：JSON-LD articleBody
  try {
    const jsonLdResult = extractFromJsonLd($);
    if (jsonLdResult && jsonLdResult.articleBody) {
      content = jsonLdResult.articleBody;
      textContent = cleanText(content);
      publishedAt = jsonLdResult.datePublished || null;
      author = jsonLdResult.author || null;
      extractionSource = 'json-ld';
      logger.debug(`Extracted via JSON-LD: ${url}`);
    }
  } catch (err) {
    logger.warn(
      `JSON-LD extraction error [${url}]: ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
  }

  // 第 2 级：来源专属选择器
  if (!content && parserHints?.articleBodySelector) {
    try {
      const selectorResult = extractWithSelector(
        $,
        parserHints.articleBodySelector,
      );
      if (selectorResult) {
        content = selectorResult;
        textContent = cleanText(content);
        extractionSource = 'selector';
        logger.debug(
          `Extracted via selector [${parserHints.articleBodySelector}]: ${url}`,
        );
      }
    } catch (err) {
      logger.warn(
        `Selector extraction error [${url}]: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  // 作者和日期补充（如果 JSON-LD 没拿到，尝试从选择器或 meta 拿）
  if (!publishedAt) {
    publishedAt = extractDateFromMeta($, parserHints?.dateSelector);
  }
  if (!author) {
    author = extractAuthorFromMeta($, parserHints?.authorSelector);
  }

  // 第 3 级：通用正文提取（兜底）
  if (!content) {
    try {
      const genericResult = extractGeneric($);
      if (genericResult) {
        content = genericResult;
        textContent = cleanText(content);
        extractionSource = 'generic';
        logger.debug(`Extracted via generic method: ${url}`);
      }
    } catch (err) {
      logger.warn(
        `Generic extraction error [${url}]: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  // 截断过长内容
  if (textContent.length > MAX_CONTENT_LENGTH) {
    textContent = textContent.slice(0, MAX_CONTENT_LENGTH) + '...';
  }
  if (content.length > MAX_CONTENT_LENGTH * 3) {
    // HTML 内容也做适度截断（按字符数粗略限制）
    content = content.slice(0, MAX_CONTENT_LENGTH * 3);
  }

  const result: ArticleExtractionResult = {
    content,
    textContent,
    publishedAt,
    author,
    extractionSource,
  };

  if (extractionSource === 'none') {
    result.error = '无法提取正文内容';
    logger.warn(`Article extraction failed: ${url}`);
  }

  return result;
}

/**
 * 第 1 级：从 JSON-LD 提取
 */
function extractFromJsonLd($: CheerioAPI): {
  articleBody: string;
  datePublished?: string;
  author?: string;
} | null {
  const scripts = $('script[type="application/ld+json"]');

  for (let i = 0; i < scripts.length; i++) {
    const scriptText = $(scripts[i]).html() || '';
    if (!scriptText.trim()) continue;

    let data: unknown;
    try {
      data = JSON.parse(scriptText);
    } catch {
      continue;
    }

    const articles = findArticlesInJsonLd(data);
    for (const article of articles) {
      if (article.articleBody && article.articleBody.length > 200) {
        return {
          articleBody: article.articleBody,
          datePublished: article.datePublished,
          author: resolveJsonLdAuthor(article.author),
        };
      }
    }
  }

  return null;
}

function findArticlesInJsonLd(data: unknown): JsonLdArticle[] {
  const results: JsonLdArticle[] = [];

  if (!data || typeof data !== 'object') return results;

  // 数组
  if (Array.isArray(data)) {
    for (const item of data) {
      results.push(...findArticlesInJsonLd(item));
    }
    return results;
  }

  const obj = data as Record<string, unknown>;
  const type = obj['@type'];

  // 判断是否为 Article/NewsArticle 类型
  const isArticleType = (t: unknown): boolean => {
    if (typeof t === 'string') {
      return /^(NewsArticle|Article|BlogPosting|Report|AnalysisNewsArticle)$/i.test(
        t,
      );
    }
    if (Array.isArray(t)) {
      return t.some((item: unknown) => isArticleType(item));
    }
    return false;
  };

  if (isArticleType(type) && typeof obj.articleBody === 'string') {
    results.push(obj as unknown as JsonLdArticle);
  }

  // 递归搜索 @graph
  if (obj['@graph'] && Array.isArray(obj['@graph'])) {
    for (const item of obj['@graph']) {
      results.push(...findArticlesInJsonLd(item));
    }
  }

  return results;
}

function resolveJsonLdAuthor(
  author: JsonLdArticle['author'],
): string | undefined {
  if (!author) return undefined;
  if (typeof author === 'string') return author;
  if (Array.isArray(author)) {
    const names: string[] = [];
    for (const a of author) {
      if (typeof a === 'string') {
        names.push(a);
      } else if (a && typeof a === 'object' && a.name) {
        names.push(a.name);
      }
    }
    return names.length > 0 ? names.join(', ') : undefined;
  }
  if (typeof author === 'object' && author.name) {
    return author.name;
  }
  return undefined;
}

/**
 * 第 2 级：使用 CSS 选择器提取
 */
function extractWithSelector($: CheerioAPI, selector: string): string | null {
  const $el = $(selector);
  if ($el.length === 0) return null;

  // 移除噪声元素
  $el.find('script, style, nav, footer, aside, .ad, .ads, .advertisement, .share, .social, .related, .recommend, .comment, .comments').remove();
  const html = $el.html() || '';
  if (!html || html.trim().length < 100) return null;

  return html;
}

/**
 * 第 3 级：通用正文提取（readability 风格简化版）
 * 优先找 <article>，其次找正文密度最高的 <div>
 */
function extractGeneric($: CheerioAPI): string | null {
  // 尝试 <article> 标签
  const $article = $('article');
  if ($article.length > 0) {
    $article.find('script, style, nav, footer, aside').remove();
    const text = $article.text().trim();
    if (text.length > 200) {
      return $article.html() || '';
    }
  }

  // 尝试常见正文容器类名
  const commonSelectors = [
    '.article-content',
    '.article-body',
    '.article-main',
    '.post-content',
    '.post-body',
    '.entry-content',
    '.content-main',
    '.main-content',
    '#article-content',
    '#article-body',
    '.story-content',
    '.story-body',
  ];

  for (const sel of commonSelectors) {
    const $el = $(sel);
    if ($el.length === 0) continue;
    $el.find('script, style, nav, footer, aside').remove();
    const text = $el.text().trim();
    if (text.length > 300) {
      return $el.html() || '';
    }
  }

  // 兜底：找文本密度最高的 div
  let bestText = '';
  let bestScore = 0;

  $('div, section, main').each((_idx: number, el) => {
    const $el = $(el);
    const text = $el.text().trim();
    const textLen = text.length;
    if (textLen < 300) return;

    // 简单评分：文本长度 / 子元素数量，偏向段落集中的容器
    const childCount = $el.children().length || 1;
    const pCount = $el.find('p').length;
    const score = textLen / childCount + pCount * 50;

    if (score > bestScore) {
      bestScore = score;
      bestText = text;
    }
  });

  // 如果最佳容器文本足够多，返回其文本（不用 HTML 避免结构不准）
  if (bestText.length > 400) {
    return bestText;
  }

  return null;
}

/**
 * 从 meta 标签或选择器提取日期
 */
function extractDateFromMeta(
  $: CheerioAPI,
  dateSelector?: string,
): string | null {
  // 优先用选择器
  if (dateSelector) {
    const dateText = $(dateSelector).text().trim() ||
      $(dateSelector).attr('datetime') ||
      $(dateSelector).attr('content') || '';
    if (dateText) {
      const parsed = parseDate(dateText);
      if (parsed) return parsed;
    }
  }

  // meta 标签
  const metaSelectors = [
    'meta[property="article:published_time"]',
    'meta[property="og:article:published_time"]',
    'meta[name="pubdate"]',
    'meta[name="publishdate"]',
    'meta[name="date"]',
    'meta[itemprop="datePublished"]',
    'meta[name="DC.date"]',
    'meta[name="dcterms.date"]',
  ];

  for (const sel of metaSelectors) {
    const content = $(sel).attr('content');
    if (content) {
      const parsed = parseDate(content);
      if (parsed) return parsed;
    }
  }

  // time 标签
  const $time = $('time[datetime]').first();
  if ($time.length > 0) {
    const datetime = $time.attr('datetime');
    if (datetime) {
      const parsed = parseDate(datetime);
      if (parsed) return parsed;
    }
  }

  return null;
}

/**
 * 从 meta 标签或选择器提取作者
 */
function extractAuthorFromMeta(
  $: CheerioAPI,
  authorSelector?: string,
): string | null {
  if (authorSelector) {
    const authorText = cleanText($(authorSelector).text());
    if (authorText) return authorText;
  }

  const metaSelectors = [
    'meta[name="author"]',
    'meta[property="article:author"]',
    'meta[itemprop="author"]',
    'meta[name="DC.creator"]',
  ];

  for (const sel of metaSelectors) {
    const content = $(sel).attr('content');
    if (content && content.trim()) {
      return content.trim();
    }
  }

  return null;
}

/**
 * 清洗文本：去 HTML 标签、去多余空白、HTML 实体解码
 */
function cleanText(input: string): string {
  if (!input) return '';
  return input
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((line: string) => line.trim())
    .filter((line: string) => line.length > 0)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function parseDate(raw: string): string | null {
  if (!raw) return null;
  const d = new Date(raw.trim());
  if (isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}
