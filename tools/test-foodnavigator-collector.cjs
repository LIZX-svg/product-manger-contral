'use strict';
const assert = require('node:assert/strict');
const { run, groups, getFeed, publishedDay, assignedJson, normalizeItem } = require('./foodnavigator-collector.cjs');
const subtypes = 'news_text,news_video,news_audio,news_gallery,news_slider';
const promo = 'promo_feature,promo_feature_sh,promo_feature_longread,promo_feature_video';
const row = (id, date = '2026-11-05', type = 'news_text') => ({ _id: id, headlines: { basic: 'Food study ' + id }, subheadlines: { basic: '<p>Public facts &amp; data.</p>' }, first_publish_date: date + 'T12:00:00Z', display_date: '2026-11-06T12:00:00Z', websites: { 'foodnavigator-v2': { website_url: type === 'news_text' ? `/Article/${date.replaceAll('-', '/')}/study-${id}/` : `/News/Promotional-features/study-${id}/` } }, subtype: type });
function fixture(group) {
  const source = group.region ? 'stories-feed-sections-region-subtypes' : 'story-feed-sections-subtypes';
  const query = { feedOffset: 0, feedSize: 50, includeSections: group.section || group.path.replace(/\/$/, ''), includeSubtypes: group.region ? promo : subtypes, ...(group.region ? { includeRegion: group.region, sort: 'display_date:desc' } : {}) };
  return { source, query, html: '<h1>News</h1><script id="fusion-metadata">Fusion.contentCache=' + JSON.stringify({ [source]: { [JSON.stringify(query)]: { data: {} } } }) + ';Fusion.spa=false;</script>' };
}
function options(change) {
  return { from: '2026-11-05', to: '2026-11-06', audit: false, pause: async () => {}, fetch: async href => {
    const u = new URL(href), group = groups.find(g => u.pathname === g.path);
    if (group) return { ok: true, text: async () => fixture(group).html };
    const query = JSON.parse(u.searchParams.get('query'));
    assert.equal(query.sort, 'first_publish_date:desc');
    assert.equal(u.searchParams.get('_website'), 'foodnavigator-v2');
    const current = groups.find(g => (g.section || g.path.replace(/\/$/, '')) === query.includeSections);
    const type = current.region ? 'promo_feature' : 'news_text', key = current.name.replace(/\W/g, '');
    const first = row(current.region ? 'promo-old' : 'shared', current.region ? '2026-11-04' : '2026-11-05', type);
    const payload = { count: 51, next: query.feedOffset ? false : 50, content_elements: query.feedOffset ? [row(key + '-last', '2026-11-03', type)] : [first, ...Array.from({ length: 49 }, (_, i) => row(key + i, '2026-11-04', type))] };
    return change?.(payload, query, current) || { ok: true, json: async () => payload };
  } };
}
(async () => {
  assert.equal(publishedDay('2026-11-05T23:00:00Z'), '2026-11-05');
  assert.equal(normalizeItem(row('test')).publishDate, '2026-11-05'); // update date is Nov 6
  assert.throws(() => normalizeItem({ ...row('bad'), websites: { 'foodnavigator-v2': { website_url: 'https://unrelated.example/x' } } }));
  assert.throws(() => publishedDay('2026-02-30T12:00:00Z'));
  assert.deepEqual(assignedJson('Fusion.contentCache={"x":"escaped \\" } bracket"};more();', 'Fusion.contentCache='), { x: 'escaped " } bracket' });
  const success = await run({ ...options(), verifyPagination: true });
  assert.equal(success.complete, true, success.failures.join(';')); assert.equal(success.items.length, 1);
  assert.equal(success.items[0].categories.length, 5); assert.equal(success.items[0].summary, 'Public facts & data.');
  assert.ok(success.coverage.every(g => g.pages.length === 2));
  const daily = await run(options()); assert.equal(daily.complete, true); assert.ok(daily.coverage.every(g => g.pages.length === 1));
  const failed = await run(options((p, q, g) => g.name === 'Markets' ? { ok: false, status: 429 } : null));
  assert.equal(failed.complete, false); assert.deepEqual(failed.items, []); assert.match(failed.failures[0], /429/);
  const duplicate = await run({ ...options((p, q) => { if (q.feedOffset) p.content_elements = [row('shared')]; return { ok: true, json: async () => p }; }), verifyPagination: true });
  assert.equal(duplicate.complete, false); assert.deepEqual(duplicate.items, []);
  const wrongCount = await run(options(p => ({ ok: true, json: async () => ({ ...p, content_elements: p.content_elements.slice(0, 2) }) })));
  assert.equal(wrongCount.complete, false);
  const wrongSort = await run(options(p => { p.content_elements[1].first_publish_date = '2026-11-06T15:00:00Z'; return { ok: true, json: async () => p }; }));
  assert.equal(wrongSort.complete, false);
  const empty = await run(options(() => ({ ok: true, json: async () => ({ count: 0, next: false, content_elements: [] }) })));
  assert.equal(empty.complete, true); assert.deepEqual(empty.items, []);
  const north = fixture(groups[1]); assert.throws(() => getFeed(north.html.replaceAll('/Regions/North-America', '/Regions/Europe'), groups[1]));
  console.log('FoodNavigator: six scopes, North America restriction, published vs updated date, pagination, deduplication, empty results and fail-closed checks passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
