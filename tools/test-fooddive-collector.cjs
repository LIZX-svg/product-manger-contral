'use strict';
const assert = require('node:assert/strict');
const { run, parseList, parsePublication } = require('./fooddive-collector.cjs');
const base = 'https://www.fooddive.com';
const article = (id, sponsor = false) => `<li class="feed__item"><h3 class="feed__title"><a href="/${sponsor ? 'spons' : 'news'}/story-${id}/${id}/">Story ${id}</a></h3><p class="feed__description">Public abstract.</p></li>`;
const list = n => '<section class="hero">' + article(99) + '</section><section class="dash-feed">' + (n === 1 ? '<h2>The Latest</h2>' : '') + '<ul class="feed">' + (n === 1 ? article(1, true) + article(2) + article(3) : article(4)) + '</ul>' + (n === 1 ? '<a class="button" href="?page=2&_sp=transient">More stories</a>' : '') + '</section>';
const detail = (id, path, day) => `<link rel="canonical" href="${base}${path}"><meta property="og:title" content="Story ${id}"><meta name="date" content="${day}"><meta name="sailthru.date" content="${day}T10:00:00"><script type="application/ld+json">${JSON.stringify({ '@type': 'NewsArticle', datePublished: day + 'T10:00:00', dateModified: '2026-11-06T15:00:00' })}</script>`;
const options = change => ({ from: '2026-11-05', to: '2026-11-06', audit: false, pause: async () => {}, fetch: async href => {
  const u = new URL(href); if (u.pathname === '/') return { ok: true, text: async () => list(Number(u.searchParams.get('page') || 1)) };
  const id = Number(u.pathname.match(/\/(\d+)\/$/)[1]);
  return change?.(id) || { ok: true, text: async () => detail(id, u.pathname, id === 3 ? '2026-11-05' : '2026-11-02') };
} });
(async () => {
  assert.equal(parseList(list(1)).rows.length, 3); assert.equal(parseList(list(1)).next, base + '/?page=2');
  assert.throws(() => parseList(list(1).replace('?page=2&_sp=transient', 'https://unrelated.example/?page=2')));
  const good = await run({ ...options(), verifyPagination: true });
  assert.equal(good.complete, true, good.failures.join(';')); assert.equal(good.items.length, 1); assert.ok(good.items[0].link.includes('/3/')); assert.equal(good.coverage.pages.length, 2);
  assert.ok(!good.coverage.checkedArticles.some(a => a.link.includes('/99/')));
  assert.equal(parsePublication(detail(2, '/news/story-2/2/', '2026-11-04').replace(base + '/news/story-2/2/', 'https://www.marketingdive.com/news/story-2/200/'), base + '/news/story-2/2/', 'Story 2'), '2026-11-04');
  assert.throws(() => parsePublication(detail(2, '/news/story-2/2/', '2026-11-04').replace('2026-11-04T10:00:00', '2026-11-05T10:00:00'), base + '/news/story-2/2/'));
  const failed = await run({ ...options(id => id === 4 ? { ok: false, status: 403 } : null), verifyPagination: true });
  assert.equal(failed.complete, false); assert.deepEqual(failed.items, []);
  const empty = await run(options(id => ({ ok: true, text: async () => detail(id, `/${id === 1 ? 'spons' : 'news'}/story-${id}/${id}/`, '2026-11-04') })));
  assert.equal(empty.complete, true); assert.deepEqual(empty.items, []);
  console.log('Food Dive: THE LATEST isolation, sponsored placement, publication vs update date, syndicated metadata, pagination and empty/failure handling passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
