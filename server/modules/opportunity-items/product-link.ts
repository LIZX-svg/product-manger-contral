import axios from 'axios';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { Agent as HttpAgent } from 'node:http';
import { Agent as HttpsAgent } from 'node:https';
import * as ipaddr from 'ipaddr.js';
import * as cheerio from 'cheerio';
import { BadRequestException } from '@nestjs/common';
import { extractArticle } from '../intelligence/collectors/article-extractor';

export function publicLink(raw: unknown) {
  if (typeof raw !== 'string' || raw.length > 4096) throw new BadRequestException('请输入有效的原文链接');
  let url: URL;
  try { url = new URL(raw); } catch { throw new BadRequestException('请输入完整网页链接'); }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.port ||
      !url.hostname.includes('.') || isIP(url.hostname.replace(/^\[|\]$/g, '')) || /\.(?:localhost|local|internal)\.?$/i.test(url.hostname)) {
    throw new BadRequestException('仅支持公开网站的网页链接');
  }
  url.hash = '';
  return url;
}

export async function readProductLink(raw: string) {
  let url = publicLink(raw);
  const signal = AbortSignal.timeout(22000);
  for (let redirects = 0; redirects <= 4; redirects++) {
    // Pin the connection to a checked DNS answer; validate each redirect separately.
    const addresses = await lookup(url.hostname, { all: true, verbatim: false });
    if (!addresses.length || addresses.some(a => ipaddr.parse(a.address).range() !== 'unicast')) throw new BadRequestException('该地址不是公开网页');
    const address = addresses.find(entry => entry.family === 4) || addresses[0];
    const agentOptions = { family: address.family, lookup: (_host: string, options: any, callback: Function) => {
      if (options.all) callback(null, [address]); else callback(null, address.address, address.family);
    }};
    const httpAgent = new HttpAgent(agentOptions);
    const httpsAgent = new HttpsAgent(agentOptions);
    try {
      const response = await axios.get<string>(url.href, { httpAgent, httpsAgent, proxy: false, maxRedirects: 0,
        responseType: 'text', transformResponse: data => data, timeout: 10000, signal, maxContentLength: 4 * 1024 * 1024,
        headers: { Accept: 'text/html,application/xhtml+xml', 'User-Agent': 'Mozilla/5.0 (compatible; ProductWorkbench/1.0)' },
        validateStatus: status => status >= 200 && status < 400 });
      if (response.status >= 300 && response.headers.location) {
        url = publicLink(new URL(response.headers.location, url).href);
        continue;
      }
      if (!/text\/html|application\/xhtml\+xml/i.test(String(response.headers['content-type'] || ''))) throw new BadRequestException('该链接没有返回可读取的网页');
      return productFromHtml(url, response.data);
    } finally { httpAgent.destroy(); httpsAgent.destroy(); }
  }
  throw new BadRequestException('网页跳转次数过多');
}

export function productFromHtml(url: URL, html: string) {
  const $ = cheerio.load(html);
  const clean = (value: unknown) => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
  const productNodes: Record<string, any>[] = [];
  function visit(value: any) {
    if (Array.isArray(value)) { value.forEach(visit); return; }
    if (!value || typeof value !== 'object') return;
    if ([value['@type']].flat().some(type => type === 'Product')) productNodes.push(value);
    if (value['@graph']) visit(value['@graph']);
    if (value.mainEntity) visit(value.mainEntity);
  }
  $('script[type="application/ld+json"]').each((_, node) => {
    try { visit(JSON.parse($(node).text())); } catch { /* Other metadata can still identify the product. */ }
  });
  const product = productNodes[0];
  const title = clean(product?.name) || clean($('meta[property="og:title"]').attr('content')) || clean($('h1').first().text()) || clean($('title').first().text());
  if (!title || /^(?:access denied|just a moment|captcha|安全验证|请登录|登录|sign in|log in)\b/i.test(title) || /验证码|安全验证|^(请登录|登录)/.test(title)) throw new BadRequestException('网站要求登录或未提供有效标题');
  const article = extractArticle(url.href, html);
  const site = clean($('meta[property="og:site_name"]').attr('content')) || url.hostname;
  const description = clean(product?.description) || clean($('meta[property="og:description"],meta[name="description"]').first().attr('content'));
  const descriptionText = description ? clean(cheerio.load(description).text()) : '';
  $('script,style,nav,footer,header,form,noscript,aside').remove();
  const articleBody = $('#js_content,[itemprop="articleBody"],.article-content,.post-content,article').first();
  const body = clean(articleBody.text() || $('main,[role="main"]').first().text() || article.textContent);
  const brand = clean(product?.brand?.name || product?.brand);
  const coreFacts = descriptionText || article.textContent || body;
  if (coreFacts.trim().length < 12 || coreFacts.trim() === title) throw new BadRequestException('网页未公开足够的产品事实，请换用商品详情或新品发布链接');
  const date = article.publishedAt ? new Date(article.publishedAt) : null;
  return { title: title.slice(0, 500), objectName: clean([brand, clean(product?.name)].filter(Boolean).join(' ')).slice(0, 255) || title.slice(0, 255),
    sourceName: site.slice(0, 255), sourceUrl: url.href, canonicalUrl: url.href, articleTitle: title.slice(0, 500),
    coreFacts: coreFacts.slice(0, 1800), articleBody: [descriptionText, body].filter(Boolean).join('\n'),
    region: '未知', contentType: 'product_concept' as const, sourceNature: 'other' as const, verificationStatus: 'unverified' as const,
    publishDate: date && Number.isFinite(date.getTime()) ? date : null };
}
