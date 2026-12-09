'use strict';
const assert = require('node:assert/strict');
const { run, groups, normalizeItem, getFeed } = require('./nutraingredients-collector.cjs');
const subtypes = 'news_text,news_video,news_audio,news_gallery,news_slider';
const row = (id, day) => ({ _id: id, subtype: 'news_text', headlines: { basic: 'Research ' + id }, subheadlines: { basic: '<p>Public abstract &amp; source facts.</p>' }, first_publish_date: day + 'T12:00:00Z', display_date: '2026-11-06T15:00:00Z', websites: { 'nutraingredients-v2': { website_url: `/Article/${day.replaceAll('-', '/')}/study-${id}/` } } });
function html(group) {
  const query = { feedOffset: 0, feedSize: 50, includeSections: group.path.replace(/\/$/, ''), includeSubtypes: subtypes };
  return '<script id="fusion-metadata">Fusion.contentCache=' + JSON.stringify({ 'story-feed-sections-subtypes': { [JSON.stringify(query)]: { data: {} } } }) + ';</script>';
}
function options(change) {
  return { from: '2026-11-05', to: '2026-11-06', audit: false, pause: async () => {}, fetch: async href => {
    const url = new URL(href), group = groups.find(g => g.path === url.pathname);
    assert.equal(url.origin, 'https://www.nutraingredients.com');
    if (group) return { ok: true, text: async () => html(group) };
    const query = JSON.parse(url.searchParams.get('query'));
    assert.equal(url.searchParams.get('_website'), 'nutraingredients-v2'); assert.equal(query.sort, 'first_publish_date:desc');
    const current = groups.find(g => g.path.replace(/\/$/, '') === query.includeSections);
    const key = current.name.replace(/\W/g, '');
    const payload = { count: 51, next: query.feedOffset ? false : 50, content_elements: query.feedOffset ? [row(key + '-last', '2026-11-03')] : [row(key, '2026-11-06'), row('shared', '2026-11-05'), ...Array.from({ length: 48 }, (_, i) => row(key + '-old-' + i, '2026-11-04'))] };
    return change?.(payload, current) || { ok: true, json: async () => payload };
  } };
}
(async () => {
  assert.deepEqual(groups.map(g => g.path), ['/News/Suppliers/', '/News/Research/', '/News/Markets-trends/', '/News/Opinion/']);
  assert.equal(normalizeItem(row('sample', '2026-11-05')).sourceName, 'NutraIngredients');
  assert.equal(normalizeItem(row('sample', '2026-11-05')).publishDate, '2026-11-05');
  assert.throws(() => normalizeItem({ ...row('other-site', '2026-11-05'), websites: { 'nutraingredients-v2': { website_url: 'https://www.foodnavigator.com/Article/2026/11/05/study/' } } }));
  assert.throws(() => getFeed(html(groups[0]), groups[1]));
  const result = await run({ ...options(), verifyPagination: true });
  assert.equal(result.complete, true, result.failures.join(';')); assert.equal(result.items.length, 5);
  assert.equal(result.items.find(i => i.title === 'Research shared').categories.length, 4);
  assert.ok(result.items.every(i => i.publishDate >= '2026-11-05' && i.publishDate <= '2026-11-06'));
  assert.ok(result.coverage.every(g => g.pages.length === 2 && g.complete));
  const limited = await run(options((p, g) => g.name === 'Opinion' ? { ok: false, status: 429 } : null));
  assert.equal(limited.complete, false); assert.deepEqual(limited.items, []);
  const unrelated = await run(options(p => { p.content_elements[0].subtype = 'supplier_webinar'; return { ok: true, json: async () => p }; }));
  assert.equal(unrelated.complete, false); assert.deepEqual(unrelated.items, []);
  const empty = await run(options(() => ({ ok: true, json: async () => ({ count: 0, next: false, content_elements: [] }) })));
  assert.equal(empty.complete, true); assert.deepEqual(empty.items, []);
  console.log('NutraIngredients: four exact sections, host/source isolation, date filtering, pagination, cross-section deduplication, empty results and failure handling passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
