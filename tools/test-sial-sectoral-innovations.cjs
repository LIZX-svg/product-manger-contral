'use strict';
const assert = require('node:assert/strict');
const {
  SIAL_SECTORAL_URL, parseSialSectoralInnovations, fetchSialSectoralInnovations,
} = require('../dist/server/server/modules/intelligence/collectors/sial-sectoral-innovations.collector');

const root = '/en/trends/sectoral-innovations';
const fixture = '<header><a href="' + root + '/header-only"><h2>Header teaser</h2><p>Ignored</p></a></header><main>' +
  '<h1>Sectoral innovations</h1><div class="news-grid">' +
  '<article><a href="' + root + '/hot-drinks?trk=test"><img></a><div>' +
  '<time datetime="2026-06-05">06/05/2026</time><h2>Hot drinks market</h2><p>Public summary of this article.</p></div>' +
  '<a href="/trends/sectoral-innovations/hot-drinks">Read more</a></article>' +
  '<a href="' + root + '/sweet"><div>06/05/2026<h3>Sweet grocery</h3><p>Sweet grocery summary.</p></div></a>' +
  '<article><a href="' + root + '/undated"><h3>Undated article</h3><p>No date was displayed.</p></a></article>' +
  '<article><a href="' + root + '/invalid"><h3>Invalid date</h3><time>02/30/2026</time><p>Bad date should be ignored.</p></a></article>' +
  '<article><a href="https://example.invalid' + root + '/stray"><h3>Third-party result</h3><p>Ignored.</p></a></article>' +
  '<article><a href="/en/highlights/sial-innovation/2026-awards"><h3>Awards</h3><p>Other section.</p></a></article>' +
  '</div></main>';

async function main() {
  const parsed = parseSialSectoralInnovations(fixture);
  assert.deepEqual(parsed.map(item => [item.title, item.publishDate]), [
    ['Hot drinks market', '2026-06-05'], ['Sweet grocery', '2026-06-05'], ['Undated article', null], ['Invalid date', null],
  ]);
  assert.equal(parsed[0].summary, 'Public summary of this article.');
  assert.equal(parsed[0].link, SIAL_SECTORAL_URL + '/hot-drinks');
  assert.equal(parseSialSectoralInnovations('<main><p>No results</p></main>').length, 0);
  const originalFetch = global.fetch;
  try {
    let requests = 0;
    global.fetch = async url => {
      requests++;
      assert.equal(String(url), SIAL_SECTORAL_URL);
      return new Response(fixture);
    };
    const range = { from: '2026-06-05', to: '2026-06-05' };
    assert.equal((await fetchSialSectoralInnovations(2, range)).length, 2);
    assert.equal((await fetchSialSectoralInnovations(2, { from: '2026-06-06', to: '2026-06-06' })).length, 0);
    assert.equal((await fetchSialSectoralInnovations(2, range, true)).length, 4);
    assert.equal(requests, 3);
    global.fetch = async () => new Response('Moved', { status: 302, headers: { location: '/en/highlights/sial-innovation/2026-awards' } });
    await assert.rejects(fetchSialSectoralInnovations(2, range), /HTTP 302/);
    global.fetch = async () => new Response('Forbidden', { status: 403 });
    await assert.rejects(fetchSialSectoralInnovations(2, range), /HTTP 403/);
    global.fetch = async () => new Response('Forbidden', { status: 403, headers: { 'cf-ray': 'abcdef0123456789-LAX' } });
    await assert.rejects(fetchSialSectoralInnovations(2, range), /HTTP 403.*Cloudflare.*Ray ID abcdef0123456789-LAX/);
  } finally {
    global.fetch = originalFetch;
  }
  console.log('SIAL Paris parsing, range filtering, canonical URLs, duplicate exclusion and HTTP 403 reporting PASS');
}
main().catch(error => {console.error(error);process.exitCode=1;});
