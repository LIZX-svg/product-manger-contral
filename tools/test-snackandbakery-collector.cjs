'use strict';
const assert = require('node:assert/strict');
const { run, parsePage, publishedDay, validateDate } = require('./snackandbakery-collector.cjs');
const row = (id, date) => `<article class="article-summary"><h2 class="article-summary__headline"><a href="/articles/${id}-test">Snack ${id}</a></h2><div class="article-summary__sub-headline">Public headline.</div><div class="article-summary__teaser">Public facts &amp; details.</div><time datetime="${date}T12:00:00-05:00">${new Date(date + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' })}</time></article>`;
const page = (number, { duplicate = false, wrongNext = false, wrongDate = false } = {}) => {
  const rows = number === 1 ? [row(1, '2026-11-05'), ...Array.from({ length: 9 }, (_, i) => row(i + 2, '2026-11-04'))] : Array.from({ length: 10 }, (_, i) => row(duplicate ? i + 1 : i + 11, '2026-11-03'));
  let html = '<div class="article-topic"><h1>Snack Products</h1><div class="records">' + rows.join('') + '</div>' + (number === 1 ? `<a href="/articles/topic/${wrongNext ? 13419 : 6000}?page=2">Next</a>` : '') + '</div><aside>' + row(999, '2026-11-06') + '</aside>';
  if (wrongDate) html = html.replace('November 5, 2026', 'November 6, 2026');
  return html;
};
const options = change => ({ from: '2026-11-05', to: '2026-11-06', audit: false, pause: async () => {}, fetch: async url => {
  const p = Number(new URL(url).searchParams.get('page') || 1);
  return change?.(p) || { ok: true, text: async () => page(p) };
} });
(async () => {
  assert.equal(publishedDay('2026-11-06T01:00:00Z'), '2026-11-05');
  assert.throws(() => validateDate('2026-02-30'));
  const parsed = parsePage(page(1)); assert.equal(parsed.rows.length, 10); assert.ok(!parsed.rows.some(r => r.id === '999'));
  assert.throws(() => parsePage(page(1, { wrongNext: true })));
  assert.throws(() => parsePage(page(1, { wrongDate: true })));
  assert.throws(() => parsePage(page(1).replace('/articles/1-test', 'https://unrelated.example/article')));
  const good = await run({ ...options(), verifyPagination: true });
  assert.equal(good.complete, true, good.failures.join(';')); assert.equal(good.items.length, 1); assert.equal(good.coverage.pages.length, 2);
  assert.equal(good.items[0].sourceName, 'Snack Food & Wholesale Bakery');
  assert.equal(good.items[0].summary, 'Public headline.\nPublic facts & details.');
  const emptyDay = await run({ ...options(), from: '2026-11-06', to: '2026-11-06' });
  assert.equal(emptyDay.complete, true); assert.deepEqual(emptyDay.items, []);
  const duplicate = await run({ ...options(p => ({ ok: true, text: async () => page(p, { duplicate: true }) })), verifyPagination: true });
  assert.equal(duplicate.complete, false); assert.deepEqual(duplicate.items, []);
  const limited = await run({ ...options(p => p === 2 ? { ok: false, status: 429 } : null), verifyPagination: true });
  assert.equal(limited.complete, false); assert.deepEqual(limited.items, []); assert.match(limited.failures[0], /429/);
  console.log('Snack & Bakery: exact 6000 scope, sidebar exclusion, Eastern dates, printed date checks, pagination, empty date range, duplicates and fail-closed behavior passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
