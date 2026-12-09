'use strict';
const assert = require('node:assert/strict');
const { run } = require('./fooddrinkbusiness-collector.cjs');
const base = 'https://www.foodanddrinkbusiness.com.au';
const header = '<h1 class="landing-heading">News</h1>';
const foreign = '<div class="landing-card"><div class="landing-card-title"><h3><a href="https://www.packagingnews.com.au/latest/pkn-issue">Partner promotion</a></h3></div></div>';
const promo = '<div class="landing-top"><div class="gallery-feature"><a class="gallery-link" href="/video/spotlight"><h1>Video promo</h1></a></div></div>';
const card = '<div class="landing-card"><div class="landing-card-title"><h3>Product &amp; packaging</h3></div><div class="landing-card-footer"><a href="/news/product-packaging/?campaign=top">Read more</a><span class="text-hint">26 November 2026</span></div></div>';
const incomplete = '<div class="landing-card"><a class="gallery-link" href="/news/bakery-update">Read more</a><span class="landing-card-date-alt">31 Nov 2026</span></div>';
const older = '<div class="landing-card"><div class="landing-card-title"><h3><a href="/news/older">Earlier coverage</a></h3><time datetime="2026-11-24T10:00:00+11:00"></time></div></div>';

(async () => {
  const requests = [];
  const pages = new Map([
    [base + '/news', header + promo + foreign + card + incomplete + '<a href="/news?page=2">Load More</a>'],
    [base + '/news/bakery-update', '<article class="article"><header class="article-header"><div class="article-info"><h1>Bakery update</h1><p>By Editor | 25 November 2026</p></div></header></article>'],
    [base + '/news?page=2', header + older],
  ]);
  const result = await run({ from: '2026-11-25', to: '2026-11-26', pause: async () => {},
    fetch: async url => {
      requests.push(url);
      assert.ok(pages.has(url), 'unexpected request ' + url);
      return { ok: true, text: async () => pages.get(url) };
    },
  });
  assert.deepEqual(result.items.map(item => [item.title, item.publishDate, item.link]), [
    ['Product & packaging', '2026-11-26', base + '/news/product-packaging'],
    ['Bakery update', '2026-11-25', base + '/news/bakery-update'],
  ]);
  assert.deepEqual(requests, [base + '/news', base + '/news/bakery-update', base + '/news?page=2']);
  console.log('Food & Drink Business: promotions excluded, missing fields verified on original, dates and pagination passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
