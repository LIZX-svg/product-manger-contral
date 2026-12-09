'use strict';
const assert = require('node:assert/strict');
const { run, normalizeItem, publishedDay } = require('./food-ingredients-first-collector.cjs');
const base = 'https://www.foodingredientsfirst.com';
const row = (id, day = '2026-11-04') => ({ id, title: 'Food news ' + id, summary: '<p>Public facts &amp; data.</p>', issue_date: day + 'T12:00:00Z', updatedon: '2026-11-06T14:00:00Z', is_active: true, source: [{ id: 3 }], meta_details: [{ meta_sector: 'FIF', sector: 'FIF', meta_seourl: 'News-' + id }], TotalCount: 42 });
function html(rows, visibleLink = row => normalizeItem(row).link) {
  const config = { source: 'fif', SiteId: 3, device: 'Desktop', siteroot: base, apiconnection: 'https://reportsapi.foodingredientsfirst.com/insights' };
  const payload = 'a:[{"initialData":' + JSON.stringify(config) + ',"newsData":' + JSON.stringify(rows) + '}];';
  return '<span class="activepagenumber">1</span><div class="industrynewsdiv">' +
    rows.map(r => '<div class="newsgridview"><a href="' + visibleLink(r) + '"><div class="newscontentdiv">' + r.title + '</div></a></div>').join('') +
    '</div><script>self.__next_f.push(' + JSON.stringify([1, payload]) + ')</script>';
}
function options(change, firstPage = html) {
  const rows = [row(1, '2026-11-06'), row(2, '2026-11-05'), ...Array.from({ length: 19 }, (_, i) => row(i + 3))];
  return { from: '2026-11-05', to: '2026-11-06', audit: false, pause: async () => {}, fetch: async (url, init) => {
    if (url === base + '/news.html') return { ok: true, headers: { getSetCookie: () => ['jwtToken=anonymous-test-session; Path=/'] }, text: async () => firstPage(rows) };
    assert.equal(url, 'https://reportsapi.foodingredientsfirst.com/insights/Insights');
    assert.equal(init.headers.Authorization, 'Bearer anonymous-test-session');
    const body = JSON.parse(init.body); assert.equal(body.insights.From, 21); assert.equal(body.insights.Size, 21); assert.equal(body.insights.Source, '3');
    const next = Array.from({ length: 21 }, (_, i) => row(i + 22, '2026-11-03'));
    return change?.(next) || { ok: true, json: async () => next };
  } };
}
(async () => {
  assert.equal(normalizeItem(row(1, '2026-11-05')).publishDate, '2026-11-05');
  assert.equal(normalizeItem(row(1)).link, base + '/news/news-1.html');
  assert.throws(() => publishedDay('2026-02-30T12:00:00Z'));
  assert.throws(() => normalizeItem({ ...row(1), source: [{ id: 2 }] }));
  assert.throws(() => normalizeItem({ ...row(1), meta_details: [{ meta_sector: 'FIF', sector: 'FIF', meta_seourl: '../outside' }] }));
  const changedMetadata = await run(options(undefined, rows => {
    rows[0].meta_details = [{ meta_sector: 'FIF', meta_seourl: 'old-slug' }, { sector: 'FIF', meta_seourl: 'another-slug' }];
    rows[1].meta_details = [];
    rows.at(-1).meta_details = [];
    return html(rows, row => '/news/news-' + row.id + '.html');
  }));
  assert.equal(changedMetadata.complete, true);
  assert.deepEqual(changedMetadata.items.map(item => item.link), [base + '/news/news-1.html', base + '/news/news-2.html']);
  const outside = await run(options(undefined, rows => {
    rows[0].meta_details = [{ sector: 'FIF', meta_seourl: 'https://example.invalid/news/news-1.html' }];
    return html(rows, r => r.id === 1 ? 'https://example.invalid/news/news-1.html' : normalizeItem(r).link);
  }));
  assert.equal(outside.complete, false);
  assert.match(outside.failures[0], /编号 1/);
  const offDateNoise = await run({
    ...options(rows => ({ ok: true, json: async () => rows.map(row => ({ ...row, meta_details: [] })) })),
    verifyPagination: true,
  });
  assert.equal(offDateNoise.complete, true, offDateNoise.failures.join(';'));
  const metadataScoped = normalizeItem({ ...row(1), meta_details: [
    { meta_sector: 'NI', meta_seourl: 'other-website' },
    { sector: 'fif', meta_seourl: '  /news/right-slug.html  ' },
  ]});
  assert.equal(metadataScoped.link, base + '/news/right-slug.html');
  const fallback = options(undefined, rows => {
    rows[0].meta_details.push({ sector: 'FIF', meta_seourl: 'obsolete' });
    return html(rows, r => r.id === 1 ? '/news/undefined.html' : normalizeItem(r).link);
  });
  const fetchFallback = fallback.fetch;
  fallback.fetch = async (url, init) => {
    if (url === base + '/news/news-1.html') return {
      ok: true, text: async () => '<link rel="canonical" href="/news/confirmed-news.html"><h1>Food news 1</h1>',
    };
    return fetchFallback(url, init);
  };
  const verified = await run(fallback);
  assert.equal(verified.complete, true, verified.failures.join(';'));
  assert.equal(verified.items[0].link, base + '/news/confirmed-news.html');
  const result = await run({ ...options(), verifyPagination: true });
  assert.equal(result.complete, true, result.failures.join(';')); assert.equal(result.items.length, 2); assert.equal(result.coverage.pages.length, 2);
  assert.equal(result.items[0].summary, 'Public facts & data.'); assert.equal(result.items[0].sourceName, 'Food Ingredients First');
  const noMatch = await run({ ...options(), from: '2026-11-03', to: '2026-11-03' });
  assert.equal(noMatch.complete, true); assert.equal(noMatch.items.length, 21);
  const oldOnly = await run({ ...options(), from: '2026-11-06', to: '2026-11-06' });
  assert.equal(oldOnly.complete, true); assert.equal(oldOnly.items.length, 1);
  const duplicate = await run({ ...options(() => ({ ok: true, json: async () => Array.from({ length: 21 }, (_, i) => row(i + 1)) })), verifyPagination: true });
  assert.equal(duplicate.complete, false); assert.deepEqual(duplicate.items, []);
  const changed = await run({ ...options(rows => ({ ok: true, json: async () => rows.map(r => ({ ...r, TotalCount: 43 })) })), verifyPagination: true });
  assert.equal(changed.complete, false);
  const denied = await run({ ...options(() => ({ ok: false, status: 401 })), verifyPagination: true });
  assert.equal(denied.complete, false); assert.deepEqual(denied.items, []); assert.match(denied.failures[0], /401/);
  const rateLimited = await run({ ...options(() => ({ ok: false, status: 429 })), verifyPagination: true });
  assert.equal(rateLimited.complete, false); assert.deepEqual(rateLimited.items, []);
  assert.ok(!JSON.stringify(result).includes('anonymous-test-session'));
  console.log('Food Ingredients First: publication dates, source/link validation, guest session, pagination, duplicate pages, totals, failure handling and token isolation passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
